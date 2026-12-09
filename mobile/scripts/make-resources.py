# Иконки и заставка из готовой картинки плюшевой капибары (capybara-plush.png, 512×512 с прозрачностью).
# Для магазинов лучше со временем дать исходник 1024×1024+; сейчас картинка мягко увеличивается.
from PIL import Image, ImageDraw
import os
R = os.path.join(os.path.dirname(__file__), '..', 'resources'); os.makedirs(R, exist_ok=True)
src = Image.open(os.path.join(os.path.dirname(__file__), '..', '..', 'capybara-plush.png')).convert('RGBA')
bbox = src.getbbox(); pet = src.crop(bbox)
BG, BG_DARK = (255, 233, 199, 255), (43, 33, 24, 255)
def place(size, frac, bg, yoff=0.0):
    im = Image.new('RGBA', (size, size), bg)
    w, h = pet.size; k = frac * size / max(w, h); p = pet.resize((int(w * k), int(h * k)), Image.LANCZOS)
    im.alpha_composite(p, ((size - p.width) // 2, int((size - p.height) / 2 + yoff * size)))
    return im
def soft_bg(size, inner, outer):
    im = Image.new('RGBA', (size, size), outer); d = ImageDraw.Draw(im)
    for i in range(60, 0, -1):
        t = i / 60; c = tuple(int(inner[j] * (1 - t) + outer[j] * t) for j in range(3)) + (255,)
        r = int(size * 0.75 * t); d.ellipse((size // 2 - r, size // 2 - r, size // 2 + r, size // 2 + r), fill=c)
    return im
bg = soft_bg(1024, (255, 244, 224), (247, 200, 140))
icon = bg.copy(); icon.alpha_composite(place(1024, .78, (0, 0, 0, 0), .03)); icon.convert('RGB').save(os.path.join(R, 'icon-only.png'))
place(1024, .56, (0, 0, 0, 0), .02).save(os.path.join(R, 'icon-foreground.png'))
bg.convert('RGB').save(os.path.join(R, 'icon-background.png'))
place(2732, .34, BG).convert('RGB').save(os.path.join(R, 'splash.png'))
place(2732, .34, BG_DARK).convert('RGB').save(os.path.join(R, 'splash-dark.png'))
print('resources ok')
