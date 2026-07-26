# resize-wargov-thumbs.py <src-dir> <out-dir>
# Resize each raw war.gov thumbnail to an accurate <=50 KB webp (no degrade — PD, D-006).
import sys, os, glob
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
os.makedirs(out, exist_ok=True)
made = 0
for p in glob.glob(os.path.join(src, "*.jpg")):
    g = os.path.splitext(os.path.basename(p))[0]
    try:
        im = Image.open(p).convert("RGB")
    except Exception as e:
        print("  bad image", g, e); continue
    # Cap the long edge at 480px — a card tile is tiny; this alone lands well under 50 KB.
    w = 480
    if im.width > w:
        im = im.resize((w, max(1, round(w*im.height/im.width))), Image.LANCZOS)
    dst = os.path.join(out, g + ".webp")
    # Ensure <=50 KB: step quality down, then shrink the long edge if still over.
    edge = w
    for attempt in range(8):
        q = 72
        cur = im if im.width <= edge else im.resize((edge, max(1, round(edge*im.height/im.width))), Image.LANCZOS)
        cur.save(dst, "WEBP", quality=q, method=6)
        while os.path.getsize(dst) > 50*1024 and q > 30:
            q -= 8
            cur.save(dst, "WEBP", quality=q, method=6)
        if os.path.getsize(dst) <= 50*1024:
            break
        edge = int(edge*0.85)  # still too big at min quality -> smaller dimensions
    made += 1
print("  resized %d -> webp (<=50 KB each)" % made)
