# 19 — PROJECT FOLDER STRUCTURE

> Acuan nilai: `CANONICAL-CONSTANTS.md`. Konflik dengan dokumen ini = dokumen ini yang salah.
> Teknologi kanonis: Godot 4.4 stable, GDScript, renderer Compatibility; Node.js 24 LTS, library `ws`, test runner `node:test`; TikFinity `ws://127.0.0.1:21213/` (COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`); bridge → Godot `ws://127.0.0.1:8765`, `protocol_version` `"1.0"`; canvas 1080x1920 portrait 9:16.

## 1. Tujuan

Dokumen ini mengunci tata letak repo `troll-wars/` agar:

1. Setiap file baru punya satu tempat yang jelas tanpa menebak.
2. Kode Godot, kode bridge Node, konfigurasi, test, fixture, aset, dan dokumentasi tidak tercampur.
3. Data pribadi penonton (username, isi chat mentah, payload mentah) tidak ikut ter-commit tanpa sengaja.
4. Agent/developer berikutnya dapat menemukan modul dari namanya saja.

## 2. Pohon folder lengkap

Struktur nyata repo saat ini, dilengkapi subfolder rencana yang diberi label `[RENCANA]` bila belum dibuat. Folder tanpa label adalah yang sudah ada di repo.

```text
troll-wars/
├── README.md                          # pintu masuk repo: ringkasan, cara jalan singkat, tautan docs
├── .gitignore                         # daftar file yang tidak boleh di-commit (lihat §8)
├── .gitattributes                     # [RENCANA] normalisasi line ending (LF) + binary untuk aset
├── .editorconfig                      # [RENCANA] indentasi, charset, line ending seragam
├── docs/
│   ├── CANONICAL-CONSTANTS.md         # sumber kebenaran lintas dokumen (nilai kanonis)
│   ├── PROGRESS.md                    # status pengerjaan dokumentasi/implementasi
│   ├── 00_*.md ... 31_*.md            # dokumentasi bernomor; nomor = urutan baca, tidak dipakai ulang
│   └── ...                            # dokumen pendukung non-nomor bila perlu (mis. ADR)
├── game/                              # proyek Godot 4.4 (GDScript, Compatibility)
│   ├── project.godot                  # [RENCANA] konfigurasi proyek Godot; stretch canvas_items, aspect keep, 1080x1920
│   ├── scenes/                        # [RENCANA] file .tscn
│   │   ├── main.tscn                  # scene akar yang dijalankan pertama
│   │   ├── arena/                     # arena, latar, portal/tim RED vs BLUE
│   │   ├── characters/                # scene karakter pemain (maks 24 tampil)
│   │   ├── effects/                   # scene 12 prank effect (maks 12 aktif bersamaan)
│   │   └── ui/                        # HUD, papan skor, banner fase, antrean, hasil
│   ├── scripts/                       # [RENCANA] file .gd
│   │   ├── core/                      # state machine, match controller, scoring
│   │   ├── network/                   # WebSocketPeer client ke ws://127.0.0.1:8765
│   │   ├── players/                   # registry pemain, avatar, label username
│   │   ├── pranks/                    # logika 12 prank + cooldown tampilan
│   │   └── ui/                        # binding HUD/scoreboard ke state
│   ├── assets/                        # [RENCANA] aset yang diimpor Godot (lihat catatan §3.5)
│   │   ├── sprites/
│   │   ├── audio/
│   │   └── fonts/
│   └── export_presets.cfg             # [RENCANA] preset ekspor Windows untuk PC Sean
├── bridge/                            # proses Node.js 24 LTS (ws + node:test)
│   ├── package.json                   # [RENCANA] dependency hanya `ws` pada MVP; script start/test
│   ├── package-lock.json              # [RENCANA] lockfile; di-commit
│   ├── src/                           # [RENCANA] kode sumber bridge
│   │   ├── index.js                   # entry point: rakit connector + normalizer + server Godot
│   │   ├── tikfinity_connector.js     # client ke ws://127.0.0.1:21213/ + reconnect
│   │   ├── godot_server.js            # WebSocket server 127.0.0.1:8765 untuk Godot
│   │   ├── event_normalizer.js        # payload mentah -> event ternormalisasi protocol_version 1.0
│   │   ├── command_parser.js          # JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE <username>
│   │   ├── gift_mapper.js             # gift -> tier 1-4 (tanpa mengarang gift ID/harga)
│   │   ├── event_queue.js             # queue maks 500, TTL 30 detik, prioritas kanonis
│   │   ├── cooldown_registry.js       # cooldown kanonis per pemain/pengirim/tier
│   │   ├── player_registry.js         # pemain aktif maks 24 (12/tim) + antrean penonton
│   │   ├── match_state_machine.js     # BOOT..ERROR; fase 15/15/45/30/15/10 = 130 detik
│   │   ├── scoring.js                 # Challenge 30% Voting 30% Counter 25% Activity 15%
│   │   ├── logger.js                  # log operasional JSON lines (lihat 21)
│   │   └── config_loader.js           # baca + validasi config/; gagal keras bila tidak valid
│   ├── fixtures/                      # contoh payload untuk test (lihat §3.3)
│   │   ├── raw/                       # payload mentah apa adanya (SANITASI WAJIB sebelum commit)
│   │   ├── normalized/                # hasil normalisasi yang diharapkan (expected output)
│   │   ├── chat/                      # fixture event chat
│   │   ├── gift/                      # fixture event gift
│   │   ├── like/                      # fixture event like
│   │   └── connection/                # fixture connect/disconnect/reconnect/error
│   └── logs/                          # [RENCANA, TIDAK DI-COMMIT] log runtime lokal
├── config/                            # konfigurasi yang dibaca bridge dan/atau Godot
│   ├── game_config.json               # [RENCANA] fase, skor, cooldown, queue, like meter
│   ├── gift_mapping.json              # [RENCANA] pemetaan gift -> tier; isi hanya dari data terverifikasi
│   ├── prank_config.json              # [RENCANA] 12 prank: durasi, tier minimum, cooldown tampilan
│   └── example.env                    # [RENCANA] contoh variabel lingkungan TANPA nilai rahasia
├── tests/                             # test lintas modul (node:test)
│   ├── unit/                          # [RENCANA] parser, normalizer, mapper, cooldown, queue, scoring
│   ├── integration/                   # [RENCANA] connector mock, WebSocket, pipeline join/gift-to-prank
│   └── load/                          # [RENCANA] burst, overflow, reconnect (lihat 24)
└── assets/                            # aset sumber di luar proyek Godot
    ├── source/                        # [RENCANA] file sumber (mis. .aseprite, .psd, .wav mentah)
    ├── exports/                       # [RENCANA] hasil ekspor siap impor ke game/assets/
    └── licenses/                      # [RENCANA] lisensi/atribusi aset pihak ketiga
```

Catatan: `README.md` di akar repo adalah file kunci rencana; bila belum ada, buat sebelum rilis pertama dan jangan menaruh dokumentasi teknis panjang di sana — cukup ringkasan + tautan ke `docs/`.

## 3. Fungsi tiap folder dan file kunci

### 3.1 `docs/`

- Satu-satunya tempat dokumentasi. Dokumen bernomor `00`–`31` tidak diganti nomornya; dokumen baru yang menyisip memakai nomor bebas berikutnya atau akhiran huruf hanya bila Sean menyetujui, agar tautan lama tidak rusak.
- `CANONICAL-CONSTANTS.md` menang atas semua dokumen lain. Mengubah nilai kanonis (port, fase, skor, cooldown, queue, batas pemain/efek) wajib mengubah file itu lebih dulu, lalu menyapu dokumen terdampak dalam commit yang sama.
- `PROGRESS.md` mencatat status; bukan tempat keputusan desain.

### 3.2 `game/` (Godot 4.4)

- `project.godot` mengunci: renderer Compatibility, resolusi 1080x1920, stretch mode `canvas_items`, aspect `keep`. Mengubah nilai ini tanpa memperbarui konstanta kanonis dilarang.
- `scenes/` hanya berisi `.tscn`; logika tinggal di `scripts/`. Scene tidak menyimpan state pertandingan — state datang dari bridge lewat `ws://127.0.0.1:8765` (asumsi arsitektur: bridge otoritatif untuk state; Godot menampilkan. Label: ASUMSI — konfirmasi pada dokumen arsitektur terkait).
- `scripts/network/` satu-satunya tempat yang menyentuh `WebSocketPeer` (`connect_to_url()`, `poll()` tiap `_process`, `get_ready_state()`, `get_packet()`, `send()` text frame). Modul lain menerima event ternormalisasi, bukan paket mentah.
- Maks 24 karakter tampil dan maks 12 efek aktif bersamaan ditegakkan di sisi Godot sebagai pagar terakhir, walau bridge sudah membatasi.

### 3.3 `bridge/` (Node 24 LTS)

- `src/index.js` hanya merakit; tidak berisi logika bisnis. Setiap modul satu tanggung jawab sesuai nama file.
- `tikfinity_connector.js` satu-satunya modul yang tahu alamat `ws://127.0.0.1:21213/` dan bentuk payload mentah `{event, data}`. Field di dalam `data`: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture aktual direkam di PC Sean.
- `event_normalizer.js` mengubah payload mentah menjadi event internal `protocol_version: "1.0"`; modul hilir tidak pernah membaca payload mentah.
- `event_queue.js` menegakkan maks 500 event, TTL 30 detik, prioritas `SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC`.
- `fixtures/raw/` berisi payload apa adanya untuk reproduksi bug; `fixtures/normalized/` pasangan expected output-nya. `chat/`, `gift/`, `like/`, `connection/` mengelompokkan fixture per jenis event agar test mudah dipilih.
- `package.json` MVP hanya bergantung pada `ws`. Menambah dependency baru wajib alasan tertulis di dokumen terkait (mis. PR description) — lihat keputusan database di `20_DATABASE_AND_DATA_MODELS.md`.

### 3.4 `config/`

- Semua angka yang boleh diubah tanpa mengubah kode tinggal di sini: durasi fase (15/15/45/30/15/10), bobot skor (30/30/25/15), cooldown (join 5 dtk, prank 8 dtk, counter window 5 dtk, revenge 1x/fase/pemain, gift tier 5/10/20/45 dtk), queue 500/TTL 30, like meter 500 like = Community Chaos + cooldown 60 dtk, batas 24 pemain/12 efek.
- Nilai default di config wajib sama dengan konstanta kanonis. Config yang menyimpang untuk eksperimen LIVE (lihat 24 §eksperimen) disimpan sebagai file terpisah berlabel eksperimen, bukan menimpa default.
- `gift_mapping.json` tidak boleh berisi gift ID atau harga karangan. Entri hanya ditambah dari fixture/pengamatan terverifikasi; yang belum diketahui ditulis sebagai belum terpetakan, bukan ditebak.

### 3.5 `assets/` vs `game/assets/`

- `assets/` (akar) = sumber dan hasil ekspor; `game/assets/` = salinan yang diimpor Godot. Alur satu arah: `assets/source/` → `assets/exports/` → `game/assets/`. Jangan mengedit file di `game/assets/` lalu menganggapnya sumber.
- Setiap aset pihak ketiga wajib punya catatan di `assets/licenses/` (sumber, lisensi, tanggal ambil). Tanpa catatan = tidak dipakai di LIVE.

### 3.6 `tests/`

- `unit/` murni tanpa jaringan dan tanpa Godot; `integration/` boleh membuka WebSocket lokal (port uji terpisah dari 8765/21213 agar tidak bentrok dengan proses LIVE); `load/` untuk skenario burst/overflow/reconnect di dokumen 24.
- Test membaca fixture dari `bridge/fixtures/`; test tidak menulis fixture baru secara otomatis.

## 4. Aturan penempatan file baru

| Jenis file baru | Tempat | Catatan |
|---|---|---|
| Scene Godot | `game/scenes/<kelompok>/` | nama file = nama scene |
| Script GDScript | `game/scripts/<kelompok>/` | satu script satu tanggung jawab |
| Modul bridge | `bridge/src/` | nama sesuai tanggung jawab, bukan nama orang/fitur LIVE |
| Angka yang bisa diatur | `config/*.json` | bukan konstanta tersembunyi di kode |
| Fixture payload | `bridge/fixtures/<jenis>/` | sanitasi dulu (§8) |
| Test | `tests/unit|integration|load/` | cerminkan nama modul yang diuji |
| Aset sumber | `assets/source/` | ekspor ke `assets/exports/`, impor ke `game/assets/` |
| Dokumentasi | `docs/` | nomor berikutnya; perbarui `PROGRESS.md` |
| Log runtime, rekaman sesi, ekspor analitik | di luar repo / folder ter-ignore | jangan pernah di `docs/` |
| Script sekali pakai | `tests/` bila menguji, selain itu jangan masuk repo | script ad-hoc di `/tmp` atau folder lokal ter-ignore |

Aturan keras:

1. Tidak ada file kode di akar repo selain konfigurasi repo (`.gitignore`, dsb.).
2. Tidak ada duplikasi modul: bila dua tempat membutuhkan logika sama, ekstrak ke satu modul, jangan salin-tempel.
3. File baru yang tidak cocok tabel di atas = berhenti dan tanyakan/putuskan penempatan sebelum menulis, lalu tambahkan baris tabel ini.

## 5. Naming convention

- Folder dan file non-Godot: `snake_case` untuk kode (`event_queue.js`), `kebab-case` dilarang dicampur dalam folder yang sama. Dokumen: `NN_NAMA_BESAR_DENGAN_UNDERSCORE.md` mengikuti pola yang sudah ada.
- GDScript: file `snake_case.gd`, class `PascalCase`, fungsi/variabel `snake_case`, konstanta `UPPER_SNAKE_CASE`, sinyal `snake_case` bentuk lampau/kejadian (mis. `match_ended`).
- JavaScript: file `snake_case.js`, class `PascalCase`, fungsi/variabel `camelCase`, konstanta `UPPER_SNAKE_CASE`. Identifier Inggris; komentar boleh Indonesia.
- Event internal: `UPPER_SNAKE_CASE` untuk jenis event (mis. `GIFT_RECEIVED` — ASUMSI nama, kunci pada dokumen protokol), field JSON `snake_case`.
- Prank ID persis kanonis: `GIANT_HEAD`, `TINY_BODY`, `CLOWN_TRANSFORM`, `SLIPPERY_FLOOR`, `TOMATO_RAIN`, `FOAM_EXPLOSION`, `STICKY_NET`, `WIND_BLAST`, `GRAVITY_FLIP`, `FUNNY_FACE`, `SILLY_DANCE`, `REVERSE_CONTROL`.
- State persis kanonis: `BOOT`, `CONNECTING`, `IDLE`, `CHALLENGE`, `JOIN`, `MATCH`, `REVENGE`, `FINAL_CHAOS`, `RESULT`, `RECONNECTING`, `ERROR`. Fase tampilan `TROLL_BATTLE` = state `MATCH`; jangan membuat state baru bernama `TROLL_BATTLE`.
- Fixture: `<jenis>_<skenario>_<nnn>.json`, mis. `gift_single_001.json`, `chat_join_uppercase_001.json`. Fixture mentah dan pasangan normalized memakai nama dasar yang sama.
- Test: `<modul>.test.js` di `tests/unit/`, mis. `command_parser.test.js` (pola dikenali `node --test`).
- Dilarang nama generik: `utils2.js`, `new_script.gd`, `final_fix.md`, `test123.json`.

## 6. Batas antar-modul (agar folder tidak jadi tempat sampah)

- Godot tidak membaca `config/` bridge secara langsung kecuali file yang memang dinyatakan bersama; nilai bersama disalin lewat event/state dari bridge atau file config yang sama-sama divalidasi. ASUMSI: keputusan final pada dokumen arsitektur; yang dilarang adalah dua sumber angka yang bisa berbeda diam-diam.
- Bridge tidak tahu apa-apa tentang scene/node Godot; ia mengirim event ternormalisasi `protocol_version: "1.0"`.
- `tests/` boleh mengimpor `bridge/src/`, tidak sebaliknya. Kode produksi tidak mengimpor fixture.

## 7. Edge case struktur

- **Godot membuat folder `.godot/`** di dalam `game/` (cache impor/editor): tidak di-commit (§8).
- **Build ekspor Godot** (`.exe`, `.pck`) di PC Windows Sean: tidak di-commit; simpan di luar repo atau folder ter-ignore `build/`.
- **Fixture dari LIVE sungguhan** mengandung username/isi chat asli: perlakukan sebagai data pribadi (§8), bukan aset test biasa.
- **File besar** (video referensi, rekaman LIVE): jangan masuk repo; simpan di penyimpanan terpisah dan catat tautan/ID-nya di dokumen.
- **Dua orang/agent menulis dokumen bernomor sama**: nomor diklaim di `PROGRESS.md` sebelum menulis.

## 8. File yang tidak boleh di-commit

`.gitignore` minimal wajib mencakup:

```gitignore
# Rahasia & lingkungan lokal
.env
.env.*
!example.env
config/*.local.json

# Log & data runtime
*.log
bridge/logs/
logs/
data/
*.jsonl

# Fixture mentah belum tersanitasi / data pribadi penonton
bridge/fixtures/raw/*.local.json
bridge/fixtures/**/*.raw.json

# Node
node_modules/

# Godot
game/.godot/
game/*.import.bak
build/
*.exe
*.pck

# Sistem operasi & editor
.DS_Store
Thumbs.db
.vscode/*
!.vscode/extensions.json
```

Aturan sanitasi fixture sebelum commit:

1. Username diganti samaran konsisten (mis. `user_alpha`, `user_beta`) — pemetaan samaran tidak disimpan di repo.
2. Isi chat yang tidak relevan dengan skenario test dihapus/diganti teks netral; perintah yang diuji (JOIN, VOTE, dst.) dipertahankan bentuknya.
3. ID numerik/akun, URL avatar, dan field identitas apa pun dihapus atau diganti nilai dummy yang jelas dummy. Karena field payload TikFinity masih `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, perlakukan semua field tak dikenal sebagai berpotensi pribadi sampai terbukti sebaliknya.
4. Fixture yang belum tersanitasi hanya boleh ada lokal dengan akhiran `.local.json` (ter-ignore).
5. `.env` tidak pernah di-commit walau isinya "tidak rahasia"; yang di-commit hanya `example.env` tanpa nilai nyata.

## 9. Acceptance criteria

- [ ] Pohon folder repo sama dengan §2; folder `[RENCANA]` dibuat saat modul pertamanya ditulis, bukan folder kosong massal.
- [ ] Setiap file kode dapat ditunjuk foldernya dari tabel §4 tanpa pengecualian.
- [ ] `git status` sesudah menjalankan bridge + Godot lokal tidak menampilkan log, `.env`, `.godot/`, atau fixture mentah sebagai file baru.
- [ ] Tidak ada username/isi chat asli penonton di fixture ter-commit (cek manual per fixture baru).
- [ ] Nilai di `config/` sama dengan `CANONICAL-CONSTANTS.md` pada keadaan default.
- [ ] Nama file baru mengikuti §5; tidak ada nama generik terlarang.
