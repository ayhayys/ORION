"""Trace the ORION logo pieces into vector outlines for the 3D emblem.

Every piece PNG is located inside the full-colour emblem (scale + position),
traced into polygons (outer + holes) and written to src/data/emblem.json in
emblem space: origin at the centre, y up, emblem height = 2 units. A downsized
copy of each piece goes to public/emblem/ and is used as the front-face
texture, so the 3D model keeps the original gradients.

Run from the project root:
    python scripts/trace-logo.py "../Logo + Filosofi"
"""
import json, sys
from pathlib import Path
import cv2
import numpy as np
from PIL import Image

SRC = Path(sys.argv[1])
ROOT = Path(__file__).resolve().parent.parent
OUT_JSON = ROOT / "src" / "data" / "emblem.json"
OUT_TEX = ROOT / "public" / "emblem"
WORK_H = 900      # emblem height (px) used for matching and tracing
TEX_MAX = 1024    # max texture side (px)

# file, name, z (layer depth, back to front), thickness, has a mirrored twin
PIECES = [
    ("Asset 9@4x.png", "sayap", 0.00, 0.10, False),
    ("Asset 8@4x.png", "api-pendamping", 0.05, 0.08, False),
    ("Asset 3@4x.png", "api", 0.10, 0.14, False),
    ("Asset 5@4x.png", "lingkaran", 0.14, 0.10, True),
    ("Asset 4@4x.png", "pena", 0.24, 0.12, False),
]

# Full-colour emblem = Asset 11 without the wordmark (rows above the first gap).
full = Image.open(SRC / "Asset 11@4x.png").convert("RGBA")
rows = np.where(np.array(full.getchannel("A")).max(axis=1) > 127)[0]
cut = rows[np.where(np.diff(rows) > 1)[0][0]] + 1
full = full.crop((0, 0, full.width, cut))
full = full.crop(full.getchannel("A").getbbox())
s = WORK_H / full.height
full = full.resize((round(full.width * s), WORK_H), Image.LANCZOS)
FW, FH = full.size
F = np.array(full).astype(np.float32)
F_rgb = F[..., :3]
INSIDE = F[..., 3] > 127
taken = np.zeros(INSIDE.shape, bool)   # silhouette area already claimed by placed pieces


def to_emblem(pts):
    """Emblem pixels (y down) -> emblem units (centre origin, y up, height 2)."""
    k = 2.0 / FH
    return [[round((x - FW / 2) * k, 4), round((FH / 2 - y) * k, 4)] for x, y in pts]


def place(piece, flip):
    """Scale and position where the piece fits the emblem best (shape + colour)."""
    src = piece[:, ::-1] if flip else piece
    # +1 unclaimed emblem, 0 claimed (a piece may sit behind it), -1 outside
    signed = np.where(INSIDE, np.where(taken, 0.0, 1.0), -1.0).astype(np.float32)
    best = None
    for k in np.geomspace(0.08, 1.2, 120):
        t = cv2.resize(src, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
        th, tw = t.shape[:2]
        if th >= FH or tw >= FW or min(th, tw) < 8:
            continue
        m = (t[..., 3] > 127).astype(np.float32)
        _, sc, _, (x, y) = cv2.minMaxLoc(cv2.matchTemplate(signed, m, cv2.TM_CCORR))
        inside = sc / m.sum()                 # share of the piece on unclaimed emblem area
        if inside < 0.6:
            continue
        mb = (m > 0) & ~taken[y:y + th, x:x + tw]   # compare colour only where visible
        err = np.abs(F_rgb[y:y + th, x:x + tw][mb] - t[..., :3][mb]).mean()
        score = err - 0.02 * np.sqrt(mb.sum())  # a tiny copy fits anywhere: reward size
        if best is None or score < best[0]:
            best = (score, k, x, y, inside, err)
    return best


def bleed(rgba):
    """Opaque RGB texture: colours spread into transparent pixels.

    The bevel and edge UVs sample just outside the silhouette; without this the
    3D edges would pick up the black of transparent pixels.
    """
    rgb = rgba[..., :3].astype(np.float32)
    a = (rgba[..., 3:4].astype(np.float32) / 255.0 > 0.5).astype(np.float32)
    out = rgb * a
    filled = a.copy()
    for k in (3, 9, 27, 81, 243):
        num = cv2.blur(rgb * a, (k, k))
        den = cv2.blur(a, (k, k))[..., None]
        est = num / np.maximum(den, 1e-6)
        take = (filled == 0) & (den > 1e-4)
        out = np.where(take, est, out)
        filled = np.where(take, 1.0, filled)
    out = np.where(filled == 0, rgb.mean(axis=(0, 1)), out)
    return np.clip(out, 0, 255).astype(np.uint8)


def trace(alpha_hi, ox, oy, factor):
    """Polygons (outer + holes) of a mask traced at `factor` x the emblem scale."""
    mask = (alpha_hi > 127).astype(np.uint8)
    contours, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    if hier is None:
        return []
    hier = hier[0]

    def simp(c):
        pts = cv2.approxPolyDP(c, 1.0, True)[:, 0, :]
        return to_emblem([(ox + px / factor, oy + py / factor) for px, py in pts])

    shapes = []
    for i, c in enumerate(contours):
        if hier[i][3] != -1 or cv2.contourArea(c) < 60:
            continue
        holes, j = [], hier[i][2]
        while j != -1:
            if cv2.contourArea(contours[j]) >= 30:
                holes.append(simp(contours[j]))
            j = hier[j][0]
        shapes.append({"outer": simp(c), "holes": holes})
    return shapes


OUT_TEX.mkdir(parents=True, exist_ok=True)
pieces = []
ORDER = ["sayap", "pena", "api", "lingkaran", "api-pendamping"]
for fname, name, z, depth, mirrored in sorted(PIECES, key=lambda p: ORDER.index(p[1])):
    im = Image.open(SRC / fname).convert("RGBA")
    im = im.crop(im.getchannel("A").getbbox())
    tex = im.copy()
    tex.thumbnail((TEX_MAX, TEX_MAX), Image.LANCZOS)
    Image.fromarray(bleed(np.array(tex))).save(OUT_TEX / f"{name}.webp", "WEBP", quality=88)
    small = im.copy()
    small.thumbnail((1200, 1200), Image.LANCZOS)
    P = np.array(small).astype(np.float32)

    for flip in ((False, True) if mirrored else (False,)):
        _, k, x, y, inside, err = place(P, flip)
        tw, th = round(P.shape[1] * k), round(P.shape[0] * k)
        factor = 2
        hi = np.array(im.resize((tw * factor, th * factor), Image.LANCZOS).getchannel("A"))
        if flip:
            hi = hi[:, ::-1]
        shapes = trace(hi, x, y, factor)
        lo = cv2.resize(hi, (tw, th), interpolation=cv2.INTER_AREA) > 127
        taken[y:y + th, x:x + tw] |= cv2.dilate(lo.astype(np.uint8), np.ones((3, 3), np.uint8)).astype(bool)
        (bx0, by0), (bx1, by1) = to_emblem([(x, y + th), (x + tw, y)])
        pieces.append({"name": name, "z": z, "depth": depth, "flip": flip,
                       "texture": f"/emblem/{name}.webp",
                       "bounds": [bx0, by0, bx1, by1],   # minX, minY, maxX, maxY (emblem units)
                       "shapes": shapes})
        npts = sum(len(sh["outer"]) + sum(map(len, sh["holes"])) for sh in shapes)
        print(f"{name:15s} flip={flip!s:5s} k={k:.3f} at ({x},{y}) {tw}x{th} "
              f"inside={inside:.3f} colourErr={err:.1f} shapes={len(shapes)} pts={npts}")

OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
OUT_JSON.write_text(json.dumps({"aspect": FW / FH, "pieces": pieces}, separators=(",", ":")))
print("wrote", OUT_JSON, f"{OUT_JSON.stat().st_size / 1024:.0f} KB")
