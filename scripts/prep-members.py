"""Prepare member photos for the "Anggota" section.

For every cut-out PNG in "foto no bg/":
  * portrait   -> src/assets/members/<slug>.png   (head to just below the knee, same scale for everyone)
  * face crop  -> src/assets/members/<slug>-face.png (square, for avatars)

People are scaled so the distance from the top of the head to the feet is the
same for everyone (arms raised above the head do not shrink anyone). The head
is found from the silhouette (top-most part right above the torso).

Run from the project root:  python scripts/prep-members.py
"""
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "foto no bg"
OUT = ROOT / "src" / "assets" / "members"
BODY_H = 1500      # px from top of head to feet, before cropping
CUT = 0.80         # keep head .. 80% of the way to the feet (just below the knee)

# Photos whose feet are outside the frame: the visible height is too short, so the
# person would be scaled up and cut too high. Factor = real head-to-feet / visible,
# measured by matching head width with the other members (aly: cut at the ankles).
SPAN_FIX = {"aly": 1.12}
FACE_SIZE = 320    # avatar size (px)



def find_head(alpha):
    """(head_top, centre_x, head_size) from the silhouette.

    The torso centre is taken from the middle of the body; the head is the
    top-most silhouette directly above it, so a hand raised beside or above the
    head (off the torso axis) does not count as the top of the head.
    """
    m = alpha > 127
    rows = np.where(m.any(axis=1))[0]
    y0, y1 = rows[0], rows[-1]
    hgt = y1 - y0
    mid = m[y0 + int(hgt * 0.35): y0 + int(hgt * 0.5)]
    cols = np.where(mid.any(axis=0))[0]
    cx = (cols[0] + cols[-1]) / 2                    # torso centre
    band = int((cols[-1] - cols[0]) * 0.16)          # narrower than the shoulders
    column = m[:, int(cx - band): int(cx + band)]
    head_top = np.where(column.any(axis=1))[0][0]
    # refine the centre on the head itself (rows just below its top)
    head_rows = m[head_top: head_top + int(hgt * 0.06), int(cx - band * 2): int(cx + band * 2)]
    hc = np.where(head_rows.any(axis=0))[0]
    if len(hc):
        cx = int(cx - band * 2) + (hc[0] + hc[-1]) / 2
    size = (y1 - head_top) * 0.12                    # head height ~ 1/8 of body
    return head_top, cx, size


OUT.mkdir(parents=True, exist_ok=True)
for path in sorted(SRC.glob("*.png")):
    slug = path.stem
    im = Image.open(path).convert("RGBA")
    arr = np.array(im)
    x0, y0, x1, y1 = im.getchannel("A").getbbox()
    head_top, cx, fh = find_head(arr[..., 3])
    span = (y1 - head_top) * SPAN_FIX.get(slug, 1.0)
    k = BODY_H / span
    cut = min(y1, int(head_top + CUT * span))
    body = im.crop((x0, y0, x1, cut))
    body = body.resize((round(body.width * k), round(body.height * k)), Image.LANCZOS)
    body.save(OUT / f"{slug}.png", optimize=True)

    # square head-and-shoulders crop centred on the face
    side = int(fh * 2.6)
    top = int(head_top - fh * 0.2)
    left = int(cx - side / 2)
    face_img = im.crop((left, top, left + side, top + side))
    bg = Image.new("RGBA", face_img.size, (0, 0, 0, 0))
    bg.alpha_composite(face_img)
    bg.resize((FACE_SIZE, FACE_SIZE), Image.LANCZOS).save(OUT / f"{slug}-face.png", optimize=True)
    print(f"{slug:8s} body {body.size}  scale {k:.3f}")
