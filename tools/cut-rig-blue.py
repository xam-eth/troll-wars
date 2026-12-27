#!/usr/bin/env python3
"""Potong sprite pose samping 3 karakter biru (Spider-Man, Doctor Strange,
Black Panther) jadi 11 potongan rig cutout, pipeline sama dengan
tools/cut-rig-ironman.py: mask poligon manual koordinat sumber 1152x2048 +
overlap sendi; area torso/paha di bawah lengan/tangan diisi warna tetangga
agar rotasi lengan tidak meninggalkan lubang/hantu; lubang alpha tertutup di
kepala (mata putih) diisi agar tidak bolong. Senjata digambar prosedural:
weapon_web (bola jaring, glow), weapon_magic (lingkaran sihir oranye, glow),
weapon_claw (cakar perak, shield = selalu menempel tangan dekat).
Output: game/assets/rig/<char>/*.png + rig.json (pivot ruang rig 300px
tinggi, ditampilkan 150px di kanvas 1080x1920).
Sumber generate dari foto referensi: lihat SOURCES.md tiap dir."""
import json, math, os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage

RIG_H = 300.0  # tinggi ruang rig; tampil 150px = skala 0.5

CHARS = {
    "spiderman": {
        "src": "game/assets/rig/spiderman-src/media-generation-using-the-reference-photos-the-0-47549abe-d04c-4d2d-8cbc-a478fda0ea00.webp",
        "weapon": "weapon_web",
        "parts": {
            # nama: (poligon, pivot sendi, z)
            "head":        ([(320,170),(810,170),(810,760),(650,770),(480,730),(380,660),(320,450)], (540,700), 6),
            "torso":       ([(380,680),(680,700),(740,850),(730,1180),(680,1240),(450,1240),(390,1050),(370,800)], (560,1180), 3),
            "arm_far_upper":([(650,920),(760,920),(760,1160),(660,1160)], (705,980), 1),
            "arm_far_fore": ([(650,1100),(770,1100),(770,1320),(660,1320)], (710,1140), 1),
            "arm_near_upper":([(360,720),(560,730),(560,1140),(430,1170),(360,1000)], (455,800), 7),
            "arm_near_fore": ([(380,1080),(575,1080),(575,1370),(400,1370),(380,1220)], (470,1130), 8),
            "leg_far_thigh": ([(500,1160),(710,1160),(700,1560),(510,1560)], (645,1240), 1),
            "leg_far_shin":  ([(480,1500),(770,1500),(770,1800),(480,1800)], (650,1560), 1),
            "leg_near_thigh":([(450,1140),(660,1140),(660,1560),(440,1560)], (540,1200), 4),
            "leg_near_shin": ([(390,1480),(710,1480),(710,1850),(390,1850)], (530,1540), 5),
        },
        "fill": {
            "torso": [(360,730),(540,750),(520,1120),(430,1200),(380,1050)],
            "leg_near_thigh": [(390,1120),(590,1120),(590,1380),(430,1380)],
        },
    },
    "strange": {
        "src": "game/assets/rig/strange-src/media-generation-using-the-reference-photos-the-0-cb3d5830-f829-4af8-b2d8-eaa33341463a.webp",
        "weapon": "weapon_magic",
        "parts": {
            # torso termasuk cape merah + kerah tinggi di belakang kepala
            "head":        ([(280,170),(850,170),(850,760),(720,770),(600,720),(430,650),(300,560),(280,350)], (600,730), 6),
            "torso":       ([(250,540),(720,760),(790,900),(780,1530),(700,1560),(430,1530),(300,1680),(140,1560),(180,1100),(320,750)], (580,1240), 3),
            "arm_far_upper":([(690,980),(800,980),(800,1200),(700,1200)], (745,1030), 1),
            "arm_far_fore": ([(730,1170),(800,1170),(800,1270),(735,1270)], (760,1190), 1),
            "arm_near_upper":([(390,800),(630,820),(620,1240),(440,1260),(390,1050)], (510,880), 7),
            "arm_near_fore": ([(440,1180),(625,1180),(625,1360),(460,1360)], (530,1210), 8),
            "leg_far_thigh": ([(550,1440),(710,1440),(700,1660),(570,1660)], (630,1500), 1),
            "leg_far_shin":  ([(570,1580),(800,1580),(800,1810),(570,1810)], (660,1640), 1),
            "leg_near_thigh":([(420,1460),(660,1460),(650,1660),(440,1660)], (540,1500), 4),
            "leg_near_shin": ([(420,1560),(730,1560),(730,1850),(420,1850)], (540,1620), 5),
        },
        "fill": {
            "torso": [(390,820),(600,840),(580,1260),(460,1340),(400,1200)],
        },
    },
    "panther": {
        "src": "game/assets/rig/panther-src/media-generation-using-the-reference-photos-the-0-40e24f72-9cec-4a48-a368-5e19df518b44.webp",
        "weapon": "weapon_claw",
        "weapon_pivot_src": (545, 1270),  # buku jari tangan dekat
        "parts": {
            "head":        ([(320,160),(810,160),(810,730),(680,740),(500,700),(380,620),(320,420)], (560,680), 6),
            "torso":       ([(400,640),(700,680),(750,850),(730,1200),(670,1260),(460,1260),(400,1050),(390,800)], (570,1180), 3),
            "arm_far_upper":([(650,930),(760,930),(760,1150),(660,1150)], (705,990), 1),
            "arm_far_fore": ([(660,1080),(770,1080),(770,1280),(670,1280)], (715,1130), 1),
            "arm_near_upper":([(380,660),(580,680),(570,1220),(440,1250),(380,1000)], (475,740), 7),
            "arm_near_fore": ([(420,1160),(600,1160),(600,1360),(440,1360)], (500,1210), 8),
            "leg_far_thigh": ([(480,1120),(720,1120),(710,1560),(490,1560)], (640,1200), 1),
            "leg_far_shin":  ([(470,1500),(770,1500),(770,1780),(470,1780)], (645,1560), 1),
            "leg_near_thigh":([(460,1140),(680,1140),(670,1560),(460,1560)], (555,1180), 4),
            "leg_near_shin": ([(420,1480),(740,1480),(740,1850),(420,1850)], (545,1540), 5),
        },
        "fill": {
            "torso": [(380,680),(560,700),(540,1200),(440,1260),(390,1050)],
            "leg_near_thigh": [(420,1160),(600,1160),(600,1380),(450,1380)],
        },
    },
}


def fill_holes(img_rgba, hole):
    """Isi area hole dengan warna tetangga (dilasi iteratif + blur).
    Dikerjakan di crop bbox hole + margin agar tidak full-image."""
    ys, xs = np.where(hole)
    y0, y1 = max(0, ys.min() - 80), min(hole.shape[0], ys.max() + 81)
    x0, x1 = max(0, xs.min() - 80), min(hole.shape[1], xs.max() + 81)
    sub = img_rgba[y0:y1, x0:x1]
    sub_hole = hole[y0:y1, x0:x1]
    H, W = sub_hole.shape
    out = sub.copy().astype(np.float32)
    known = (~sub_hole) & (out[:, :, 3] > 200)
    for _ in range(200):
        if known[sub_hole].all():
            break
        acc = np.zeros_like(out[:, :, :3]); cnt = np.zeros((H, W), np.float32)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(out[:, :, :3], (dy, dx), axis=(0, 1))
            sk = np.roll(known, (dy, dx), axis=(0, 1))
            acc += sh * sk[:, :, None]; cnt += sk
        frontier = sub_hole & ~known & (cnt > 0)
        if not frontier.any():
            break
        out[:, :, :3][frontier] = acc[frontier] / cnt[frontier][:, None]
        known |= frontier
    out[:, :, :3][sub_hole] *= 0.88
    out[:, :, 3][sub_hole] = 255
    pil = Image.fromarray(out.astype(np.uint8)).filter(ImageFilter.GaussianBlur(6))
    res_sub = np.asarray(pil).copy()
    keep = ~sub_hole
    res_sub[keep] = sub[keep]
    res = img_rgba.copy()
    res[y0:y1, x0:x1] = res_sub
    return res


def weapon_web():
    """Bola jaring putih (glow): lingkaran + garis jaring radial/konsentris."""
    S, SS = 72, 4
    im = Image.new("RGBA", (S * SS, S * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c, r = S * SS / 2, S * SS * 0.46
    d.ellipse([c - r, c - r, c + r, c + r], fill=(245, 248, 255, 205),
              outline=(170, 185, 205, 255), width=3 * SS)
    for i in range(8):  # garis radial
        a = i * math.pi / 4
        d.line([c, c, c + r * math.cos(a), c + r * math.sin(a)],
               fill=(160, 175, 200, 220), width=2 * SS)
    for f in (0.35, 0.6, 0.82):  # cincin jaring
        d.ellipse([c - r * f, c - r * f, c + r * f, c + r * f],
                  outline=(160, 175, 200, 220), width=2 * SS)
    d.ellipse([c - r * 0.45, c - r * 0.75, c + r * 0.1, c - r * 0.25],
              fill=(255, 255, 255, 160))  # highlight
    return im.resize((S, S), Image.LANCZOS), (S / 2, S / 2)


def weapon_magic():
    """Lingkaran sihir oranye (glow): cincin ganda + rune + segitiga."""
    S, SS = 112, 4
    im = Image.new("RGBA", (S * SS, S * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    c = S * SS / 2
    glow = Image.new("RGBA", im.size, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([c - 0.47 * S * SS, c - 0.47 * S * SS,
                c + 0.47 * S * SS, c + 0.47 * S * SS],
               fill=(255, 130, 20, 45))
    im.alpha_composite(glow.filter(ImageFilter.GaussianBlur(10 * SS)))
    d = ImageDraw.Draw(im)
    col, hot = (255, 140, 25, 255), (255, 205, 110, 255)
    for f, w in ((0.47, 5), (0.40, 3), (0.27, 4)):
        r = f * S * SS
        d.ellipse([c - r, c - r, c + r, c + r], outline=col, width=w * SS)
    for i in range(24):  # rune: coretan radial di antara dua cincin luar
        a = i * math.pi / 12
        r1, r2 = 0.415 * S * SS, (0.455 if i % 2 else 0.44) * S * SS
        d.line([c + r1 * math.cos(a), c + r1 * math.sin(a),
                c + r2 * math.cos(a), c + r2 * math.sin(a)],
               fill=hot, width=3 * SS)
    r = 0.27 * S * SS  # segitiga + titik pusat
    pts = [(c + r * math.cos(a), c + r * math.sin(a))
           for a in (-math.pi / 2, math.pi / 6, 5 * math.pi / 6)]
    d.polygon(pts, outline=hot, width=4 * SS)
    d.ellipse([c - 0.05 * S * SS] * 2 + [c + 0.05 * S * SS] * 2, fill=hot)
    return im.resize((S, S), Image.LANCZOS), (S / 2, S / 2)


def weapon_claw():
    """Cakar perak 3 bilah (shield): pangkal di (28,28), ujung kipas ke kanan."""
    S, SS = 96, 4
    im = Image.new("RGBA", (S * SS, S * SS), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    base = (28 * SS, 28 * SS)
    for tip, bend in (((78, 38), 5), ((82, 60), 8), ((72, 82), 10)):
        tx, ty = tip[0] * SS, tip[1] * SS
        # bilah melengkung: dua sisi dari pangkal (lebar 9px) ke ujung runcing
        upper, lower = [], []
        for i in range(21):
            t = i / 20
            x = base[0] + (tx - base[0]) * t
            y = base[1] + (ty - base[1]) * t + bend * SS * t * t
            w = 5.5 * SS * (1 - t) ** 0.7
            upper.append((x, y - w)); lower.append((x, y + w))
        d.polygon(upper + lower[::-1], fill=(225, 232, 240, 255),
                  outline=(120, 132, 148, 255), width=SS)
        d.line(upper, fill=(255, 255, 255, 255), width=SS)  # kilau tepi atas
    d.ellipse([base[0] - 5 * SS, base[1] - 5 * SS,
               base[0] + 5 * SS, base[1] + 5 * SS],
              fill=(38, 42, 50, 255))  # pangkal gelap menyatu sarung tangan
    return im.resize((S, S), Image.LANCZOS), (28.0, 28.0)


WEAPONS = {"weapon_web": weapon_web, "weapon_magic": weapon_magic,
           "weapon_claw": weapon_claw}


def cut(char, cfg):
    out_dir = f"game/assets/rig/{char}"
    im = Image.open(cfg["src"]).convert("RGB")
    W, H = im.size
    arr = np.asarray(im).astype(np.int16)
    # alpha dari jarak ke putih (anti halo: erosi lembut di tepi terang)
    dist = 255 - arr.min(axis=2)
    alpha = np.clip((dist - 18) * 6, 0, 255).astype(np.uint8)
    # lubang tertutup (mata putih) diisi opak; hanya dipakai di potongan head
    filled = ndimage.binary_fill_holes(alpha > 10)
    rgba = np.dstack([np.asarray(im), alpha])

    def poly_mask(points):
        m = Image.new("L", (W, H), 0)
        ImageDraw.Draw(m).polygon(points, fill=255)
        return np.asarray(m) > 0

    ys, xs = np.where(alpha > 10)
    bbox = (xs.min(), ys.min(), xs.max(), ys.max())
    scale = RIG_H / (bbox[3] - bbox[1])
    print(char, "bbox", bbox, "scale", round(scale, 4))

    os.makedirs(out_dir, exist_ok=True)
    meta = {"rig_height": RIG_H, "display_height": 150, "parts": {}}
    for name, (poly, pivot, z) in cfg["parts"].items():
        mask = poly_mask(poly)
        part = rgba.copy()
        if name == "head":
            part[:, :, 3] = np.where(filled, np.maximum(part[:, :, 3], 255),
                                     part[:, :, 3])
        part[:, :, 3] = np.where(mask, part[:, :, 3], 0)
        fill_poly = cfg.get("fill", {}).get(name)
        if fill_poly:
            hole = poly_mask(fill_poly) & mask & filled  # jangan menjorok keluar siluet
            part = fill_holes(part, hole)
            part[:, :, 3] = np.where(
                mask, np.maximum(part[:, :, 3], np.where(hole, 255, 0)), 0)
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

    wname = cfg["weapon"]
    wim, woff = WEAPONS[wname]()
    wim.save(f"{out_dir}/{wname}.png")
    wp = cfg.get("weapon_pivot_src")
    wpivot = ([round((wp[0] - bbox[0]) * scale, 1),
               round((wp[1] - bbox[1]) * scale, 1)] if wp
              else meta["parts"]["arm_near_fore"]["pivot_rig"])
    meta["parts"][wname] = {"file": f"{wname}.png", "z": 9,
                            "pivot_rig": wpivot,
                            "offset_in_part": list(woff),
                            "size": list(wim.size)}
    json.dump(meta, open(f"{out_dir}/rig.json", "w"), indent=1)
    print("OK", char, len(meta["parts"]), "potongan ->", out_dir)


if __name__ == "__main__":
    import sys
    for char in (sys.argv[1:] or list(CHARS)):
        cut(char, CHARS[char])
