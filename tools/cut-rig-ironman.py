#!/usr/bin/env python3
"""Potong sprite Iron Man pose samping jadi 11 potongan rig cutout.
Sumber: generate dari foto referensi (lihat game/assets/rig/ironman/SOURCES.md).
Mask poligon manual + overlap sendi; area torso di bawah lengan diisi
warna armor terdekat agar rotasi lengan tidak meninggalkan lubang/hantu.
Output: game/assets/rig/ironman/*.png + rig.json (pivot dalam ruang rig
300px tinggi, ditampilkan 150px di kanvas 1080x1920)."""
import json, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = "game/assets/rig/ironman-src/media-generation-using-the-reference-photos-one-0-2f5ca2bb-0191-4389-af59-daf4f322e622.webp"
OUT = "game/assets/rig/ironman"
RIG_H = 300.0  # tinggi ruang rig; tampil 150px = skala 0.5

im = Image.open(SRC).convert("RGB")
W, H = im.size
arr = np.asarray(im).astype(np.int16)
# alpha dari jarak ke putih (anti halo: erosi lembut di tepi terang)
dist = 255 - arr.min(axis=2)
alpha = np.clip((dist - 18) * 6, 0, 255).astype(np.uint8)
rgba = np.dstack([np.asarray(im), alpha])

def poly_mask(points):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(points, fill=255)
    return np.asarray(m) > 0

def fill_holes(img_rgba, hole):
    """Isi area hole dengan warna tetangga (dilasi iteratif + blur)."""
    out = img_rgba.copy().astype(np.float32)
    known = (~hole) & (out[:, :, 3] > 10)
    for _ in range(60):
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

# Poligon dalam koordinat gambar sumber 1152x2048 (dari grid overlay).
PARTS = {
    # nama: (poligon, pivot sendi, z)
    "head":        ([(310,160),(830,160),(830,640),(760,720),(430,730),(350,640),(310,420)], (560,660), 6),
    "torso":       ([(360,600),(700,640),(780,820),(760,1120),(720,1300),(430,1320),(360,1100),(350,760)], (560,1240), 3),
    "arm_far_upper":([(650,960),(790,980),(800,1180),(670,1180)], (700,1010), 1),
    "arm_far_fore": ([(660,1100),(830,1100),(830,1320),(680,1320)], (740,1140), 1),
    "arm_near_upper":([(330,630),(600,640),(600,1010),(470,1040),(340,960)], (470,720), 7),
    "arm_near_fore": ([(320,920),(580,920),(580,1340),(360,1340),(320,1150)], (440,980), 8),
    "leg_far_thigh": ([(590,1180),(740,1180),(730,1500),(600,1500)], (670,1260), 1),
    "leg_far_shin":  ([(560,1400),(770,1400),(770,1810),(560,1810)], (660,1460), 1),
    "leg_near_thigh":([(420,1160),(690,1160),(680,1520),(450,1520)], (560,1240), 4),
    "leg_near_shin": ([(370,1400),(710,1400),(710,1860),(370,1860)], (550,1470), 5),
}
# area yang harus diisi ulang di torso (di bawah lengan dekat) & paha (di bawah tangan)
FILL = {
    "torso": [(330,640),(560,660),(540,1040),(430,1180),(350,1100)],
    "leg_near_thigh": [(350,1080),(570,1080),(570,1360),(400,1360)],
    "head": None,
}

ys, xs = np.where(alpha > 10)
bbox = (xs.min(), ys.min(), xs.max(), ys.max())
scale = RIG_H / (bbox[3] - bbox[1])
print("bbox", bbox, "scale", round(scale, 4))

os.makedirs(OUT, exist_ok=True)
meta = {"rig_height": RIG_H, "display_height": 150, "parts": {}}
for name, (poly, pivot, z) in PARTS.items():
    mask = poly_mask(poly)
    part = rgba.copy()
    part[:, :, 3] = np.where(mask, part[:, :, 3], 0)
    if FILL.get(name):
        hole = poly_mask(FILL[name]) & mask
        part = fill_holes(part, hole)
        part[:, :, 3] = np.where(mask, np.maximum(part[:, :, 3], np.where(hole,255,0)), 0)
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

# Senjata: glow repulsor (digambar prosedural, bukan dari foto)
S = 96
yy, xx = np.mgrid[0:S, 0:S]
r = np.sqrt((xx-S/2)**2 + (yy-S/2)**2) / (S/2)
glow = np.zeros((S, S, 4), np.uint8)
glow[:, :, 0] = 180; glow[:, :, 1] = 230; glow[:, :, 2] = 255
glow[:, :, 3] = np.clip(np.maximum(0,1-r)**1.6 * 255, 0, 255)
core = r < 0.28
glow[core] = [255, 255, 255, 255]
Image.fromarray(glow).save(f"{OUT}/weapon_repulsor.png")
meta["parts"]["weapon_repulsor"] = {"file": "weapon_repulsor.png", "z": 9,
    "pivot_rig": meta["parts"]["arm_near_fore"]["pivot_rig"],
    "offset_in_part": [S/2, S/2], "size": [S, S]}
json.dump(meta, open(f"{OUT}/rig.json", "w"), indent=1)
print("OK", len(meta["parts"]), "potongan ->", OUT)
