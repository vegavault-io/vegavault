# make-placeholder-tiles.py — placeholder tiles, glitch-wash revision (2026-07-23).
# One committed webp per KIND. The 07-21 recipe (blurred sheet + sharp ~30% sliver
# + amber hairline, matching the Tier-2 teasers) is GONE for placeholders: on a
# tile with no real image behind it, the partial-scan look read as a corrupted
# file rather than as a redaction (Troy). Now: a uniformly blurred redacted-paper
# wash with a light horizontal glitch (row displacement + faint banding) — openly
# synthetic, nothing pretending to be a scan — and the CRISP amber kind glyph in
# the BOTTOM-RIGHT corner with NO backing plate. Teasers (degrade-teasers.mjs)
# keep the sliver recipe: those ARE real scans and the disclosure treatment is
# doing its D-036 job there.
# Output: git/thumbnails/ph/<kind>.webp. Deterministic; re-run to regenerate.
import os
import random
from PIL import Image, ImageFilter, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "git", "thumbnails", "ph")
os.makedirs(OUT, exist_ok=True)
W, H = 320, 200
AMBER = (255, 194, 77)

def paper():
    im = Image.new("RGB", (W, H), (214, 212, 206))
    d = ImageDraw.Draw(im)
    y = 22
    for i in range(11):
        wln = int(W * 0.62) if i % 4 != 3 else int(W * 0.34)
        d.rectangle([26, y, 26 + wln, y + 6], fill=(68, 66, 62))
        y += 15
    # Uniform heavy blur — one register across the whole tile, no sharp window.
    out = im.filter(ImageFilter.GaussianBlur(6))
    # Glitch: deterministic per-band horizontal displacement, like a frame that
    # never locked. Seeded so a re-run is byte-stable.
    rng = random.Random(1947)
    g = out.copy()
    yb = 0
    while yb < H:
        bh = rng.randint(6, 18)
        dx = rng.randint(-14, 14)
        band = out.crop((0, yb, W, min(H, yb + bh)))
        g.paste(band, (dx, yb))
        # wrap the exposed edge so no background stripe shows
        if dx > 0:
            g.paste(band.crop((W - dx, 0, W, band.size[1])), (0, yb))
        elif dx < 0:
            g.paste(band.crop((0, 0, -dx, band.size[1])), (W + dx, yb))
        yb += bh
    # faint scan banding, uniform, so the wash reads as signal noise not paper
    band_overlay = Image.new("L", (W, H), 0)
    bd = ImageDraw.Draw(band_overlay)
    for yy in range(0, H, 4):
        bd.line([(0, yy), (W, yy)], fill=14)
    g = Image.composite(Image.new("RGB", (W, H), (10, 12, 16)), g, band_overlay)
    return Image.blend(g, Image.new("RGB", (W, H), (16, 19, 24)), 0.46)

# Glyphs draw with NO plate (Troy, 2026-07-23) — the wash is dim enough that the
# amber strokes carry on their own; a shadow pass keeps them legible.
def _shadowed(d, fn, cx, cy):
    fn(d, cx + 1, cy + 1, (10, 12, 15))
    fn(d, cx, cy, AMBER)

def g_document(d, cx, cy, col):
    w, h, fold = 26, 34, 9; x0, y0 = cx - w // 2, cy - h // 2
    d.polygon([(x0, y0), (x0 + w - fold, y0), (x0 + w, y0 + fold), (x0 + w, y0 + h), (x0, y0 + h)], outline=col, width=3)
    d.line([(x0 + w - fold, y0), (x0 + w - fold, y0 + fold), (x0 + w, y0 + fold)], fill=col, width=3)
    for i in range(3):
        yy = y0 + 13 + i * 7; d.line([(x0 + 5, yy), (x0 + w - 5, yy)], fill=col, width=2)

def g_report(d, cx, cy, col):
    w, h, fold = 26, 34, 9; x0, y0 = cx - w // 2, cy - h // 2
    d.polygon([(x0, y0), (x0 + w - fold, y0), (x0 + w, y0 + fold), (x0 + w, y0 + h), (x0, y0 + h)], outline=col, width=3)
    d.line([(x0 + w - fold, y0), (x0 + w - fold, y0 + fold), (x0 + w, y0 + fold)], fill=col, width=3)
    bx, by = x0 + 6, y0 + h - 7
    for i, bh in enumerate([7, 13, 9, 15]):
        d.rectangle([bx + i * 4, by - bh, bx + i * 4 + 2, by], fill=col)

def g_video(d, cx, cy, col):
    d.rounded_rectangle([cx - 19, cy - 14, cx + 19, cy + 14], radius=5, outline=col, width=3)
    d.polygon([(cx - 5, cy - 8), (cx - 5, cy + 8), (cx + 9, cy)], fill=col)

def g_photo(d, cx, cy, col):
    d.rounded_rectangle([cx - 19, cy - 15, cx + 19, cy + 15], radius=5, outline=col, width=3)
    d.ellipse([cx + 3, cy - 10, cx + 12, cy - 1], outline=col, width=2)
    d.line([(cx - 15, cy + 10), (cx - 3, cy - 2), (cx + 5, cy + 7), (cx + 15, cy - 3)], fill=col, width=3, joint="curve")

def g_audio(d, cx, cy, col):
    d.polygon([(cx - 14, cy - 5), (cx - 7, cy - 5), (cx - 1, cy - 11), (cx - 1, cy + 11), (cx - 7, cy + 5), (cx - 14, cy + 5)], outline=col, width=3)
    for r in (6, 11):
        d.arc([cx + 2 - r + 5, cy - r, cx + 2 + r + 5, cy + r], -55, 55, fill=col, width=2)

def g_radar(d, cx, cy, col):
    for r in (7, 13, 19):
        d.ellipse([cx - r, cy - r, cx + r, cy + r], outline=col, width=2)
    d.line([(cx, cy), (cx + 13, cy - 13)], fill=col, width=3)
    d.ellipse([cx + 8, cy - 16, cx + 13, cy - 11], fill=col)

GLYPHS = {"document": g_document, "report": g_report, "video": g_video,
          "photo": g_photo, "audio": g_audio, "radar": g_radar}

# BOTTOM-RIGHT corner, no plate. Inset far enough that object-fit:cover keeps
# it visible at the tile aspect ratios in use (tiles crop sides, not corners
# this deep in).
GX, GY = W - 34, H - 30

# Glyph removed from thumbnails (2026-07-24): the baked corner glyph was clipped
# by object-fit:cover at the tile aspect ratios in use. Tiles are now the
# glitch-wash paper only. _shadowed / g_* / GLYPHS / GX,GY left as dead code.
for kind, fn in GLYPHS.items():
    im = paper(); d = ImageDraw.Draw(im)
    p = os.path.join(OUT, kind + ".webp")
    im.save(p, "WEBP", quality=82, method=6)
    print("  %-9s %d bytes" % (kind, os.path.getsize(p)))
print("done -> git/thumbnails/ph/")
