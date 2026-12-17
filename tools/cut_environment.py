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
ATTENDANT = ROOT / "public/sprites/attendant"
HOUSEKEEPER = ROOT / "public/sprites/housekeeper"
MOURNER = ROOT / "public/sprites/mourner"
PAPERS = ROOT / "public/art/papers"
POSTMAN = ROOT / "public/sprites/postman"
SNUFFER_FRAMES = ROOT / "src/render/snuffer-frames.json"

# Objects from left to right, the top row first. None is a drawing the game does not use.
PROPS_1 = ["street-lamp", "phone-booth", "bus-stop", "fuse-box", "dumpster", "crates", None, "bush"]
PROPS_2 = ["gate", "cemetery-gate", "barricade", "truck", "barrels", "notice-board"]
PROPS_3 = ["tram", "tram-depot", "lamp-heap", "handcart"]
PROPS_4 = [
    *["mailbox", "bicycle", "bench", "baby-carriage", "utility-pole"],
    *["suitcases", "hydrant", "street-clock", "rubble", "weeds"],
]
ITEMS = ["fuse", "key", "note", "phone", "lever", "signal-bulbs"]
CEMETERY_PROPS = ["tombstone", "tombstones", "sarcophagus", None, "coffin", "winch", "candles", "crank"]
CEMETERY_PROPS_2 = [
    *["iron-fence", "open-grave", "obelisk", "wreath", "urn"],
    *["reeds", "crow", "crow-up", "crow-down", "root-arch"],
]
MANSION_FURNITURE = [
    *["clock", "wardrobe", "gramophone", "bookcase"],
    *["dining-table", "trunk", "armchair", "piano"],
]
MANSION_OBJECTS = [
    *["mansion-door", "chandelier", "column", "bust"],
    *["rug", "broken-glass", "side-table", "rocking-chair"],
]

VILLAGE_PROPS = [
    *[None, "fire-barrel", "snow-mailbox", "woodpile", None],
    *["sled", "snowman", "snow-fence", None, "ice-floe"],
]
VILLAGE_PROPS_2 = ["lab-door", "boardwalk", "avalanche", "trail-post"]

LAB_PROPS = [
    *["lab-locker", "lab-rack", "lab-valve", "lab-switch"],
    *["lab-desk", "gurney", "lab-counter", "lab-raft"],
]
LAB_PROPS_2 = [
    *["lab-gate", "specimen", "lab-column", "lab-cable"],
    *["control-desk", "cabinets", "lab-cart", "flask-crate"],
]
LAB_PROPS_3 = ["flood-wave", "lab-sill", "lab-clump-0", "lab-clump-1", "lab-clump-2"]

# Details for the foot of things. Their names start with the place they belong to.
CLUMPS_1 = [f"town-clump-{i}" for i in range(4)] + [f"graves-clump-{i}" for i in range(4)]
CLUMPS_2 = [None, *(f"mansion-clump-{i}" for i in range(1, 4))] + [f"snow-clump-{i}" for i in range(4)]

# Chalk signs, white on black.
MARKS = ["warning", "hide", "breath", "key", "lure", "two", "line", "twelve"]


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


def cut_far_layer(name):
    image = read_cutout(name)
    rows = np.where(image[..., 3].max(1) > 40)[0]
    save(ART, name, image[rows.min() : rows.max() - 6])


def cut_ground(name, blend=90):
    """The ground repeats, so its right edge is blended into the left one."""
    image = read_cutout(name)
    first = np.where((image[..., 3] > 200).mean(1) > 0.9)[0][0]
    image = image[first - 26 :].astype(float)
    fade = np.linspace(0, 1, blend)[None, :, None]
    tile = image[:, :-blend].copy()
    tile[:, :blend] = image[:, -blend:] * (1 - fade) + image[:, :blend] * fade
    save(ART, name, tile.astype(np.uint8), 88)


def cut_far_seam(name, blend=70):
    """Like cut_far_layer, for a layer whose edges do not match."""
    image = read_cutout(name)
    rows = np.where(image[..., 3].max(1) > 40)[0]
    # The lowest part is plain earth, and the street hides it anyway.
    image = image[rows.min() : rows.min() + int(0.78 * (rows.max() - rows.min()))].astype(float)
    fade = np.linspace(0, 1, blend)[None, :, None]
    tile = image[:, :-blend].copy()
    tile[:, :blend] = image[:, -blend:] * (1 - fade) + image[:, :blend] * fade
    save(ART, name, tile.astype(np.uint8))


def rotated(pixels, pivot, degrees, radius):
    """Turns a drawing counter-clockwise around a point and returns a square centered on that point."""
    matrix = cv2.getRotationMatrix2D(pivot, degrees, 1)
    matrix[:, 2] += radius - np.array(pivot)
    # Premultiplied, so the transparent pixels do not darken the edges.
    image = pixels.astype(np.float32)
    image[..., :3] *= image[..., 3:] / 255
    image = cv2.warpAffine(image, matrix, (2 * radius, 2 * radius), flags=cv2.INTER_AREA)
    image[..., :3] *= 255 / np.maximum(image[..., 3:], 1)
    return image.clip(0, 255).astype(np.uint8)


def cut_items():
    """The phone and the lever are used tilted, and the game only draws upright images."""
    cut_objects("items", ITEMS, rows=2)
    phone = np.array(Image.open(ART / "phone.webp").convert("RGBA"))
    phone[..., :3] = phone[..., :3].mean(2, keepdims=True)
    # Seen exactly from the side it is too thin to read at this size.
    phone = cv2.resize(phone, None, fx=1, fy=2.4, interpolation=cv2.INTER_CUBIC)
    height, width = phone.shape[:2]
    save(ART, "phone", rotated(phone, (width / 2, height / 2), 22, int(width / 1.3)))

    lever = np.array(Image.open(ART / "lever.webp").convert("RGBA"))
    (ART / "lever.webp").unlink()
    height, width = lever.shape[:2]
    pivot = (width / 2, height - 0.1 * height)
    for name, degrees in (("lever-off", 40), ("lever-on", -40)):
        save(ART, name, rotated(lever, pivot, degrees, int(0.95 * height)))


def cut_ladder():
    """Six evenly spaced rungs, cut halfway between rungs so the piece can be stacked."""
    image = read_cutout("ladder")
    alpha = image[..., 3] > 128
    columns = np.where(alpha.mean(0) > 0.5)[0]
    left, right = columns.min(), columns.max() + 1
    inside = alpha[:, (left + right) // 2]
    edges = np.flatnonzero(np.diff(np.r_[0, inside.astype(int), 0]))
    centers = (edges[::2] + edges[1::2]) / 2
    if len(centers) != 8:
        raise SystemExit(f"ladder: expected 8 rungs, found {len(centers)}")
    period = (centers[6] - centers[1]) / 5
    print("ladder rung spacing", np.diff(centers))
    top = round(centers[1] - period / 2)
    # The rust was drawn brighter than the rest of the town.
    gray = image[..., :3].mean(2, keepdims=True)
    image[..., :3] = (gray + (image[..., :3] - gray) * 0.6) * 0.8
    save(ART, "ladder", image[top : round(top + 6 * period), left:right])


def cut_face(name):
    """A drawing that fills its whole image: the close-ups of the creatures and the rooms."""
    Image.fromarray(read_rgb(name)).save(ART / f"{name}.webp", quality=88, method=5)


def cut_marks():
    """Brightness becomes opacity. The signs are loose strokes, so each row is split at its emptiest columns."""
    light = read_rgb("marks").max(2).astype(np.float32)
    alpha = np.clip((light - 40) / 170, 0, 1) * 255
    height, width = alpha.shape
    for row in range(2):
        strip = alpha[row * height // 2 : (row + 1) * height // 2]
        ink = cv2.blur(strip.sum(0).reshape(1, -1), (15, 1))[0]
        cuts = [0]
        for column in range(1, 4):
            start = column * width // 4 - 80
            cuts.append(start + int(ink[start : start + 160].argmin()))
        cuts.append(width)
        for column in range(4):
            cell = strip[:, cuts[column] : cuts[column + 1]]
            ys, xs = np.where(cell > 60)
            cell = cell[ys.min() : ys.max() + 1, xs.min() : xs.max() + 1]
            white = np.full((*cell.shape, 3), 255)
            save(ART, f"mark-{MARKS[row * 4 + column]}", np.dstack([white, cell]).astype(np.uint8))


def cut_papers():
    """The sheets the notes are written on. They are shown by the page, not by the game canvas."""
    for name in ("notice", "notebook", "letter", "burnt", "child"):
        cut_objects(f"paper-{name}", [name], PAPERS)


def cut_lab_details():
    """Two small things that were drawn as a part of something bigger."""
    crate = np.array(Image.open(ART / "flask-crate.webp").convert("RGBA"))
    save(ART, "flask", crate[:133, 184:252])
    stare = np.array(Image.open(ATTENDANT / "stare.webp").convert("RGBA"))
    save(ART, "badge", stare[214:284, 166:211])


def match_color(name, reference):
    """Gives a drawing the average colour of another one, for sheets that came out in another tone."""
    read = lambda n: cv2.cvtColor(np.array(Image.open(MOURNER / f"{n}.webp").convert("RGBA"))[..., :3], cv2.COLOR_RGB2LAB)
    alpha = np.array(Image.open(MOURNER / f"{name}.webp"))[..., 3]
    reference_alpha = np.array(Image.open(MOURNER / f"{reference}.webp"))[..., 3]
    lab = read(name).astype(np.float32)
    lab += read(reference)[reference_alpha > 200].mean(0) - lab[alpha > 200].mean(0)
    rgb = cv2.cvtColor(lab.clip(0, 255).astype(np.uint8), cv2.COLOR_LAB2RGB)
    save(MOURNER, name, np.dstack([rgb, alpha]))


def erase_rope():
    """The second tree was drawn with a rope hanging from a branch, which says more than the place needs."""
    pixels = np.array(Image.open(ART / "dead-tree-2.webp").convert("RGBA"))
    pixels[600:970, 192:256, 3] = 0
    save(ART, "dead-tree-2", pixels)


def erase_breath():
    """Two drawings of the postman came with a puff of breath. The game draws its own."""
    for name, boxes in {
        "stand": [(272, 110, 337, 190), (112, 98, 134, 127)],
        "search": [(376, 0, 451, 80), (394, 78, 451, 92)],
    }.items():
        pixels = np.array(Image.open(POSTMAN / f"{name}.webp").convert("RGBA"))
        for left, top, right, bottom in boxes:
            pixels[top:bottom, left:right, 3] = 0
        xs = np.where(pixels[..., 3] > 20)[1]
        save(POSTMAN, name, pixels[:, xs.min() : xs.max() + 1])


def find_eyes(name):
    """The two biggest yellow-green spots in the upper body. They glow over the darkness."""
    image = np.array(Image.open(SNUFFER / f"{name}.webp").convert("RGBA")).astype(int)
    red, green, blue, alpha = (image[..., i] for i in range(4))
    glow = ((red > 170) & (green > 190) & (blue < 170) & (alpha > 200)).astype(np.uint8)
    glow[int(image.shape[0] * 0.48) :] = 0
    count, _, stats, centers = cv2.connectedComponentsWithStats(cv2.dilate(glow, np.ones((3, 3))))
    spots = sorted(range(1, count), key=lambda i: -stats[i, 4])[:2]
    return [[round(float(v)) for v in centers[i]] for i in spots if stats[i, 4] > 20]


def main():
    cut_objects("buildings-1", ["pharmacy", "hotel", "cinema"])
    cut_objects("buildings-2", ["grocery", "apartments", "police-station"])
    cut_objects("props-1", PROPS_1, rows=2)
    cut_objects("props-2", PROPS_2, rows=2)
    cut_objects("props-3", PROPS_3, rows=2)
    cut_objects("props-4", PROPS_4, rows=2)
    cut_items()
    cut_ladder()
    cut_marks()
    cut_face("snuffer-face")
    cut_face("mourner-face")
    cut_far_layer("houses")
    cut_far_seam("cemetery-far")
    cut_ground("ground")
    cut_ground("cemetery-ground")
    cut_objects("cemetery-buildings", ["crypt", "chapel", "niches", "bell-tower"])
    cut_objects("cemetery-props", CEMETERY_PROPS, rows=2)
    cut_objects("dead-tree", ["dead-tree"])
    cut_objects("dead-tree-2", ["dead-tree-2"])
    erase_rope()
    cut_objects("cemetery-props-2", CEMETERY_PROPS_2, rows=2)
    cut_objects("boards", ["hoarding", "wide-hoarding", "slate", "canvas"], rows=2)
    cut_objects("mansion-furniture", MANSION_FURNITURE, rows=2)
    cut_objects("mansion-objects", MANSION_OBJECTS, rows=2)
    cut_objects("housekeeper", ["stand", "listen", "search", "stare"], HOUSEKEEPER)
    cut_objects("housekeeper-walk", [f"walk-{i}" for i in range(4)], HOUSEKEEPER)
    cut_objects("housekeeper-run", [f"run-{i}" for i in range(4)], HOUSEKEEPER, rows=2)
    cut_face("housekeeper-face")
    cut_ground("mansion-floor")
    for room in ("room-hall", "room-dining", "room-library"):
        cut_face(room)
    cut_objects("mourner", ["weep", "peek", None, None], MOURNER)
    cut_objects("mourner-walk", [f"walk-{i}" for i in range(4)], MOURNER)
    cut_objects("mourner-run", [f"run-{i}" for i in range(4)], MOURNER, rows=2)
    for i in range(4):
        match_color(f"run-{i}", "walk-0")
    cut_papers()
    cut_objects("clumps-1", CLUMPS_1, rows=2)
    cut_objects("clumps-2", CLUMPS_2, rows=2)
    cut_objects("village-buildings", ["cabin", "post-office", "inn", "barn"], rows=2)
    cut_objects("village-props", VILLAGE_PROPS, rows=2)
    cut_objects("village-gate", ["village-gate", "shed"])
    cut_objects("village-pine", ["snow-pine"])
    cut_objects("village-props-2", VILLAGE_PROPS_2, rows=2)
    cut_ground("snow-ground")
    cut_far_seam("snow-far")
    cut_objects("postman", ["stand", "sniff", "search", "stare"], POSTMAN)
    erase_breath()
    cut_objects("postman-walk", [f"walk-{i}" for i in range(4)], POSTMAN, rows=2)
    cut_objects("postman-run", [f"run-{i}" for i in range(4)], POSTMAN, rows=2)
    cut_face("postman-face")
    Image.fromarray(read_rgb("snow-sky")).save(ART / "snow-sky.webp", quality=90, method=5)
    Image.fromarray(read_rgb("sky")).save(ART / "sky.webp", quality=90, method=5)

    cut_objects("lab-props", LAB_PROPS, rows=2)
    cut_objects("lab-props-2", LAB_PROPS_2, rows=2)
    cut_objects("lab-props-3", LAB_PROPS_3, rows=2)
    cut_ground("lab-floor")
    cut_lab_details()
    cut_face("attendant-face")
    for ending in ("ending-dawn", "ending-coat"):
        cut_face(ending)
    for room in ("room-lab", "room-ward", "room-pumps"):
        cut_face(room)
    cut_objects("attendant", ["stand", "listen", "stare", "shock"], ATTENDANT)
    cut_objects("attendant-walk", [f"walk-{i}" for i in range(4)], ATTENDANT)
    cut_objects("attendant-run", [f"run-{i}" for i in range(4)], ATTENDANT, rows=2)

    cut_objects("snuffer-1", [None, None, "snuff", None], SNUFFER)
    cut_objects("snuffer-2", [None, None, "search", "stare"], SNUFFER)
    cut_objects("snuffer-glide", [f"glide-{i}" for i in range(4)], SNUFFER)
    cut_objects("snuffer-gesture", ["snuff-raise", "snuff-cover", "snuff-keep"], SNUFFER)
    cut_objects("snuffer-rush", [f"rush-{i}" for i in range(4)], SNUFFER, rows=2)
    frames = json.loads(SNUFFER_FRAMES.read_text())
    for name, frame in frames.items():
        frame["eyes"] = find_eyes(name)
    SNUFFER_FRAMES.write_text(json.dumps(frames, indent=2) + "\n")


if __name__ == "__main__":
    main()
