#!/usr/bin/env python3
"""Potong sprite Thor/Hulk/Black Widow pose samping jadi 11 potongan rig
cutout per karakter. Pipeline sama dengan tools/cut-rig-ironman.py dan
cut-rig-captain.py: mask poligon manual koordinat sumber 1152x2048 +
overlap sendi; area di bawah lengan/senjata diisi warna kostum tetangga
agar rotasi tidak meninggalkan lubang/hantu. Sumber generate dari foto
referensi (lihat game/assets/rig/<char>/SOURCES.md).
Output: game/assets/rig/<char>/*.png + rig.json (ruang rig 300px tinggi,
tampil 150px di kanvas 1080x1920).

Konvensi lengan: arm_near_* = lengan SENJATA (yang diayun animasi
attack_melee/win fighter_rig.gd). Thor & Widow memegang senjata di tangan
depan (kanan gambar), jadi lengan depan = near dan lengan besar kiri =
far (z far_upper 5 di atas torso, di bawah rambut/kepala z6). Hulk
sebaliknya: lengan besar kiri = near, tinju depan = far.
Mode senjata usulan untuk battle: Thor weapon_hammer "shield" (selalu di
tangan, pivot_rig = titik genggam), Hulk weapon_fist "glow" (tinju besar
muncul saat ranged/win; tinju asli tetap di arm_near_fore), Widow
weapon_baton "shield" (selalu di tangan; aset juga jalan sebagai "glow"
karena posisi glow (10,60) dari siku dekat posisi baton asli)."""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

RIG_H = 300.0  # tinggi ruang rig; tampil 150px = skala 0.5

CHARS = {
    "thor": {
        "src": "game/assets/rig/thor-src/media-generation-using-the-reference-photos-one-0-8f7f61ea-bcc4-42fb-90b6-0f6f39c2c177.webp",
        "parts": {
            # nama: (poligon, pivot sendi, z)
            "head":          ([(260,150),(900,150),(900,720),(780,760),(650,730),(520,820),(380,830),(260,700),(240,400)], (650,710), 6),
            "torso":         ([(380,680),(700,680),(820,760),(820,1150),(790,1260),(560,1280),(470,1250),(450,1500),(300,1620),(130,1680),(60,1400),(180,1050),(300,780)], (620,1240), 3),
            "arm_far_upper": ([(420,720),(620,730),(620,1080),(440,1080),(410,900)], (520,780), 5),
            "arm_far_fore":  ([(420,1000),(610,1000),(610,1350),(430,1350)], (515,1060), 8),
            "arm_near_upper":([(700,740),(835,800),(835,1120),(710,1120)], (770,830), 7),
            "arm_near_fore": ([(720,1060),(835,1060),(830,1340),(760,1360),(720,1320)], (780,1120), 8),
            "leg_far_thigh": ([(620,1170),(800,1170),(790,1520),(630,1520)], (710,1240), 2),
            "leg_far_shin":  ([(640,1420),(800,1420),(800,1850),(700,1850),(650,1680)], (715,1490), 2),
            "leg_near_thigh":([(470,1170),(670,1170),(660,1520),(480,1520)], (575,1240), 4),
            "leg_near_shin": ([(460,1420),(730,1420),(730,1890),(460,1890)], (590,1490), 5),
            "weapon_hammer": ([(745,1280),(800,1300),(860,1430),(1020,1400),(1045,1560),(880,1615),(790,1500),(745,1470),(705,1420),(720,1340)], (780,1340), 9),
        },
        "fill": {
            # torso di bawah lengan besar kiri + strip lengan depan
            "torso": [[(440,760),(600,760),(600,1240),(450,1240)],
                      [(710,780),(800,820),(800,1240),(710,1240)]],
            # paha dekat di bawah tinju lengan besar
            "leg_near_thigh": [[(460,1200),(600,1200),(600,1340),(470,1340)]],
            # paha jauh di bawah tali palu
            "leg_far_thigh": [[(695,1320),(770,1320),(770,1500),(695,1500)]],
        },
    },
    "hulk": {
        "src": "game/assets/rig/hulk-src/media-generation-using-the-reference-photos-one-0-a703654f-9ef2-4395-a0fb-6b331e99e9dd.webp",
        "parts": {
            "head":          ([(380,60),(900,60),(900,580),(800,620),(640,600),(520,430),(400,420),(370,250)], (640,560), 6),
            "torso":         ([(330,400),(620,480),(760,580),(830,760),(820,1160),(560,1180),(400,1100),(310,800),(300,600)], (600,1120), 3),
            "arm_near_upper":([(320,530),(660,530),(660,1050),(340,1050),(300,800)], (500,620), 7),
            "arm_near_fore": ([(340,980),(680,980),(680,1580),(380,1580),(340,1300)], (510,1050), 8),
            "arm_far_upper": ([(660,640),(835,720),(835,1150),(670,1150)], (750,760), 7),
            "arm_far_fore":  ([(690,1080),(825,1080),(825,1440),(700,1440)], (760,1150), 8),
            "leg_far_thigh": ([(590,1080),(780,1080),(770,1580),(600,1580)], (690,1150), 2),
            "leg_far_shin":  ([(600,1520),(810,1520),(810,1920),(700,1920),(640,1750),(600,1650)], (700,1600), 2),
            "leg_near_thigh":([(370,1080),(680,1080),(670,1600),(390,1600)], (540,1150), 4),
            "leg_near_shin": ([(370,1520),(770,1520),(770,1980),(370,1980)], (540,1600), 5),
            "weapon_fist":   ([(420,1260),(620,1240),(665,1350),(650,1500),(560,1560),(450,1550),(400,1450),(400,1330)], (530,1410), 9),
        },
        "fill": {
            "torso": [[(360,600),(630,600),(630,1140),(380,1140)],
                      [(675,680),(820,760),(820,1140),(675,1140)]],
            # celana paha dekat di bawah tinju besar
            "leg_near_thigh": [[(400,1150),(640,1150),(640,1500),(410,1500)]],
            # celana paha jauh di bawah tinju depan
            "leg_far_thigh": [[(700,1160),(800,1160),(800,1400),(700,1400)]],
        },
    },
    "widow": {
        "src": "game/assets/rig/widow-src/media-generation-using-the-reference-photos-one-0-fadd1525-6749-4e85-b137-a7fd1e7f8718.webp",
        "parts": {
            "head":          ([(170,120),(900,120),(900,820),(780,850),(700,800),(650,900),(560,1250),(430,1280),(300,1180),(180,900),(160,500)], (680,800), 6),
            "torso":         ([(520,800),(720,820),(760,950),(745,1260),(560,1260),(520,1050)], (650,1200), 3),
            "arm_far_upper": ([(500,830),(645,840),(645,1240),(510,1240)], (580,900), 5),
            "arm_far_fore":  ([(495,1180),(635,1180),(635,1440),(560,1470),(500,1440)], (580,1240), 8),
            "arm_near_upper":([(640,840),(760,900),(750,1260),(650,1260)], (705,920), 7),
            "arm_near_fore": ([(675,1200),(755,1200),(755,1440),(680,1440)], (720,1260), 8),
            "leg_far_thigh": ([(610,1220),(760,1220),(750,1560),(620,1560)], (685,1280), 2),
            "leg_far_shin":  ([(640,1500),(715,1500),(700,1700),(705,1880),(660,1880),(630,1700)], (690,1570), 2),
            "leg_near_thigh":([(500,1220),(700,1220),(690,1560),(510,1560)], (600,1280), 4),
            "leg_near_shin": ([(490,1500),(700,1500),(700,1910),(490,1910)], (595,1570), 5),
            "weapon_baton":  ([(695,1380),(745,1380),(775,1700),(730,1710),(700,1500)], (720,1410), 9),
        },
        "fill": {
            # torso di bawah rambut + lengan besar kiri + strip lengan depan
            "torso": [[(520,800),(620,820),(620,1240),(530,1240)],
                      [(655,880),(750,950),(750,1240),(655,1240)]],
            "leg_near_thigh": [[(515,1240),(640,1240),(640,1440),(520,1440)]],
            # paha/betis jauh di bawah baton
            "leg_far_thigh": [[(690,1380),(750,1380),(750,1560),(690,1560)]],
        },
    },
}


def cut(char, cfg):
    out_dir = f"game/assets/rig/{char}"
    im = Image.open(cfg["src"]).convert("RGB")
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
        """Isi area hole dengan warna tetangga (dilasi iteratif + blur).
        Dikerjakan di crop sekitar hole agar cepat; hasil sama karena
        propagasi warna hanya masuk dari tepi hole."""
        ys_h, xs_h = np.where(hole)
        y0, y1 = max(0, ys_h.min() - 40), min(H, ys_h.max() + 41)
        x0, x1 = max(0, xs_h.min() - 40), min(W, xs_h.max() + 41)
        sub = img_rgba[y0:y1, x0:x1]
        hole = hole[y0:y1, x0:x1]
        h, w = hole.shape
        out = sub.copy().astype(np.float32)
        known = (~hole) & (out[:, :, 3] > 10)
        for _ in range(400):
            if known[hole].all():
                break
            acc = np.zeros_like(out[:, :, :3]); cnt = np.zeros((h, w), np.float32)
            for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                sh = np.roll(out[:, :, :3], (dy, dx), axis=(0, 1))
                sk = np.roll(known, (dy, dx), axis=(0, 1))
                acc += sh * sk[:, :, None]; cnt += sk
            frontier = hole & ~known & (cnt > 0)
            out[:, :, :3][frontier] = acc[frontier] / cnt[frontier][:, None]
            known |= frontier
        out[:, :, 3][hole] = 255
        pil = Image.fromarray(out.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))
        res_sub = np.asarray(pil).copy()
        keep = ~hole
        res_sub[keep] = sub[keep]
        res = img_rgba.copy()
        res[y0:y1, x0:x1] = res_sub
        return res

    ys, xs = np.where(alpha > 10)
    bbox = (xs.min(), ys.min(), xs.max(), ys.max())
    scale = RIG_H / (bbox[3] - bbox[1])
    print(char, "bbox", bbox, "scale", round(scale, 4))
    os.makedirs(out_dir, exist_ok=True)
    meta = {"rig_height": RIG_H, "display_height": 150, "parts": {}}
    for name, (poly, pivot, z) in cfg["parts"].items():
        mask = poly_mask(poly)
        part = rgba.copy()
        part[:, :, 3] = np.where(mask, part[:, :, 3], 0)
        if cfg["fill"].get(name):
            hole = np.zeros((H, W), bool)
            for fp in cfg["fill"][name]:
                hole |= poly_mask(fp)
            hole &= mask
            part = fill_holes(part, hole)
            part[:, :, 3] = np.where(mask, np.maximum(
                part[:, :, 3], np.where(hole, 255, 0)), 0)
        ys2, xs2 = np.where(part[:, :, 3] > 10)
        x0, x1, y0, y1 = xs2.min(), xs2.max(), ys2.min(), ys2.max()
        crop = Image.fromarray(part[y0:y1 + 1, x0:x1 + 1])
        nw, nh = max(1, round(crop.width * scale)), max(1, round(crop.height * scale))
        crop = crop.resize((nw, nh), Image.LANCZOS)
        crop.save(f"{out_dir}/{name}.png")
        meta["parts"][name] = {
            "file": f"{name}.png", "z": z,
            "pivot_rig": [round((pivot[0] - bbox[0]) * scale, 1),
                          round((pivot[1] - bbox[1]) * scale, 1)],
            "offset_in_part": [round((pivot[0] - x0) * scale, 1),
                               round((pivot[1] - y0) * scale, 1)],
            "size": [nw, nh],
        }
        print(" ", name, crop.size, "pivot", meta["parts"][name]["pivot_rig"])
    json.dump(meta, open(f"{out_dir}/rig.json", "w"), indent=1)
    print("OK", char, len(meta["parts"]), "potongan ->", out_dir)


if __name__ == "__main__":
    for char in (sys.argv[1:] or list(CHARS)):
        cut(char, CHARS[char])
