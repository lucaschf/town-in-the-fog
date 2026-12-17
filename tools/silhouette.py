"""Prints how tall an object is along its width, to write its collision steps in the map.js of a level.

    python3 tools/silhouette.py truck barrels

Each pair is x:height, both as fractions of the drawing.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

ART = Path(__file__).resolve().parent.parent / "public/art"

for name in sys.argv[1:]:
    solid = np.array(Image.open(ART / f"{name}.webp"))[..., 3] > 128
    height, width = solid.shape
    tops = np.where(solid.any(0), 1 - solid.argmax(0) / height, 0)
    columns = np.linspace(0, width - 1, 26).astype(int)
    print(f"{name} {width}x{height}", " ".join(f"{x / width:.2f}:{tops[x]:.2f}" for x in columns))
