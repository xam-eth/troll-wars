# 18 — Configuration and Environment

> Dokumen ini adalah spesifikasi desain. Nilai default di bawah adalah
> titik awal dari konstanta kanonis dan asumsi dokumen 14–17; belum ada
> klaim bahwa nilai-nilai ini sudah teruji di PC Sean atau LIVE nyata.
> Nilai kanonis mengikuti `CANONICAL-CONSTANTS.md`; bila ada konflik, file
> konstanta yang menang.

## 1. Purpose

Konfigurasi adalah tempat semua angka yang boleh berubah tinggal, agar
mengubah perilaku game tidak berarti mengedit kode di tengah persiapan
siaran. Dokumen ini menetapkan:

- Pemisahan environment **development**, **testing**, dan **production**
  (production = LIVE sungguhan di PC Sean).
- Daftar lengkap environment variable dan file konfigurasi: nama,
  default, wajib atau tidak, contoh.
- Pengaturan game, gift mapping, cooldown, batas queue, dan performa —
  dengan nilai kanonis sebagai default yang tidak boleh menyimpang
  diam-diam.
- Aturan secret: tidak ada secret di source code, tidak ada secret di
  file yang ikut ter-commit.
- Validasi konfigurasi saat startup dan perilaku bila konfigurasi salah
  (menyambung dokumen 17 kasus config corrupt).

Prinsip pengikat:

1. **Default harus bisa jalan.** Host yang tidak mengubah apa pun
   mendapat game yang benar menurut konstanta kanonis.
2. **Yang kanonis tidak diubah lewat config diam-diam.** Mengubah bobot
   skor atau batas pemain lewat config adalah keputusan produk yang
   tercatat versinya, bukan penyesuaian iseng.
3. **Config salah harus berisik saat startup, bukan diam-diam salah saat
   LIVE.** Gagal cepat dengan pesan yang menunjuk field-nya.
4. **Secret tidak pernah jadi config biasa.** Ia tidak ditulis di file
   contoh, tidak dicetak di log, tidak ikut snapshot.

## 2. Environment

| Aspek | `development` | `testing` | `production` |
|---|---|---|---|
| Tujuan | Membangun dan mencoba fitur | Uji otomatis + failure injection | LIVE sungguhan |
| Sumber event | Mode demo/simulasi; TikFinity bila tersedia | Event simulasi/fixture terekam | TikFinity Desktop di PC Sean |
| TikFinity | Opsional | Tidak dipakai | Wajib untuk match penonton asli |
| Logging | `debug`, ke konsol + file | `info`, ke file uji | `info`, ke file dengan rotasi |
| Data pemain | Simulasi berlabel demo | Fixture | Penonton asli, minimisasi dokumen 14 |
| Boleh mengubah config bebas? | Ya | Ya, per kasus uji | Hanya lewat file config yang ditinjau sebelum LIVE |
| Gift mapping | Contoh fiktif berlabel | Fixture | Hanya gift terkonfirmasi Sean/fixture |

Pemilihan environment lewat `TROLLWARS_ENV` (default `development`).
**Asumsi A-18.1:** tidak ada build terpisah per environment; satu build
yang sama membaca config berbeda. Alasan: yang diuji harus sama dengan
yang disiarkan, selain config-nya. Bila kelak ada perbedaan build
(mis. ekspor Godot), dokumen ini wajib diperbarui.

Catatan kejujuran soal TikFinity: alamat `ws://127.0.0.1:21213/` adalah
community-verified dan resmi
`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; payload `{event, data}`
dengan field `data` juga
`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Konfigurasi tidak boleh
menyembunyikan status ini: layar operator production menampilkan status
koneksi dan, sampai fixture pertama direkam, penanda bahwa bentuk payload
belum terverifikasi di mesin ini.

## 3. Lapisan konfigurasi dan urutan menang

Dari yang paling lemah ke paling kuat:

1. **Default di kode** — persis nilai kanonis/asumsi dokumen ini.
2. **File config** `troll-wars.config.json` (pengaturan game, gift
   mapping, cooldown, queue, performa). **Asumsi A-18.2:** satu file JSON
   yang dibaca bridge dan diteruskan ringkasannya ke Godot saat jabat
   tangan, agar hanya ada satu sumber kebenaran; Godot tidak membaca
   file config sendiri yang bisa berbeda isinya.
3. **Environment variable** — untuk hal yang berbeda per mesin/deployment
   (port, host, level log, path), menimpa file config.
4. **Perintah operator saat berjalan** — hanya untuk hal operasional
   sesaat (mode demo, batalkan match); tidak mengubah config tersimpan
   dan tidak mengubah aturan permainan di tengah match.

Perubahan file config/env **berlaku saat restart komponen terkait**,
bukan diam-diam di tengah match. Pengecualian: level log boleh berubah
saat berjalan atas perintah operator untuk debug. Config yang berubah
menjadi rusak di tengah jalan tidak diterapkan; nilai sah terakhir tetap
dipakai (dokumen 17 §4.12).

## 4. Environment variables

Semua nama berawalan `TROLLWARS_`. "Wajib" berarti aplikasi menolak start
tanpa nilai itu; sisanya punya default aman.

| Nama | Default | Wajib? | Contoh | Keterangan |
|---|---|---|---|---|
| `TROLLWARS_ENV` | `development` | Tidak | `production` | `development` / `testing` / `production`; nilai lain ditolak saat startup |
| `TROLLWARS_TIKFINITY_URL` | `ws://127.0.0.1:21213/` | Tidak | `ws://127.0.0.1:21213/` | Alamat Event API TikFinity; community-verified, resmi `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| `TROLLWARS_BRIDGE_HOST` | `127.0.0.1` | Tidak | `127.0.0.1` | Host bind bridge untuk Godot; default loopback saja, jangan dibuka ke jaringan tanpa alasan dan peninjauan keamanan |
| `TROLLWARS_BRIDGE_PORT` | `8765` | Tidak | `8765` | Port bridge→Godot `ws://127.0.0.1:8765` (kanonis) |
| `TROLLWARS_PROTOCOL_VERSION` | `1.0` | Tidak | `1.0` | Versi protokol bridge↔Godot; ketidakcocokan ditolak saat jabat tangan (dokumen 17) |
| `TROLLWARS_CONFIG_PATH` | `./troll-wars.config.json` | Tidak | `C:/troll-wars/troll-wars.config.json` | Path file config; tidak ada file = semua default + peringatan |
| `TROLLWARS_LOG_LEVEL` | `info` (`debug` di development) | Tidak | `debug` | `error` / `warn` / `info` / `debug` |
| `TROLLWARS_LOG_DIR` | `./logs` | Tidak | `C:/troll-wars/logs` | Direktori log lokal; tidak diunggah ke mana pun |
| `TROLLWARS_LOG_MAX_FILE_MB` | `10` | Tidak | `10` | Rotasi log (dokumen 17 Asumsi A-17.11) |
| `TROLLWARS_LOG_MAX_FILES` | `5` | Tidak | `5` | Jumlah file log yang dipertahankan |
| `TROLLWARS_DEMO_MODE` | `false` | Tidak | `true` | Memaksa mode demo/simulasi berlabel (dokumen 17 §6); di production harus `false` kecuali operator sengaja |
| `TROLLWARS_SUPERVISOR_RESTARTS` | `3` | Tidak | `3` | Maks restart otomatis bridge oleh supervisor sebelum berhenti dan memanggil manusia (dokumen 17 Asumsi A-17.5) |

Tidak ada environment variable yang wajib di versi awal: game harus bisa
start ke mode idle/demo tanpa setup apa pun. Bila kelak ada integrasi
yang butuh kredensial, variabelnya ditambahkan ke tabel ini sebagai
wajib **dan** masuk aturan secret §8 — tidak diselundupkan.

## 5. Pengaturan game (file config)

Struktur usulan (**Asumsi A-18.3**, bentuk file adalah keputusan
implementasi; nilai defaultnya yang mengikat):

```json
{
  "config_version": "1.0",
  "game": {
    "max_active_players": 24,
    "max_players_per_team": 12,
    "teams": ["RED", "BLUE"],
    "phase_seconds": {
      "CHALLENGE": 15,
      "JOIN": 15,
      "TROLL_BATTLE": 45,
      "REVENGE": 30,
      "FINAL_CHAOS": 15,
      "RESULT": 10
    },
    "registration_phases": ["CHALLENGE", "JOIN"],
    "disconnect_grace_seconds": 20,
    "display_name_max_chars": 24
  }
}
```

| Pengaturan | Default | Sumber | Catatan perubahan |
|---|---|---|---|
| `max_active_players` | 24 | Kanonis | Mengubahnya mengubah janji arena dan target performa; keputusan Sean |
| `max_players_per_team` | 12 | Kanonis | Harus `max_active_players / 2` untuk 2 tim; divalidasi |
| `phase_seconds.*` | 15/15/45/30/15/10 (total 130) | Kanonis | Total ditampilkan saat startup agar perubahan tidak lolos tanpa terlihat |
| `registration_phases` | `CHALLENGE`, `JOIN` | Asumsi A-14.7 | Jendela pendaftaran; menunggu keputusan Sean |
| `disconnect_grace_seconds` | 20 | Asumsi A-14.16 | Hipotesis awal, diuji di playtest |
| `display_name_max_chars` | 24 | Asumsi A-14.20 | Hanya tampilan, bukan pencocokan |

Perintah chat tidak dikonfigurasi bebas: daftar kanonis `JOIN`, `RED`,
`BLUE`, `TROLL`, `COUNTER`, `REVENGE`, `VOTE <username>`
(case-insensitive, prefix `!` diterima) adalah bagian dari janji ke
penonton. Menambah perintah (mis. `LEAVE`, dokumen 14 Asumsi A-14.13)
adalah perubahan produk yang memperbarui dokumen, bukan edit config.

## 6. Skor, cooldown, queue, like meter

```json
{
  "scoring": {
    "weights": { "challenge": 0.30, "voting": 0.30, "counter": 0.25, "activity": 0.15 },
    "weights_version": "hypothesis-1",
    "voting_min_denominator": 3,
    "counter_no_opportunity_score": 50,
    "activity_points_max": 11
  },
  "cooldowns_seconds": {
    "join_per_player": 5,
    "prank_per_sender": 8,
    "counter_window": 5,
    "revenge_per_phase_per_player": 1,
    "gift_tier": { "1": 5, "2": 10, "3": 20, "4": 45 }
  },
  "queue": {
    "max_waiting": 500,
    "ttl_seconds": 30,
    "category_caps": { "GIFT": 100, "COMMUNITY": 50, "COSMETIC": 50 },
    "dispatch_tick_ms": 50,
    "dispatch_max_per_tick": 20,
    "dispatch_min_player_command_per_tick": 5,
    "rate_limit_per_player_events": 5,
    "rate_limit_per_player_window_seconds": 5,
    "rate_limit_global_per_second": 200,
    "dedup_id_memory": 20000,
    "dedup_fingerprint_window_seconds": 2
  },
  "like_meter": {
    "likes_per_chaos": 500,
    "cooldown_seconds": 60,
    "count_during_cooldown": false
  }
}
```

| Pengaturan | Default | Sumber |
|---|---|---|
| `scoring.weights` | 0,30 / 0,30 / 0,25 / 0,15 | Kanonis; hipotesis awal dokumen 15 |
| `scoring.weights_version` | `hypothesis-1` | Dokumen 15 §5.1; wajib naik bila bobot berubah |
| `scoring.voting_min_denominator` | 3 | Asumsi A-15.3 |
| `scoring.counter_no_opportunity_score` | 50 | Asumsi A-15.4, menunggu keputusan Sean |
| `cooldowns_seconds.join_per_player` | 5 | Kanonis |
| `cooldowns_seconds.prank_per_sender` | 8 | Kanonis |
| `cooldowns_seconds.counter_window` | 5 | Kanonis |
| `cooldowns_seconds.revenge_per_phase_per_player` | 1 | Kanonis (1x/fase/pemain) |
| `cooldowns_seconds.gift_tier` | 5/10/20/45 | Kanonis |
| `queue.max_waiting` | 500 | Kanonis |
| `queue.ttl_seconds` | 30 | Kanonis |
| `queue.category_caps`, dispatch, rate limit, dedup | Seperti contoh | Asumsi dokumen 16 (A-16.3, A-16.8, A-16.11, §6) |
| `like_meter.likes_per_chaos` | 500 | Kanonis (config) |
| `like_meter.cooldown_seconds` | 60 | Kanonis |
| `like_meter.count_during_cooldown` | `false` | Asumsi A-16.7 |

Aturan keras yang **tidak** bisa dikonfigurasi menjadi sebaliknya tanpa
mengubah dokumen dan keputusan Sean: gift tidak menambah skor
kemenangan, gift tidak melompati antrean slot, 1 vote per pemain per
match, anti self-vote. Config tidak menyediakan saklar untuk itu;
ketiadaan saklar adalah disengaja.

## 7. Gift mapping

```json
{
  "gift_mapping": [
    { "gift_key": "<diisi dari fixture/konfirmasi Sean>", "tier": 1, "label": "Small Prank" },
    { "gift_key": "<diisi dari fixture/konfirmasi Sean>", "tier": 2, "label": "Transformation" },
    { "gift_key": "<diisi dari fixture/konfirmasi Sean>", "tier": 3, "label": "Major Sabotage" },
    { "gift_key": "<diisi dari fixture/konfirmasi Sean>", "tier": 4, "label": "Ultimate Chaos" }
  ]
}
```

- Tier kanonis: 1 Small Prank, 2 Transformation, 3 Major Sabotage,
  4 Ultimate Chaos. Cooldown per tier 5/10/20/45 detik (§6).
- `gift_key` adalah identifier gift sebagaimana benar-benar diterima
  dari TikFinity. Bentuk dan nilainya
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture direkam;
  dokumen ini **tidak mengarang gift ID, nama gift, atau harga**.
  Contoh di atas sengaja memakai placeholder yang akan gagal validasi
  production sampai diisi dari data nyata.
- Gift yang tidak ada di mapping = gift unknown (dokumen 17 §4.8):
  diakui visual umum, tanpa intervensi tier, dicatat untuk dilengkapi.
- Mapping yang menunjuk tier di luar 1–4, `gift_key` duplikat, atau
  label kosong ditolak validasi startup.
- Di development/testing, mapping contoh fiktif boleh dipakai asal
  berlabel demo/fixture dan tidak pernah ikut ke production.

## 8. Secret dan keamanan konfigurasi

- **Tidak ada secret di source code.** Tidak ada password, token, API
  key, atau kredensial TikTok/TikFinity yang ditulis di kode, file
  config contoh, atau dokumen.
- Versi awal memang tidak membutuhkan secret apa pun: TikFinity dan
  bridge berjalan lokal di `127.0.0.1`, game tidak login ke TikTok.
  Keadaan tanpa secret ini dipertahankan selama mungkin; integrasi yang
  menuntut kredensial harus dinilai ulang sebelum ditambahkan.
- Bila kelak ada secret: ia masuk lewat environment variable di mesin
  host atau penyimpanan kredensial sistem operasi, tidak pernah lewat
  file yang ter-commit; `.env` asli masuk `.gitignore`; nilai secret
  tidak dicetak di log, layar operator, atau pesan error; rotasi dan
  pencabutan adalah tanggung jawab host dengan petunjuk tertulis.
- Bridge bind default `127.0.0.1` saja. Mengubah `TROLLWARS_BRIDGE_HOST`
  ke alamat jaringan membuka permukaan serangan ke LAN; validasi startup
  memperingatkan keras bila host bukan loopback, dan keputusan itu milik
  Sean dengan kesadaran penuh.
- File config dan log berisi data penonton terbatas (dokumen 14 §11);
  keduanya lokal di PC host dan tidak diunggah otomatis.

## 9. Performa dan tampilan

```json
{
  "performance": {
    "target_fps": 60,
    "event_to_screen_budget_ms": 500,
    "max_characters_on_screen": 24,
    "max_active_effects": 12
  },
  "display": {
    "canvas_width": 1080,
    "canvas_height": 1920,
    "stretch_mode": "canvas_items",
    "aspect": "keep"
  },
  "reconnect": {
    "backoff_seconds": [1, 2, 5, 10, 20, 30],
    "jitter_ratio": 0.2,
    "stable_reset_seconds": 60
  }
}
```

| Pengaturan | Default | Sumber |
|---|---|---|
| `target_fps` | 60 | Target awal kanonis, wajib profiling |
| `event_to_screen_budget_ms` | 500 | Target awal kanonis, wajib profiling |
| `max_characters_on_screen` | 24 | Kanonis, sejalan batas pemain aktif |
| `max_active_effects` | 12 | Kanonis |
| Canvas 1080x1920, `canvas_items`, aspect `keep` | Seperti contoh | Kanonis (OBS/TikTok LIVE Studio portrait 9:16) |
| Backoff reconnect | 1/2/5/10/20/30 dtk, jitter ±20% | Asumsi A-17.10 |

Angka performa adalah **target untuk diukur**, bukan jaminan. Menaikkan
`max_active_effects` atau laju dispatch queue tanpa profiling frame time
dilarang oleh dokumen 16 §10; config menyediakan angkanya, pengukuran
yang memutuskan nilainya.

## 10. Validasi saat startup

Urutan startup: baca env → baca file config → gabungkan dengan default →
validasi → baru buka koneksi. Validasi gagal = komponen tidak start
dengan pesan yang menunjuk field, nilai yang ditolak, dan nilai yang
diharapkan (dokumen 17 §4.12).

Pemeriksaan minimum:

1. `TROLLWARS_ENV` salah satu dari tiga nilai sah.
2. Port 1–65535; URL TikFinity berbentuk `ws://`/`wss://` yang sah.
3. `max_players_per_team * 2 == max_active_players` (untuk 2 tim).
4. Semua `phase_seconds` > 0; total fase ditampilkan di log startup.
5. Bobot skor masing-masing 0–1 dan berjumlah tepat 1,00 (toleransi
   pembulatan kecil, **Asumsi A-18.4:** ±0,001); `weights_version`
   tidak kosong.
6. Cooldown dan TTL >= 0; `queue.max_waiting` > 0; batas kategori tidak
   melebihi `max_waiting`.
7. Gift mapping: tier 1–4, `gift_key` unik dan tidak placeholder di
   production.
8. Di production: `TROLLWARS_DEMO_MODE` harus `false` kecuali operator
   mengonfirmasi eksplisit; gift mapping tidak boleh berisi contoh
   fiktif; level log `debug` diperingatkan (log besar + data penonton
   lebih rinci).
9. Host bridge bukan loopback = peringatan keras (§8).
10. `config_version` dikenal; versi lebih baru dari yang dipahami kode
    ditolak, bukan ditebak.

Hasil validasi diringkas satu layar di log/operator: environment, alamat
TikFinity + status verifikasinya, port bridge, total durasi match,
bobot skor + versinya, batas queue/TTL, jumlah gift termapping. Host
harus bisa memastikan "game yang akan LIVE adalah game yang saya maksud"
dari ringkasan itu saja.

## 11. Contoh `.env.example`

File ini aman dibagikan dan di-commit: tidak ada secret, semua nilai
contoh/default.

```dotenv
# TROLL WARS — contoh environment. Salin menjadi .env lokal bila perlu.
# Tidak ada secret di file ini dan tidak boleh ada secret yang ditambahkan
# ke file yang ter-commit. Lihat docs/18_CONFIGURATION_AND_ENVIRONMENT.md.

# development | testing | production
TROLLWARS_ENV=development

# TikFinity Desktop Event API (community-verified; resmi
# UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION di PC host)
TROLLWARS_TIKFINITY_URL=ws://127.0.0.1:21213/

# Bridge -> Godot (loopback saja secara default)
TROLLWARS_BRIDGE_HOST=127.0.0.1
TROLLWARS_BRIDGE_PORT=8765
TROLLWARS_PROTOCOL_VERSION=1.0

# File konfigurasi game (skor, cooldown, queue, gift mapping, performa)
TROLLWARS_CONFIG_PATH=./troll-wars.config.json

# Logging lokal
TROLLWARS_LOG_LEVEL=info
TROLLWARS_LOG_DIR=./logs
TROLLWARS_LOG_MAX_FILE_MB=10
TROLLWARS_LOG_MAX_FILES=5

# Mode demo/simulasi berlabel; production harus false
TROLLWARS_DEMO_MODE=false

# Restart otomatis bridge oleh supervisor sebelum memanggil manusia
TROLLWARS_SUPERVISOR_RESTARTS=3
```

## 12. Perbedaan antar-environment, diringkas sebagai aturan

- **Development** boleh longgar: demo mode, log debug, mapping fiktif
  berlabel, config diubah bebas. Yang tidak boleh longgar bahkan di
  development: secret di kode dan gift menambah skor — dua hal itu
  tidak punya saklar di environment mana pun.
- **Testing** harus deterministik: fixture/simulasi saja, tidak ada
  koneksi TikTok asli, config per kasus uji dinyatakan eksplisit agar
  hasil uji bisa direproduksi. Failure injection dokumen 17 berjalan di
  sini.
- **Production** harus membosankan: config ditinjau sebelum LIVE, tidak
  diubah di tengah match, demo mode mati, gift mapping hanya yang
  terkonfirmasi, log `info` dengan rotasi, ringkasan startup dibaca host
  sebelum match pertama.

## 13. Inputs, outputs, internal state

- **Inputs:** environment variable, file config, default kode, perintah
  operator terbatas (§3 lapisan 4).
- **Outputs:** konfigurasi efektif yang tervalidasi untuk bridge dan
  ringkasannya untuk Godot, ringkasan startup operator, pesan validasi
  yang bisa ditindaklanjuti.
- **Internal state:** konfigurasi efektif + asal tiap nilai
  (default/file/env) agar pertanyaan "kenapa angkanya segini" bisa
  dijawab tanpa menebak; versi config dan versi bobot skor yang aktif.

## 14. Failure modes (ringkas; matriks penuh dokumen 17)

| Kegagalan | Perilaku |
|---|---|
| File config tidak ada | Semua default + peringatan; game start |
| File config rusak/tidak sah | Gagal cepat saat startup, pesan menunjuk field |
| Env var tidak sah | Gagal cepat; tidak ditebak maksudnya |
| Config diubah rusak di tengah jalan | Tidak diterapkan; nilai sah terakhir dipakai |
| Gift mapping placeholder di production | Validasi menolak start production |
| Port bentrok | Komponen terkait gagal start dengan petunjuk (dokumen 17 §4.16) |
| Config Godot vs bridge berbeda | Tidak bisa terjadi menurut Asumsi A-18.2; Godot menerima ringkasan dari bridge |

## 15. Acceptance criteria

Di lingkungan development/testing (bukan klaim pengujian LIVE):

1. Tanpa env dan tanpa file config, game start ke idle/demo dengan
   semua nilai kanonis: 24/12 pemain, fase 15/15/45/30/15/10, bobot
   30/30/25/15, queue 500/TTL 30, cooldown kanonis, like meter 500/60.
2. Setiap env var di §4 mengubah perilaku yang dinyatakan dan hanya itu.
3. Config dengan bobot tidak berjumlah 1,00, tim tidak seimbang, tier
   gift di luar 1–4, atau port tidak sah ditolak saat startup dengan
   pesan yang menunjuk field-nya.
4. Production menolak demo mode tak terkonfirmasi dan gift mapping
   placeholder/fiktif.
5. Ringkasan startup menampilkan environment, alamat + status verifikasi
   TikFinity, port, total match, bobot + versi, queue/TTL, dan jumlah
   gift termapping.
6. Tidak ada secret di repo, file contoh, log, atau layar operator;
   pencarian otomatis secret di CI/lokal bersih. **Asumsi A-18.5:**
   pemeriksaan ini dijalankan sebagai bagian dari rutinitas rilis.
7. Mengubah config di tengah match tidak mengubah match berjalan;
   perubahan berlaku sesudah restart komponen.
8. `.env.example` §11 bisa disalin apa adanya dan menghasilkan start
   development yang sah.

## 16. Pertanyaan terbuka untuk Sean

1. Satu file config JSON dibaca bridge lalu diteruskan ke Godot
   (Asumsi A-18.2) diterima, atau Sean ingin pengaturan game bisa diubah
   dari dalam Godot?
2. Gift mapping diisi sesudah fixture TikFinity pertama direkam — Sean
   setuju production tidak boleh LIVE dengan mapping placeholder?
3. Ada pengaturan yang Sean ingin bisa diubah cepat saat LIVE (selain
   mode demo dan batalkan match), misalnya durasi fase antar-match?
4. Log production cukup `info`, atau Sean ingin `debug` selama masa awal
   LIVE untuk menangkap masalah, dengan konsekuensi file lebih besar?
