# compose.py <out dir> : shade.png + lines.png -> the served files, transparent
# wherever the page's own ground shows. Needs numpy and Pillow.
#   survey-<theme>.webp, -2x.webp   the picture
#   survey-small-<theme>.webp       its middle, quieter, for a screen where the words cover it
#   survey-lines.webp, -2x.webp     every contour line, as alpha alone: the page colours it
import sys
import numpy as np
from PIL import Image

out = sys.argv[1]
load = lambda f, size=None: np.asarray(Image.open(f).convert('RGB').resize(size or Image.open(f).size, Image.BICUBIC)).astype(float) / 255
mask = load('lines.png')
shade = load('shade.png', mask.shape[1::-1])    # soft light, so half size is enough
line, charted, front = mask[..., 0], mask[..., 1], mask[..., 2]
h, w = line.shape
hexa = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255
smooth = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1))
bottom = smooth((1 - np.linspace(0, 1, h))[:, None] / .16)          # gone before the rule under the masthead
hill = 1 - np.exp(-np.clip(shade.max(-1) - .012, 0, 1) / .22)       # the light only hints at the ground
# a haze over the summit, where the Dark/Light switch is printed (in 1x pixels)
X, Y = np.meshgrid(np.arange(w) / 2, np.arange(h) / 2)
haze = 1 - .80 * smooth((1500 - X) / 50) * smooth((X - 1165) / 50) * smooth((78 - Y) / 26)
line, front = line * haze, front * haze


def over(layers):
    """Stack (colour, alpha) layers, first at the bottom, into one straight-alpha image."""
    rgb, a = np.zeros((h, w, 3)), np.zeros((h, w))
    for c, x in layers:
        x = np.clip(x, 0, 1); rgb = rgb * (1 - x[..., None]) + c * x[..., None]; a = a * (1 - x) + x
    return rgb / np.maximum(a[..., None], 1e-6), a


# colour and strength of: the ground, a line (uncharted, and how much charting adds), the frontier
THEMES = {
    'dark': (('#6d63d8', .17), ('#6a60ff', .07, .93), '#cdc7ff'),
    'light': (('#6f66b8', .20), ('#3a35b8', .10, .75), '#2f2b9e'),
}


def picture(theme, lines=1, frontier=1):
    (ground, g), (ink, base, gain), bright = THEMES[theme]
    return over([(hexa(ground), hill * g), (hexa(ink), line * (base + gain * charted) * lines), (hexa(bright), front * frontier)])


def save(c, a, name, scale=1, q=80):
    im = Image.fromarray((np.dstack([c, a * bottom]) * 255 + .5).astype('uint8'))
    if scale != 1: im = im.resize((round(im.width * scale), round(im.height * scale)), Image.LANCZOS)
    im.save(f'{out}/{name}.webp', quality=q, alpha_quality=80, method=6)


for t in THEMES:
    c, a = picture(t); save(c, a, f'survey-{t}-2x'); save(c, a, f'survey-{t}', .5, 84)
    c, a = picture(t, .24, .15); x0 = (w - 2176) // 2; save(c[:, x0:x0 + 2176], a[:, x0:x0 + 2176], f'survey-small-{t}', .6, 72)
save(np.zeros((h, w, 3)), line, 'survey-lines-2x', q=1); save(np.zeros((h, w, 3)), line, 'survey-lines', .5, 1)
