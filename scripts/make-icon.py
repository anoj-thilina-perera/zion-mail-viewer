# Draws media/logo.png. Run with: python3 scripts/make-icon.py media/logo.png
import sys
from PIL import Image, ImageDraw
S = 1024
im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
# Cream tile with a soft border, like the other Zion icons.
d.rounded_rectangle([8, 8, S - 8, S - 8], radius=190, fill=(253, 243, 235, 255), outline=(236, 214, 198, 255), width=8)
# Envelope body: navy gradient.
x0, y0, x1, y1 = 170, 280, 854, 760
body = Image.new('RGBA', (S, S), (0, 0, 0, 0))
g = ImageDraw.Draw(body)
for y in range(y0, y1):
    t = (y - y0) / (y1 - y0)
    g.line([(x0, y), (x1, y)], fill=(int(27 + 18 * t), int(37 + 26 * t), int(80 + 50 * t), 255))
mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([x0, y0, x1, y1], radius=60, fill=255)
im.paste(body, (0, 0), mask)
d = ImageDraw.Draw(im)
# Flap: cream lines from the top corners meeting in the middle.
cx, cy = S // 2, 560
d.line([(x0 + 40, y0 + 40), (cx, cy), (x1 - 40, y0 + 40)], fill=(253, 243, 235, 255), width=34, joint='curve')
# Orange Zion "Z" badge in the lower right corner.
bx, by, r = 760, 730, 175
d.ellipse([bx - r, by - r, bx + r, by + r], fill=(233, 81, 9, 255), outline=(253, 243, 235, 255), width=26)
w = 40
d.line([(bx - 78, by - 72), (bx + 78, by - 72)], fill='white', width=w)
d.line([(bx + 72, by - 72), (bx - 72, by + 72)], fill='white', width=w)
d.line([(bx - 78, by + 72), (bx + 78, by + 72)], fill='white', width=w)
im.resize((256, 256), Image.LANCZOS).save(sys.argv[1])
im.resize((128, 128), Image.LANCZOS).save(sys.argv[1].replace('.png', '-128.png'))
