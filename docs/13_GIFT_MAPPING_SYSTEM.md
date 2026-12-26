# 13 — Gift Mapping System & Configuration — TROLL WARS

> Pemetaan gift ke tier/prank dan sistem config terpisah TROLL WARS.
> Nilai mengikuti `CANONICAL-CONSTANTS.md`. Bahasa dokumen: Indonesia; identifier: Inggris.
> **Jangan mengarang gift ID, nama gift, atau harga gift.** Pemetaan nyata diisi dari fixture aktual (dokumen 10).
> Gift = intervensi komedi, bukan kemenangan; gift tidak menambah skor.

---

## 1. Purpose dan Prinsip

Gift Mapping System mengubah gift penonton menjadi intervensi komedi yang adil dan terkendali:

- Gift dipetakan ke tier 1 Small Prank, 2 Transformation, 3 Major Sabotage, 4 Ultimate Chaos.
- Tier menentukan kelompok prank dari 12 prank kanonis dan cooldown tier 5/10/20/45 detik.
- Target prank ditentukan aturan targeting rivalry/tim, bukan dibeli bebas oleh pengirim untuk menindas siapa pun tanpa batas.
- Unknown gift tidak crash dan tidak menghasilkan efek karangan.

Prinsip config:

1. **Config terpisah dari kode.** Menyeimbangkan gift/prank/cooldown tidak membutuhkan mengubah kode.
2. **Default kanonis aman.** Sistem dapat berjalan dengan default dokumen ini sebelum pemetaan gift nyata diisi.
3. **Invalid config tidak crash.** Fallback aman, log jelas, config valid terakhir dipertahankan.
4. **Tidak ada harga dalam logika.** Tier ditentukan pemetaan eksplisit, bukan tebakan nilai uang. Bila payload terbukti memuat nilai, pemakaiannya adalah keputusan terpisah yang dicatat; dokumen ini tidak mengarang mata uang/harga.

12 prank kanonis: GIANT_HEAD, TINY_BODY, CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET, WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL.

---

## 2. File Config Terpisah

```text
config/
  gifts.json
  pranks.json
  game_rules.json
  cooldowns.json
  teams.json
  performance.json
```

| File | Isi | Pemilik utama |
|---|---|---|
| `gifts.json` | Pemetaan gift_key terbukti → tier, label tampil, prank pilihan | Bridge GiftProcessor |
| `pranks.json` | Definisi 12 prank: tier kelompok, durasi, target mode, aturan tumpuk | Bridge (pemilihan) + Godot (durasi visual diselaraskan) |
| `game_rules.json` | Fase, skor, pemain maks, like meter, aturan targeting | Bridge (penyaringan) + Godot (permainan) |
| `cooldowns.json` | Semua cooldown kanonis | Bridge CooldownManager |
| `teams.json` | Tim RED/BLUE, kapasitas, aturan penempatan | Bridge + Godot |
| `performance.json` | Queue, TTL, rate limit, batas efek/karakter | Bridge + Godot |

Aturan kepemilikan: satu nilai hanya didefinisikan di satu file. File lain merujuk, tidak menyalin angka yang dapat berbeda. Nilai yang dibutuhkan Godot (durasi fase, batas efek) diselaraskan dari config yang sama saat build/startup; Godot tidak memelihara salinan angka berbeda secara diam-diam.

---

## 3. Schema dan Default per File

Contoh JSON berikut adalah **default yang dispesifikasikan** dengan nilai kanonis. Contoh gift_key bersifat penanda tempat yang jelas bukan gift nyata.

### 3.1 `config/gifts.json`

```json
{
  "version": 1,
  "unknown_gift_behavior": "ignore_and_log",
  "gifts": [
    {
      "gift_key": "EXAMPLE_GIFT_KEY_REPLACE_FROM_FIXTURE",
      "label": "Contoh — ganti dari fixture aktual",
      "tier": 1,
      "prank_id": null,
      "enabled": false
    }
  ]
}
```

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `version` | number | Ya | Versi schema config; lihat §6 |
| `unknown_gift_behavior` | string | Ya | `ignore_and_log` (default) atau `safe_cosmetic` bila dispesifikasikan; tidak ada perilaku crash |
| `gifts[]` | array | Ya | Boleh kosong sebelum fixture; sistem tetap jalan |
| `gifts[].gift_key` | string | Ya | Kunci persis dari field terbukti fixture; unik; contoh di atas wajib diganti dan `enabled:false` sampai nyata |
| `gifts[].label` | string | Ya | Label tampil untuk notifikasi; bukan klaim nama resmi bila belum terbukti |
| `gifts[].tier` | number 1–4 | Ya | 1 Small Prank, 2 Transformation, 3 Major Sabotage, 4 Ultimate Chaos |
| `gifts[].prank_id` | string/null | Opsional | Bila diisi harus 12 prank kanonis; null berarti pilih dari kelompok tier di pranks.json |
| `gifts[].enabled` | boolean | Ya | Gift nonaktif diperlakukan seperti unknown: log, tanpa efek |

Validation: gift_key duplikat invalid; tier di luar 1–4 invalid; prank_id tak dikenal invalid; entri contoh yang masih `enabled:false` tidak pernah memicu efek.

### 3.2 `config/pranks.json`

```json
{
  "version": 1,
  "pranks": [
    { "prank_id": "GIANT_HEAD", "tier": 2, "target_mode": "rival", "duration_ms": 6000, "stacking": "replace" },
    { "prank_id": "TINY_BODY", "tier": 2, "target_mode": "rival", "duration_ms": 6000, "stacking": "replace" },
    { "prank_id": "CLOWN_TRANSFORM", "tier": 2, "target_mode": "rival", "duration_ms": 8000, "stacking": "replace" },
    { "prank_id": "SLIPPERY_FLOOR", "tier": 3, "target_mode": "team_area", "duration_ms": 6000, "stacking": "refresh" },
    { "prank_id": "TOMATO_RAIN", "tier": 1, "target_mode": "rival", "duration_ms": 4000, "stacking": "allow" },
    { "prank_id": "FOAM_EXPLOSION", "tier": 3, "target_mode": "area", "duration_ms": 5000, "stacking": "allow" },
    { "prank_id": "STICKY_NET", "tier": 1, "target_mode": "rival", "duration_ms": 5000, "stacking": "refresh" },
    { "prank_id": "WIND_BLAST", "tier": 3, "target_mode": "team_area", "duration_ms": 4000, "stacking": "allow" },
    { "prank_id": "GRAVITY_FLIP", "tier": 4, "target_mode": "global", "duration_ms": 5000, "stacking": "refresh" },
    { "prank_id": "FUNNY_FACE", "tier": 1, "target_mode": "rival", "duration_ms": 5000, "stacking": "replace" },
    { "prank_id": "SILLY_DANCE", "tier": 1, "target_mode": "rival", "duration_ms": 6000, "stacking": "replace" },
    { "prank_id": "REVERSE_CONTROL", "tier": 3, "target_mode": "rival", "duration_ms": 6000, "stacking": "refresh" }
  ]
}
```

Catatan kejujuran config: pengelompokan tier, durasi, target_mode, dan stacking di atas adalah **usulan default awal untuk diseimbangkan**, bukan nilai kanonis dan bukan hasil uji. Nilai kanonisnya adalah daftar 12 prank dan tier 1–4. Setiap prank wajib muncul tepat satu kali; tier 4 Ultimate Chaos harus memiliki minimal satu prank yang dapat dipilih gift tier 4, atau gift tier 4 memakai prank_id eksplisit.

| Field | Aturan |
|---|---|
| `prank_id` | Salah satu 12 kanonis, unik, semua 12 wajib ada |
| `tier` | 1–4 |
| `target_mode` | `rival` / `team_area` / `area` / `global` |
| `duration_ms` | Angka positif wajar; batas atas ditetapkan validasi agar efek tidak menggantung |
| `stacking` | `allow` / `refresh` / `replace` bila prank sama mengenai target sama |

### 3.3 `config/game_rules.json`

```json
{
  "version": 1,
  "phases_seconds": {
    "CHALLENGE": 15,
    "JOIN": 15,
    "TROLL_BATTLE": 45,
    "REVENGE": 30,
    "FINAL_CHAOS": 15,
    "RESULT": 10
  },
  "score_weights_percent": {
    "challenge": 30,
    "voting": 30,
    "counter": 25,
    "activity": 15
  },
  "gift_adds_score": false,
  "max_active_players": 24,
  "like_meter": {
    "target": 500,
    "reset_after_trigger": true,
    "cooldown_seconds": 60
  },
  "targeting": {
    "gift_default_target": "rival_of_supported_player",
    "fallback_when_no_rival": "random_opposing_team",
    "allow_self_target": false
  }
}
```

Validation:

- Durasi fase adalah nilai kanonis total 130 detik; mengubahnya adalah keputusan gameplay yang memperbarui CANONICAL-CONSTANTS dan dokumen terkait bersamaan.
- Bobot skor berjumlah 100; `gift_adds_score` harus `false`; config yang mencoba `true` ditolak sebagai melanggar aturan kanonis, bukan diam-diam diterima.
- `max_active_players` 24; `like_meter.target` default 500 (config), reset sesudah trigger, cooldown 60 detik.
- Aturan targeting adalah keputusan gameplay; nilai contoh di atas adalah usulan eksplisit agar tidak ada penargetan diam-diam. `fallback_when_no_rival` alternatif yang sah: `hold` (tahan efek) atau `community_chaos`; pilihan final dicatat sebelum siaran.

### 3.4 `config/cooldowns.json`

```json
{
  "version": 1,
  "join_seconds_per_player": 5,
  "prank_seconds_per_sender": 8,
  "counter_window_seconds": 5,
  "revenge_per_phase_per_player": 1,
  "gift_tier_cooldown_seconds": {
    "1": 5,
    "2": 10,
    "3": 20,
    "4": 45
  },
  "community_chaos_cooldown_seconds": 60
}
```

Semua nilai di atas kanonis: join 5 dtk/pemain, prank 8 dtk/pengirim, counter window 5 dtk, revenge 1x/fase/pemain, gift tier 5/10/20/45 dtk, chaos 60 dtk.

Aturan penerapan gift tier cooldown yang harus eksplisit di implementasi: cooldown tier berlaku per pengirim, per target, atau global? Rekomendasi dokumen ini: **per pengirim per tier**, ditambah batas efek Godot 12 sebagai pelindung global, agar satu penonton kaya tidak mengunci semua orang dan banyak pengirim tidak menenggelamkan arena. Bila Sean memilih global/per target, ubah dokumen ini dan test bersamaan. Sampai dipilih, jangan mengklaim salah satunya sebagai kanonis; yang kanonis adalah angka 5/10/20/45.

### 3.5 `config/teams.json`

```json
{
  "version": 1,
  "teams": [
    { "team_id": "RED", "display_name": "RED", "max_players": 12 },
    { "team_id": "BLUE", "display_name": "BLUE", "max_players": 12 }
  ],
  "full_team_behavior": "queue"
}
```

Validation: tepat RED dan BLUE; maks 12 per tim (total 24); `full_team_behavior` `queue` (antre) atau `other_team` (arahkan tim lain) adalah keputusan eksplisit, default antre agar pilihan penonton dihormati.

### 3.6 `config/performance.json`

```json
{
  "version": 1,
  "queue": {
    "max_events": 500,
    "ttl_seconds": 30,
    "priority_order": ["SYSTEM", "MATCH_STATE", "GIFT", "PLAYER_COMMAND", "COMMUNITY", "COSMETIC"]
  },
  "limits": {
    "max_characters": 24,
    "max_active_effects": 12,
    "target_fps": 60,
    "event_to_screen_target_ms": 500
  },
  "rate_limits": {
    "note": "Angka laju final ditetapkan dari uji beban; struktur diisi saat implementasi",
    "global_events_per_second": null,
    "per_user_events_per_second": null
  }
}
```

Validation: queue 500/TTL 30/prioritas adalah kanonis; batas karakter 24/efek 12 kanonis; target FPS dan event-to-screen adalah target awal wajib profiling. Rate limit `null` berarti belum ditetapkan: implementasi harus memakai batas perlindungan bawaan yang dicatat di kode sampai angka config ditetapkan dari uji beban; `null` tidak boleh berarti tanpa batas.

---

## 4. Processing Flow Gift

1. Normalized gift event tiba dengan `gift_key` dari field terbukti (dokumen 12).
2. GiftProcessor mencari `gift_key` di `gifts.json` yang `enabled:true`.
3. Tidak ditemukan/nonaktif → unknown gift: log + statistik, perilaku `ignore_and_log` (default) atau notifikasi cosmetic aman bila config memilih `safe_cosmetic`. Tidak crash, tidak ada prank karangan.
4. Ditemukan → tier 1–4; prank dipilih dari `prank_id` eksplisit atau kelompok tier `pranks.json` (pemilihan acak berbobot adalah keputusan implementasi yang dicatat; hindari prank sama berulang membosankan bila memungkinkan).
5. Target ditentukan `target_mode` + aturan targeting `game_rules.json` + konteks rivalry/tim.
6. Fase pertandingan diperiksa: gift effect hanya pada fase yang mengizinkan prank; di luar itu ditolak/ditahan sesuai aturan eksplisit, tidak bocor ke RESULT.
7. Cooldown tier 5/10/20/45 dan rate limit diperiksa.
8. Event masuk queue prioritas GIFT, TTL 30 detik.
9. Bridge mengirim `GIFT_EFFECT` ke Godot (dokumen 11) tanpa field skor/harga/gift ID platform.
10. Godot menerapkan bila efek aktif < 12 dan target valid; ACK/ERROR dicatat. Skor tidak berubah.

Gift streak: perilaku sumber `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Sampai fixture langkah 10 dokumen 10 membuktikannya, tiap pesan gift diperlakukan satu kejadian dan cooldown tier menjadi pelindung dari spam streak. Bila streak terbukti berupa hitungan, aturan penggabungan (mis. satu efek per streak, tier naik pada ambang tertentu) adalah keputusan gameplay baru yang dicatat di dokumen ini sebelum diimplementasikan; jangan mengarang ambang.

---

## 5. Validation Config

Validasi berjalan saat startup dan setiap reload, per file:

1. File ada dan JSON valid berupa objek.
2. `version` dikenal/didukung.
3. Field wajib ada, tipe benar, enum valid, angka dalam rentang.
4. Aturan lintas file: prank_id di gifts ada di pranks; semua 12 prank ada; kapasitas tim menjumlah ke maks pemain; bobot skor 100; `gift_adds_score:false`.
5. Nilai kanonis tidak dilanggar diam-diam: fase, skor, cooldown, queue, batas pemain/efek. Penyimpangan yang disengaja wajib memperbarui CANONICAL-CONSTANTS lebih dulu.

Hasil validasi berupa daftar error yang dapat dibaca operator: file, field, masalah. Bukan sekadar "config invalid".

---

## 6. Reload Behavior dan Invalid Config Behavior

### Reload

- Reload dipicu operator (restart Bridge atau perintah reload yang dispesifikasikan implementasi); tidak ada file-watcher ajaib yang mengubah aturan di tengah pertandingan tanpa sepengetahuan operator, kecuali kelak diputuskan eksplisit.
- Reload bersifat atomik per keseluruhan config: semua file divalidasi dulu; bila semua valid, config baru dipakai untuk event berikutnya; pertandingan yang berjalan tidak diubah retroaktif (skor/fase yang sudah berjalan tidak dihitung ulang).
- Perubahan pemetaan gift berlaku untuk gift berikutnya; efek yang sudah tampil menyelesaikan durasinya.
- Log mencatat reload berhasil beserta versi tiap file.

### Invalid config

- Startup dengan config invalid: pakai default kanonis aman yang tertanam untuk file yang rusak, log error besar yang menyebut file/field, status health menandai config degraded. Bridge tidak crash hanya karena satu file config rusak, **kecuali** kerusakan membuat aturan keadilan tidak dapat dijamin (mis. `gift_adds_score:true` yang tidak dapat ditolak dengan aman) — dalam hal itu gagal startup dengan pesan jelas lebih baik daripada siaran tidak adil.
- Reload invalid: config valid terakhir tetap dipakai utuh; config baru ditolak seluruhnya, bukan sebagian.
- File hilang: diperlakukan sebagai invalid dengan fallback yang sama dan pesan yang menyebut path.
- Tidak ada fallback yang mengarang gift_key: fallback `gifts.json` adalah daftar kosong/unknown-ignore.

---

## 7. Versioning dan Backward Compatibility

- Setiap file config memiliki `version` bilangan bulat schema-nya sendiri.
- Versi yang didukung kode dicatat; config versi lebih baru dari yang didukung ditolak dengan pesan jelas, bukan ditebak.
- Penambahan field opsional baru tidak menaikkan versi mayor schema; penghapusan/pengubahan arti field menaikkan `version` dan disertai catatan migrasi.
- Field tak dikenal dalam config: peringatan log, diabaikan bila tidak mengubah arti; field tak dikenal yang mirip salah ketik field wajib harus terlihat dari error field wajib hilang.
- Config lama yang valid pada versi sebelumnya dimigrasikan dengan nilai default eksplisit untuk field baru, dicatat di log; tidak ada nilai diam-diam yang mengubah keadilan permainan.
- Contoh gift nonaktif dalam default tidak boleh ikut teraktifkan oleh migrasi.

---

## 8. Unknown Gift dan Edge Cases

| Keadaan | Perilaku |
|---|---|
| Gift_key tidak ada di config | Unknown: log + statistik + ignore/safe cosmetic; tidak crash |
| Gift dikenal tetapi `enabled:false` | Sama seperti unknown |
| Gift tiba sebelum rival ditentukan | Ikuti `fallback_when_no_rival` eksplisit; tidak menebak target |
| Target keluar arena sebelum efek | Godot menolak TARGET_NOT_FOUND; gift tidak dialihkan diam-diam |
| Efek aktif sudah 12 | Godot menolak EFFECT_LIMIT; ACK dicatat; tidak ada antrean efek tanpa batas di Godot |
| Gift tier 4 beruntun dari banyak pengirim | Cooldown per pengirim + batas efek + queue prioritas melindungi arena; chaos tetap komedi, bukan pengunci permainan |
| Config mengubah tier gift di tengah LIVE | Berlaku gift berikutnya sesudah reload valid; gift sebelumnya tidak dinilai ulang |
| Dua gift sama persis bersamaan | Dua kejadian sah; cooldown/rate limit/batas efek yang mengatur, bukan deduplikasi karangan |
| Pengirim gift adalah pemain yang sedang jadi target rival | Aturan targeting/self-target eksplisit; default tidak menarget diri sendiri |

---

## 9. Data Structure Ringkas (runtime)

Hasil GiftProcessor yang siap cooldown/queue:

```json
{
  "kind": "gift_effect",
  "tier": 2,
  "prank_id": "CLOWN_TRANSFORM",
  "source_user_id": "user_003",
  "source_username": "PengirimGift",
  "target_user_id": "user_002",
  "cooldown_seconds": 10
}
```

Tidak ada `score`, `price`, atau gift ID platform dalam struktur runtime yang diteruskan ke Godot.

---

## 10. Acceptance Criteria

1. Enam file config ada terpisah dengan schema dan default §3; nilai kanonis persis: fase 15/15/45/30/15/10, skor 30/30/25/15, gift tanpa skor, pemain 24, tim 12+12, like meter 500/60, cooldown 5/8/5/1x dan tier 5/10/20/45, queue 500/TTL 30/prioritas, efek 12.
2. Gift contoh nonaktif tidak memicu efek; daftar gift kosong tetap membuat sistem berjalan.
3. Unknown gift tidak crash dalam unit test dan uji manual.
4. Config invalid saat startup memakai fallback aman + log jelas; reload invalid mempertahankan config valid terakhir.
5. `gift_adds_score:true` ditolak.
6. Pemetaan gift nyata hanya berisi gift_key dari fixture tersanitasi; tidak ada gift ID/nama/harga karangan.
7. Reload valid berlaku untuk event berikutnya tanpa mengubah pertandingan berjalan secara retroaktif.
8. Versi config tak didukung ditolak dengan pesan jelas.

