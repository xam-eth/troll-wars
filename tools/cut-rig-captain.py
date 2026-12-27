#!/usr/bin/env python3
"""Potong sprite Captain America pose samping jadi 11 potongan rig cutout
+ perisai sebagai senjata (weapon_shield). Pipeline sama dengan
tools/cut-rig-ironman.py: mask poligon manual + overlap sendi, area di
bawah perisai/lengan diisi warna kostum agar rotasi tidak bolong.
Sumber: generate dari foto referensi (game/assets/rig/captain/SOURCES.md).
Output: game/assets/rig/captain/*.png + rig.json (ruang rig 300px,
tampil 150px di kanvas 1080x1920)."""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = "game/assets/rig/captain-src/media-generation-using-the-reference-photos-one-0-a3a5d18c-adac-4799-bc8e-4e5ebde66a80.webp"
OUT = "game/assets/rig/captain"
RIG_H = 300.0

im = Image.open(SRC).convert("RGB")
W, H = im.size
arr = np.asarray(im).astype(np.int16)
dist = 255 - arr.min(axis=2)
alpha = np.clip((dist - 18) * 6, 0, 255).astype(np.uint8)
rgba = np.dstack([np.asarray(im), alpha])

def poly_mask(points):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(points, fill=255)
    return np.asarray(m) > 0

def ellipse_mask(cx, cy, rx, ry):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).ellipse([cx-rx, cy-ry, cx+rx, cy+ry], fill=255)
    return np.asarray(m) > 0

def fill_holes(img_rgba, hole):
    out = img_rgba.copy().astype(np.float32)
    known = (~hole) & (out[:, :, 3] > 10)
    for _ in range(80):
        if known[hole].all():
            break
        acc = np.zeros_like(out[:, :, :3]); cnt = np.zeros((H, W), np.float32)
        for dy, dx in ((1,0),(-1,0),(0,1),(0,-1)):
            sh = np.roll(out[:, :, :3], (dy, dx), axis=(0, 1))
            sk = np.roll(known, (dy, dx), axis=(0, 1))
            acc += sh * sk[:, :, None]; cnt += sk
        frontier = hole & ~known & (cnt > 0)
        out[:, :, :3][frontier] = acc[frontier] / cnt[frontier][:, None]
        known |= frontier
    out[:, :, 3][hole] = 255
    pil = Image.fromarray(out.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))
    res = np.asarray(pil).copy()
    keep = ~hole
    res[keep] = img_rgba[keep]
    return res

# Poligon koordinat sumber 1152x2048 (grid overlay). Karakter menghadap kanan,
# perisai besar di lengan dekat (kiri gambar), lengan jauh sarung tangan merah
# di kanan badan.
PARTS = {
    "head":        ([(340,110),(860,110),(860,560),(800,690),(560,700),(430,640),(340,480)], (600,650), 6),
    "torso":       ([(340,600),(700,640),(770,820),(760,1160),(700,1200),(430,1200),(340,1000),(330,740)], (580,1140), 3),
    "arm_far_upper":([(680,880),(800,920),(810,1120),(690,1120)], (730,950), 1),
    "arm_far_fore": ([(730,1040),(850,1040),(850,1400),(740,1400)], (780,1100), 1),
    "arm_near_upper":([(320,660),(590,680),(590,980),(440,1010),(330,900)], (440,730), 7),
    "arm_near_fore": ([(430,1240),(650,1240),(650,1460),(450,1460)], (540,1300), 8),
    "leg_far_thigh": ([(580,1120),(770,1120),(760,1520),(600,1520)], (670,1180), 1),
    "leg_far_shin":  ([(550,1440),(860,1440),(860,1880),(550,1880)], (660,1490), 1),
    "leg_near_thigh":([(400,1120),(680,1120),(670,1540),(420,1540)], (560,1160), 4),
    "leg_near_shin": ([(380,1460),(740,1460),(740,1940),(380,1940)], (540,1500), 5),
}
# Perisai: elips pusat (415,1175) rx 232 ry 268 — senjata di lengan dekat.
SHIELD = (415, 1175, 232, 268)
FILL = {
    # torso di bawah lengan dekat + perisai
    "torso": [(330,700),(650,720),(640,1200),(430,1200),(340,1000)],
    # paha dekat di bawah perisai/sarung tangan
    "leg_near_thigh": [(400,1120),(680,1120),(670,1540),(420,1540)],
    # lengan bawah dekat sebagian tertutup perisai: isi warna sarung tangan
    "arm_near_fore": [(430,1240),(650,1240),(650,1460),(450,1460)],
}

ys, xs = np.where(alpha > 10)
bbox = (xs.min(), ys.min(), xs.max(), ys.max())
scale = RIG_H / (bbox[3] - bbox[1])
print("bbox", bbox, "scale", round(scale, 4))
os.makedirs(OUT, exist_ok=True)
meta = {"rig_height": RIG_H, "display_height": 150, "parts": {}}

def save_part(name, part, pivot, z):
    ys2, xs2 = np.where(part[:, :, 3] > 10)
    x0, x1, y0, y1 = xs2.min(), xs2.max(), ys2.min(), ys2.max()
    crop = Image.fromarray(part[y0:y1+1, x0:x1+1])
    nw, nh = max(1, round(crop.width*scale)), max(1, round(crop.height*scale))
    crop = crop.resize((nw, nh), Image.LANCZOS)
    crop.save(f"{OUT}/{name}.png")
    meta["parts"][name] = {
        "file": f"{name}.png", "z": z,
        "pivot_rig": [round((pivot[0]-bbox[0])*scale, 1), round((pivot[1]-bbox[1])*scale, 1)],
        "offset_in_part": [round((pivot[0]-x0)*scale, 1), round((pivot[1]-y0)*scale, 1)],
        "size": [nw, nh],
    }
    print(name, crop.size, "pivot", meta["parts"][name]["pivot_rig"])

for name, (poly, pivot, z) in PARTS.items():
    mask = poly_mask(poly)
    # Perisai = senjata terpisah. Potongan di belakang perisai (torso, paha,
    # lengan dekat): area elips perisai dibuang dari gambar lalu diisi warna
    # kostum tetangga, supaya tidak ada fragmen perisai dobel dan tidak bolong
    # saat perisai bergerak.
    shield_area = mask & ellipse_mask(SHIELD[0], SHIELD[1], SHIELD[2]+16, SHIELD[3]+16)
    if name in ("torso", "leg_near_thigh", "leg_far_thigh", "arm_near_upper"):
        part = rgba.copy()
        part[:, :, 3] = np.where(mask & ~shield_area, part[:, :, 3], 0)
        part = fill_holes(part, shield_area)
        part[:, :, 3] = np.where(mask, np.maximum(part[:, :, 3],
            np.where(shield_area, 255, 0)), 0)
    else:
        mask = mask & ~ellipse_mask(SHIELD[0], SHIELD[1], SHIELD[2]+16, SHIELD[3]+16)
        part = rgba.copy()
        part[:, :, 3] = np.where(mask, part[:, :, 3], 0)
        if FILL.get(name):
            hole = poly_mask(FILL[name]) & mask
            part = fill_holes(part, hole)
            part[:, :, 3] = np.where(mask, np.maximum(part[:, :, 3],
                np.where(hole, 255, 0)), 0)
    save_part(name, part, pivot, z)

# Senjata perisai: elips penuh, pivot di pusat perisai (menempel lengan bawah).
mask = ellipse_mask(*SHIELD)
part = rgba.copy()
part[:, :, 3] = np.where(mask, part[:, :, 3], 0)
save_part("weapon_shield", part, (SHIELD[0], SHIELD[1]), 9)

json.dump(meta, open(f"{OUT}/rig.json", "w"), indent=1)
print("OK", len(meta["parts"]), "potongan ->", OUT)
