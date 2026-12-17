"""Draws the pose guides of the ladder, where she is seen from behind.

    python3 tools/pose-rig/back_view.py

The rig in rig.js only knows her side view, so these guides use a simple mannequin. Hands and feet sit
exactly where the rungs are: rung j is at 43.5 + 73.5 * j units above the root, and
she climbs two rungs with every step. The mannequin is too rough to measure against, so the drawings were
anchored by hand in guides.json.
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUTPUT = Path(__file__).resolve().parents[2] / "screenshots/guides"
HEIGHT = 2048
FLOOR = 1960
HOOD, JACKET, SHORTS, CUFF = "#3a3a38", "#4a4a47", "#4a5a70", "#8f9aa8"
TIGHTS, BOOT, SOLE, SKIN = "#6b5648", "#1d1d1d", "#2fe0f0", "#f4d1bc"

# Points are [x, height]. "left" and "right" are her own, which is also how we see them from behind.
POSES = {
    "ladder-0": {
        "head": [0, 620], "neck": [0, 545], "hip": [2, 372],
        "right": {"hand": [70, 705], "elbow": [118, 608], "knee": [50, 222], "foot": [42, 52]},
        "left": {"hand": [-72, 558], "elbow": [-142, 462], "knee": [-112, 330], "foot": [-48, 199]},
    },
    "ladder-1": {
        "head": [5, 628], "neck": [4, 553], "hip": [3, 378],
        "right": {"hand": [70, 631], "elbow": [140, 535], "knee": [88, 272], "foot": [56, 130]},
        "left": {"hand": [-90, 665], "elbow": [-136, 565], "knee": [-76, 268], "foot": [-46, 125]},
    },
    "ladder-top-0": {
        "head": [0, 640], "neck": [0, 562], "hip": [0, 385],
        "right": {"hand": [84, 480], "elbow": [142, 560], "knee": [56, 235], "foot": [42, 52]},
        "left": {"hand": [-84, 480], "elbow": [-142, 560], "knee": [-84, 290], "foot": [-44, 125]},
    },
    "ladder-top-1": {
        "head": [0, 615], "neck": [0, 538], "hip": [0, 380],
        "right": {"hand": [100, 325], "elbow": [112, 430], "knee": [50, 215], "foot": [42, 52]},
        "left": {"hand": [-100, 325], "elbow": [-112, 430], "knee": [-120, 320], "foot": [-78, 190]},
    },
}  # fmt: skip

SHEETS = {"ladder-1": ["ladder-0", "ladder-1"], "ladder-2": ["ladder-top-0", "ladder-top-1"]}


def draw_pose(draw, pose, center, scale):
    def at(point):
        return center + point[0] * scale, FLOOR - point[1] * scale

    def limb(points, width, color):
        line = [at(p) for p in points]
        draw.line(line, fill=color, width=round(width * scale), joint="curve")
        for x, y in line:
            r = width * scale / 2
            draw.ellipse((x - r, y - r, x + r, y + r), fill=color)

    def box(x0, top, x1, bottom, color):
        draw.rounded_rectangle((*at((x0, top)), *at((x1, bottom))), radius=10 * scale, fill=color)

    hip_x, hip = pose["hip"]
    neck_x, neck = pose["neck"]
    for side, sign in (("left", -1), ("right", 1)):
        arm = pose[side]
        limb([[neck_x + sign * 52, neck - 28], arm["elbow"], arm["hand"]], 44, JACKET)
        limb([arm["hand"]], 34, SKIN)
    for side, sign in (("left", -1), ("right", 1)):
        x, sole = pose[side]["foot"]
        knee = pose[side]["knee"]
        thigh = [hip_x + sign * 32, hip - 30]
        limb([thigh, knee], 62, TIGHTS)
        limb([knee, [x, sole + 110]], 44, TIGHTS)
        box(x - 33, sole + 125, x + 33, sole + 10, BOOT)
        box(x - 36, sole + 20, x + 36, sole, SOLE)
        middle = [(thigh[i] * 0.6 + knee[i] * 0.4) for i in (0, 1)]
        limb([thigh, middle], 72, SHORTS)
        limb([middle], 50, CUFF)
    draw.polygon([at((neck_x - 72, neck - 20)), at((neck_x + 72, neck - 20)), at((hip_x + 58, hip + 12)),
                  at((hip_x - 58, hip + 12))], fill=JACKET)  # fmt: skip
    box(hip_x - 60, hip + 16, hip_x + 60, hip - 42, SHORTS)
    head_x, head = pose["head"]
    x, y = at((head_x, head))
    draw.ellipse((x - 64 * scale, y - 72 * scale, x + 64 * scale, y + 88 * scale), fill=HOOD)


def main():
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for sheet, frames in SHEETS.items():
        width = 3072 // len(frames)
        image = Image.new("RGB", (3072, HEIGHT), "#ff00ff")
        draw = ImageDraw.Draw(image)
        for i, frame in enumerate(frames):
            draw_pose(draw, POSES[frame], (i + 0.5) * width, 2.5)
        image.save(OUTPUT / f"{sheet}.jpg", quality=92)
        print(OUTPUT / f"{sheet}.jpg")


if __name__ == "__main__":
    main()
