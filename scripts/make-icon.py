# Draws media/logo.png: a navy envelope with the Zion mark on its corner.
# Run with: python3 scripts/make-icon.py design/zion-mark.png media/logo.png
import sys
from PIL import Image, ImageDraw, ImageFilter

S = 1024
CREAM = (253, 243, 235, 255)
BORDER = (236, 214, 198, 255)
mark_path, out_path = sys.argv[1], sys.argv[2]
mark = Image.open(mark_path).convert('RGBA')


def scaled(width):
    return mark.resize((width, round(mark.height * width / mark.width)), Image.LANCZOS)


def backing(m, grow, close):
    """A solid cream shape behind the mark: gaps closed, then grown into an outline."""
    pad = grow + close + 4
    big = Image.new('RGBA', (m.width + 2 * pad, m.height + 2 * pad))
    big.alpha_composite(m, (pad, pad))
    a = big.getchannel('A').point(lambda v: 255 if v > 60 else 0)
    for _ in range(close // 4):
        a = a.filter(ImageFilter.MaxFilter(9))
    for _ in range(close // 4):
        a = a.filter(ImageFilter.MinFilter(9))
    for _ in range(grow // 4):
        a = a.filter(ImageFilter.MaxFilter(9))
    shape = Image.new('RGBA', big.size, CREAM)
    shape.putalpha(a.filter(ImageFilter.GaussianBlur(1.5)))
    return shape


def paste_center(im, layer, cx, cy):
    im.alpha_composite(layer, (int(cx - layer.width / 2), int(cy - layer.height / 2)))


im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
ImageDraw.Draw(im).rounded_rectangle([8, 8, S - 8, S - 8], radius=190, fill=CREAM, outline=BORDER, width=8)

# Envelope: navy gradient body and a cream flap.
x0, y0, x1, y1 = 150, 250, 834, 730
body = Image.new('RGBA', (S, S), (0, 0, 0, 0))
g = ImageDraw.Draw(body)
for y in range(y0, y1):
    t = (y - y0) / (y1 - y0)
    g.line([(x0, y), (x1, y)], fill=(int(27 + 18 * t), int(37 + 26 * t), int(80 + 50 * t), 255))
mask = Image.new('L', (S, S), 0)
ImageDraw.Draw(mask).rounded_rectangle([x0, y0, x1, y1], radius=60, fill=255)
im.paste(body, (0, 0), mask)
m = 40
ImageDraw.Draw(im).line([(x0 + m, y0 + m), ((x0 + x1) // 2, y0 + 278), (x1 - m, y0 + m)], fill=CREAM, width=34, joint='curve')

# The Zion mark on the lower right corner.
zion = scaled(380)
paste_center(im, backing(zion, 24, 48), 735, 700)
paste_center(im, zion, 735, 700)

im.resize((256, 256), Image.LANCZOS).save(out_path)
