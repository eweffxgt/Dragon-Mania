# -*- coding: utf-8 -*-
"""v1.11 三种战斗模式：两张 1080x1440 推广图"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = r"D:\demo\龙之城重置"
RAW = os.path.join(ROOT, "推广", "raw6")
OUT = os.path.join(ROOT, "推广")
W, H = 1080, 1440

MAROON = (70, 2, 28)
INK = (51, 19, 24)
GOLD = (255, 191, 41)
YELLOW = (254, 242, 46)
CREAM = (255, 242, 214)
CRIMSON = (194, 9, 53)
FB = "C:/Windows/Fonts/msyhbd.ttc"
FR = "C:/Windows/Fonts/msyh.ttc"


def f(size, bold=True):
    return ImageFont.truetype(FB if bold else FR, size)


def bg(page=None, total=None):
    im = Image.new("RGB", (W, H), MAROON)
    d = ImageDraw.Draw(im)
    for x in range(0, W, 45):
        d.line([(x, 0), (x, H)], fill=(60, 2, 24), width=1)
    for y in range(0, H, 45):
        d.line([(0, y), (W, y)], fill=(60, 2, 24), width=1)
    d.rectangle([26, 26, W - 27, H - 27], outline=GOLD, width=5)
    d.rectangle([40, 40, W - 41, H - 41], outline=(120, 6, 44), width=2)
    for cx, cy in [(26, 26), (W - 46, 26), (26, H - 46), (W - 46, H - 46)]:
        d.rectangle([cx, cy, cx + 20, cy + 20], fill=GOLD)
    if page:
        d.text((W - 100, H - 58), "%d / %d" % (page, total), font=f(26, False), fill=(255, 214, 160))
    return im


def kicker(d, text, y=64):
    font = f(29)
    tw = d.textlength(text, font=font)
    x = (W - tw) / 2
    d.rectangle([x - 24, y - 10, x + tw + 24, y + 42], fill=CRIMSON, outline=GOLD, width=3)
    d.text((x, y - 2), text, font=font, fill=YELLOW)


def center(d, y, text, font, fill, stroke=6):
    tw = d.textlength(text, font=font)
    d.text(((W - tw) / 2, y), text, font=font, fill=fill, stroke_width=stroke, stroke_fill=INK)


def shot(im, path, top, width):
    s = Image.open(path).convert("RGB")
    sh = int(width * s.height / s.width)
    s = s.resize((width, sh), Image.LANCZOS)
    x = (W - width) // 2
    shadow = Image.new("RGBA", (width + 40, sh + 40), (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rectangle([20, 26, width + 20, sh + 26], fill=(0, 0, 0, 130))
    shadow = shadow.filter(ImageFilter.GaussianBlur(10))
    im.paste(shadow, (x - 20, top - 20), shadow)
    im.paste(s, (x, top))
    d = ImageDraw.Draw(im)
    d.rectangle([x - 5, top - 5, x + width + 4, top + sh + 4], outline=GOLD, width=5)
    return top + sh


def bullets(im, y, items, size=29, gap=54):
    d = ImageDraw.Draw(im)
    font = f(size, bold=False)
    for it in items:
        head, rest = (it.split("|", 1) + [""])[:2] if "|" in it else (None, it)
        d.rectangle([86, y + 15, 102, y + 31], fill=GOLD)
        x = 120
        if head:
            bf = f(size)
            d.text((x, y), head, font=bf, fill=YELLOW, stroke_width=3, stroke_fill=INK)
            x += d.textlength(head, font=bf)
        d.text((x, y), rest, font=font, fill=CREAM, stroke_width=3, stroke_fill=INK)
        y += gap
    return y


# ---------------- 1 封面 ----------------
im = bg(1, 2)
d = ImageDraw.Draw(im)
kicker(d, "版本更新 · v1.11")
center(d, 122, "一局游戏", f(96), GOLD, stroke=8)
center(d, 236, "三种死法", f(96), GOLD, stroke=8)
center(d, 372, "经典 · 地狱 · 肉鸽", f(38, False), CREAM, stroke=4)

b = shot(im, os.path.join(RAW, "mode.png"), 460, 950)
center(d, b + 46, "点 BATTLE 先选模式", f(32, False), (255, 214, 160), stroke=3)

# 三个标签
tags = ["40 回合", "500 万金", "120 个敌人"]
tf = f(30)
pads, gap = 24, 18
ws = [d.textlength(t, font=tf) + pads * 2 for t in tags]
tt = sum(ws) + gap * (len(tags) - 1)
tx = (W - tt) / 2
for t, w in zip(tags, ws):
    d.rectangle([tx, b + 118, tx + w, b + 178], fill=INK, outline=GOLD, width=3)
    d.text((tx + pads, b + 128), t, font=tf, fill=CREAM)
    tx += w + gap

im.save(os.path.join(OUT, "推广3-封面-1080x1440.png"), quality=95)
print("封面")

# ---------------- 2 肉鸽 ----------------
im = bg(2, 2)
d = ImageDraw.Draw(im)
kicker(d, "肉鸽模式")
center(d, 122, "每 3 杀三选一", f(72), GOLD, stroke=7)
b = shot(im, os.path.join(RAW, "cards.png"), 268, 950)
y = bullets(im, b + 44, [
    "全部清空|：三条 20 级龙，0 星 0 技能",
    "四种卡|：升级 / 魔符 / 全队 buff / 技能 +5",
    "120 个敌人|：每 6 个 +3 级，越打越难",
    "不影响存档|：打完就没了，从零再来",
], 28, 52)
center(d, y + 36, "打通 30 个敌人算入门，120 个算通关", f(26, False), (255, 214, 160), stroke=3)
im.save(os.path.join(OUT, "推广3-2-1080x1440.png"), quality=95)
print("肉鸽页")
