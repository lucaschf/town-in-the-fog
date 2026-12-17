"""Cuts the heroine's frames out of the generated sheets.

    python3 tools/cut_sprites.py            every sheet
    python3 tools/cut_sprites.py walk-1     only some sheets

Each sheet in art/heroine was drawn over a pose guide with the same cells (art/guides). The guide knows
where the heroine's root is (on the floor, between her feet) and how many pixels make one world unit,
so every frame gets an exact anchor and the character does not jitter or change size while animating.

Writes public/sprites/heroine/*.webp and updates src/render/heroine-frames.json.
Needs: pip install opencv-python-headless numpy pillow
"""

import json
import re
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/heroine"
GUIDES = ROOT / "art/guides"
SPRITES = ROOT / "public/sprites/heroine"
FRAMES = ROOT / "src/render/heroine-frames.json"


def read_bgr(path):
    return cv2.cvtColor(np.array(Image.open(path).convert("RGB")), cv2.COLOR_RGB2BGR)


def figure_mask(image):
    """Everything that is not the magenta background."""
    blue, green, red = (image[..., i].astype(int) for i in range(3))
    return ((np.minimum(blue, red) - green) < 120).astype(np.uint8)


def largest_box(mask):
    _, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    return stats[1 + np.argmax(stats[1:, 4]), :4]


def remove_background(image):
    """Returns the colour without magenta spill, and the opacity."""
    key = np.median(image[:40, :40].reshape(-1, 3), 0)
    strength = min(key[0], key[2]) - key[1]
    magenta = np.minimum(image[..., 0], image[..., 2]) - image[..., 1]
    alpha = np.clip(1 - (magenta - 35) / (strength - 70), 0, 1)
    alpha[alpha < 0.07] = 0
    color = (image - (1 - alpha[..., None]) * key) / np.maximum(alpha, 0.07)[..., None]
    limit = np.maximum(color[..., 1] + 12, 0)
    spill = (alpha < 0.98) & (np.minimum(color[..., 0], color[..., 2]) > limit)
    for channel in (0, 2):
        color[..., channel] = np.where(spill, np.minimum(color[..., channel], limit), color[..., channel])
    return color, alpha


def match_tights(color, alpha, figure):
    """The generator drifts between sheets. Pulls the dark warm pixels of the tights to one tone."""
    light = color.mean(2)
    blue, green, red = color[..., 0], color[..., 1], color[..., 2]
    tights = (alpha > 0.98) & figure & (red > green + 8) & (green > blue - 25) & (light > 45) & (light < 125)
    if tights.sum() <= 500:
        return color
    reference = np.array([78.0, 86.0, 106.0])
    tone = color[tights].mean(0)
    gain = np.clip((reference / reference.mean()) / (tone / tone.mean()), 0.85, 1.18)
    warm = np.clip((color[..., 2:3] - color[..., 1:2] - 2) / 10, 0, 1)
    dark = np.clip((150 - light[..., None]) / 35, 0, 1)
    return np.clip(color * (1 + (gain - 1) * warm * dark), 0, 255)


def center_x(mask, box, offset, top, bottom):
    """Horizontal centre of mass of a band of the figure, given as fractions of its height."""
    x, y, width, height = box
    band = mask[y + int(height * top) : y + int(height * bottom), x + offset : x + offset + width]
    return np.average(np.arange(band.shape[1]), weights=band.sum(0) + 1e-6) + x + offset


def curve(image, points):
    """Applies a per-channel tone curve that goes through (from, to) colour pairs."""
    for channel in range(3):
        source = [0] + [p[0][channel] for p in points] + [255]
        target = [0] + [p[1][channel] for p in points] + [255]
        table = np.interp(np.arange(256), source, target).round().astype(np.uint8)
        image[..., channel] = table[image[..., channel]]
    return image


def tint_like_walk(image):
    """Same hood, jacket and skin colours in all walk frames. Otherwise the cycle flickers."""
    rgb = image[..., :3].astype(float)
    opaque = image[..., 3] > 250
    light = rgb.mean(2)
    spread = rgb.max(2) - rgb.min(2)
    height = np.arange(image.shape[0])[:, None] / image.shape[0]
    jacket = opaque & (height > 0.22) & (height < 0.4) & (light > 30) & (light < 80) & (spread < 26)
    hood = opaque & (height < 0.17) & (light > 38) & (light < 85) & (spread < 26)
    skin = opaque & (height > 0.08) & (height < 0.19) & (light > 170)
    targets = [(jacket, [54, 53, 51]), (hood, [63, 62, 59]), (skin, [244, 209, 188])]
    return curve(image, [(rgb[area].mean(0), target) for area, target in targets])


def tint_neutral(image):
    """Removes the colour cast of the dark clothes and matches the skin. Works for any pose."""
    rgb = image[..., :3].astype(float)
    opaque = image[..., 3] > 250
    light = rgb.mean(2)
    spread = rgb.max(2) - rgb.min(2)
    cloth = rgb[opaque & (light > 44) & (light < 85) & (spread < 24)].mean(0)
    skin = rgb[opaque & (light > 180) & (rgb[..., 0] > rgb[..., 2] + 25)].mean(0)
    reference = np.array([63, 62, 59.5])
    return curve(image, [(cloth, reference * cloth.mean() / reference.mean()), (skin, [244, 209, 188])])


TINTS = {"match-walk": tint_like_walk, "neutral": tint_neutral}


def cut_sheet(name, sheet):
    image = read_bgr(SHEETS / f"{name}.webp").astype(np.float32)
    guide = read_bgr(GUIDES / f"{name}.jpg") if sheet["guide"] else image
    height, width = image.shape[:2]
    ratio = width / guide.shape[1]
    guide_mask = cv2.resize(figure_mask(guide), (width, height))
    count, labels, stats, centers = cv2.connectedComponentsWithStats(figure_mask(image))
    color, alpha = remove_background(image)

    frames = {}
    for cell in sheet["cells"]:
        if not cell["frame"]:
            continue
        left, cell_width = int(cell["x"] * ratio), int(cell["width"] * ratio)
        inside = [i for i in range(1, count) if left <= centers[i][0] < left + cell_width]
        label = max(inside, key=lambda i: stats[i, 4])
        figure = labels == label
        box = stats[label, :4].copy()
        box[0] -= left
        guide_box = largest_box(guide_mask[:, left : left + cell_width])

        cell_color = match_tights(color, alpha, figure)
        solid = figure.astype(np.uint8)
        cell_alpha = alpha * cv2.dilate(solid, np.ones((5, 5)))
        ys, xs = np.where(cell_alpha > 0.02)
        x0, x1 = max(xs.min() - 3, 0), xs.max() + 4
        y0, y1 = max(ys.min() - 3, 0), ys.max() + 4
        pixels = np.dstack([cell_color[..., ::-1].clip(0, 255), cell_alpha * 255])[y0:y1, x0:x1]
        pixels = np.ascontiguousarray(pixels.astype(np.uint8))

        # The root comes from the guide, moved by how far the drawing strayed from it.
        head = center_x(solid, box, left, 0, 0.2) - center_x(guide_mask, guide_box, left, 0, 0.2)
        feet = center_x(solid, box, left, 0.86, 1) - center_x(guide_mask, guide_box, left, 0.86, 1)
        fallen = (box[1] + box[3]) - (guide_box[1] + guide_box[3])
        root_x = cell["root"][0] * ratio + left + 0.7 * head + 0.3 * feet
        root_y = cell["root"][1] * ratio + fallen

        units = cell["pixelsPerUnit"] * ratio
        if not (sheet.get("fixedScale") or cell.get("fixedScale")):
            units *= box[3] / guide_box[3]
        if sheet.get("tint"):
            pixels = TINTS[sheet["tint"]](pixels)

        Image.fromarray(pixels, "RGBA").save(SPRITES / f"{cell['frame']}.webp", quality=92, method=4)
        frames[cell["frame"]] = {
            "anchor": [round(float(root_x - x0), 1), round(float(root_y - y0), 1)],
            "pixelsPerUnit": round(float(units), 4),
        }
        print(f"{cell['frame']:18} {pixels.shape[1]}x{pixels.shape[0]}")
    return frames


def natural(name):
    return [int(part) if part.isdigit() else part for part in re.split(r"(\d+)", name)]


def main():
    sheets = json.loads((GUIDES / "guides.json").read_text())
    wanted = sys.argv[1:] or list(sheets)
    frames = json.loads(FRAMES.read_text()) if FRAMES.exists() else {}
    SPRITES.mkdir(parents=True, exist_ok=True)
    for name in wanted:
        for frame, data in cut_sheet(name, sheets[name]).items():
            # Keeps the hand-checked phone position. See docs/art-pipeline.md.
            frames[frame] = {**frames.get(frame, {}), **data}
    lines = [f"  {json.dumps(k)}: {json.dumps(frames[k])}" for k in sorted(frames, key=natural)]
    FRAMES.write_text("{\n" + ",\n".join(lines) + "\n}\n")


if __name__ == "__main__":
    main()
