"""Cuts buildings, props, backgrounds and the Snuffer out of the generated sheets in art/environment.

    python3 tools/cut_environment.py

Writes public/art/*.webp and public/sprites/snuffer/*.webp, and updates the eye positions in
src/render/snuffer-frames.json. The anchors in that file were picked by hand and are kept.
Needs: pip install opencv-python-headless numpy pillow
"""

import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SHEETS = ROOT / "art/environment"
ART = ROOT / "public/art"
SNUFFER = ROOT / "public/sprites/snuffer"
SNUFFER_FRAMES = ROOT / "src/render/snuffer-frames.json"

# Objects from left to right, the top row first. None is a drawing the game does not use.
PROPS_1 = ["street-lamp", "phone-booth", "bus-stop", "fuse-box", "dumpster", "crates", None, "bush"]
PROPS_2 = ["gate", "cemetery-gate", "barricade", "truck", "barrels", "notice-board"]
PROPS_3 = ["tram", "tram-depot", "lamp-heap", "handcart"]


def read_rgb(name):
    return np.array(Image.open(SHEETS / f"{name}.webp").convert("RGB"))


def read_cutout(name):
    """Loads a sheet and turns its magenta background into transparency."""
    image = read_rgb(name).astype(np.float32)
    key = np.median(image[:30, :30].reshape(-1, 3), 0)
    strength = min(key[0], key[2]) - key[1]
    magenta = np.minimum(image[..., 0], image[..., 2]) - image[..., 1]
    alpha = np.clip(1 - (magenta - 30) / (strength - 65), 0, 1)
    alpha[alpha < 0.06] = 0
    color = (image - (1 - alpha[..., None]) * key) / np.maximum(alpha, 0.06)[..., None]
    limit = np.maximum(color[..., 1] + 10, 0)
    spill = np.minimum(color[..., 0], color[..., 2]) > limit
    for channel in (0, 2):
        color[..., channel] = np.where(spill, np.minimum(color[..., channel], limit), color[..., channel])
    return np.dstack([color.clip(0, 255), alpha * 255]).astype(np.uint8)


def save(folder, name, pixels, quality=90):
    Image.fromarray(pixels, "RGBA").save(folder / f"{name}.webp", quality=quality, method=5)
    print(f"{name:16} {pixels.shape[1]}x{pixels.shape[0]}")


def cut_objects(sheet, names, folder=ART, rows=1):
    image = read_cutout(sheet)
    solid = cv2.dilate((image[..., 3] > 40).astype(np.uint8), np.ones((9, 9)))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(solid)
    found = [i for i in range(1, count) if stats[i, 4] > 6000]
    if len(found) != len(names):
        raise SystemExit(f"{sheet}: expected {len(names)} objects, found {len(found)}")

    def reading_order(i):
        left, top, _, height = stats[i, :4]
        second_row = rows > 1 and top + height / 2 >= image.shape[0] / 2
        return second_row, left

    for name, label in zip(names, sorted(found, key=reading_order)):
        if not name:
            continue
        cutout = image.copy()
        cutout[labels != label, 3] = 0
        ys, xs = np.where(cutout[..., 3] > 20)
        save(folder, name, cutout[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1])


def cut_houses():
    image = read_cutout("houses")
    rows = np.where(image[..., 3].max(1) > 40)[0]
    save(ART, "houses", image[rows.min() : rows.max() - 6])


def cut_ground(blend=90):
    """The street repeats, so its right edge is blended into the left one."""
    image = read_cutout("ground")
    first = np.where((image[..., 3] > 200).mean(1) > 0.9)[0][0]
    image = image[first - 26 :].astype(float)
    fade = np.linspace(0, 1, blend)[None, :, None]
    tile = image[:, :-blend].copy()
    tile[:, :blend] = image[:, -blend:] * (1 - fade) + image[:, :blend] * fade
    save(ART, "ground", tile.astype(np.uint8), 88)


def find_eyes(name):
    """The two biggest yellow-green spots in the upper body. They glow over the darkness."""
    image = np.array(Image.open(SNUFFER / f"{name}.webp").convert("RGBA")).astype(int)
    red, green, blue, alpha = (image[..., i] for i in range(4))
    glow = ((red > 170) & (green > 190) & (blue < 170) & (alpha > 200)).astype(np.uint8)
    glow[int(image.shape[0] * 0.6) :] = 0
    count, _, stats, centers = cv2.connectedComponentsWithStats(cv2.dilate(glow, np.ones((3, 3))))
    spots = sorted(range(1, count), key=lambda i: -stats[i, 4])[:2]
    return [[round(float(v)) for v in centers[i]] for i in spots if stats[i, 4] > 20]


def main():
    cut_objects("buildings-1", ["pharmacy", "hotel", "cinema"])
    cut_objects("buildings-2", ["grocery", "apartments", "police-station"])
    cut_objects("props-1", PROPS_1, rows=2)
    cut_objects("props-2", PROPS_2, rows=2)
    cut_objects("props-3", PROPS_3, rows=2)
    cut_houses()
    cut_ground()
    Image.fromarray(read_rgb("sky")).save(ART / "sky.webp", quality=90, method=5)

    cut_objects("snuffer-1", ["glide-0", "glide-1", "snuff", None], SNUFFER)
    cut_objects("snuffer-2", ["rush-0", "rush-1", "search", "stare"], SNUFFER)
    frames = json.loads(SNUFFER_FRAMES.read_text())
    for name, frame in frames.items():
        frame["eyes"] = find_eyes(name)
    SNUFFER_FRAMES.write_text(json.dumps(frames, indent=2) + "\n")


if __name__ == "__main__":
    main()
