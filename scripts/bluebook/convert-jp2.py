# convert-jp2.py — convert NARA chunk-5 JPEG-2000 scans to JPEG next to the
# originals (Pillow ships OpenJPEG). Idempotent; run after fetch-record-cards.
from PIL import Image
import os, glob

n = 0
for jp2 in glob.glob('dataSets/sources/nara-bluebook/scans/**/*.jp2', recursive=True):
    out = jp2[:-4] + '.jpg'
    if os.path.exists(out):
        continue
    Image.open(jp2).convert('L').save(out, 'JPEG', quality=88)
    n += 1
print('converted', n, 'jp2 -> jpg')
