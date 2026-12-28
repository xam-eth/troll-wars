# SETUP — TROLL WARS di PC Windows

Panduan menjalankan TROLL WARS dari nol di PC Windows. Urutan yang benar:
**bridge dulu, lalu Godot.** Semua komponen jalan di PC yang sama
(localhost), tidak ada server internet yang wajib untuk main lokal.

> Status jujur per 26 Desember 2026: yang sudah jalan dan teruji adalah
> prototype web, skeleton bridge, dan skeleton Godot yang tersambung
> (simulator). Koneksi TikFinity **belum terverifikasi** — lihat bagian
> "Catatan UNVERIFIED" di bawah sebelum LIVE beneran.

## 1. Prasyarat

| Software | Versi | Untuk apa | Catatan |
|---|---|---|---|
| Node.js | **24 LTS** (24.x) | Bridge + prototype lokal + test | Unduh dari nodejs.org, pilih LTS. Cek: `node --version` harus `v24.x.x`. Bridge menolak Node di luar 24 (`engines: >=24 <25`). |
| Godot | **4.4 stable, varian standar** (bukan .NET) | Game | Unduh dari godotengine.org. Tidak perlu install, cukup ekstrak dan jalankan `Godot_v4.4-stable_win64.exe`. |
| TikFinity Desktop | terbaru | Membaca event TikTok LIVE (chat/gift/like) | Hanya untuk mode LIVE nyata. Untuk coba-coba, simulator bridge sudah cukup, TikFinity tidak perlu. |
| OBS Studio **atau** TikTok LIVE Studio | terbaru | Menyiarkan game ke TikTok | Canvas portrait 1080x1920 (9:16). Belum teruji di Windows — bagian uji Phase 7. |
| Git | terbaru | Clone repo | Dari git-scm.com. |

Akun TikTok yang bisa LIVE (umumnya ±1.000 follower, 18+) hanya dibutuhkan
untuk uji LIVE nyata, bukan untuk simulator.

## 2. Ambil kodenya (clone)

```powershell
git clone https://github.com/xam-eth/troll-wars.git
cd troll-wars
powershell -ExecutionPolicy Bypass -File tools\decode-assets.ps1
```

Langkah decode wajib sekali: 38 file gambar (arena, sprite orisinal + Avengers, sheet) + 26 file
audio `.wav` Godot tersimpan di repo sebagai `assets-b64/*.b64` karena jalur push Muse menolak biner;
script di atas mengembalikannya ke path asli (`game/assets/`,
`prototype/assets/`). Sesudah itu folder `assets-b64` boleh dihapus.

Kalau repo GitHub belum ada / belum bisa diakses, pakai backup yang
diserahkan terpisah: `troll-wars-full-2026-12-26.zip` (ekstrak, isinya
file proyek) atau `troll-wars-full-2026-12-26.bundle` (history git utuh):

```powershell
git clone troll-wars-full-2026-12-26.bundle troll-wars
cd troll-wars
```

## 3. Jalan cepat A — Prototype web (tanpa Godot, tanpa TikFinity)

Prototype design yang sama dengan yang live di
https://troll-wars-xam10.vercel.app/ :

```powershell
node prototype/server.js
```

Buka di browser:

- http://127.0.0.1:3000/ — panel simulasi tampil (JOIN, TROLL, COUNTER,
  REVENGE, LIKE, GIFT tier 1–4, DEMO on/off).
- http://127.0.0.1:3000/?live=1 — mode siaran bersih, panel sembunyi.

Demo otomatis jalan sendiri. Berhenti: `Ctrl+C` di terminal.

## 4. Jalan cepat B — Bridge simulator + Godot (inti game)

### 4a. Bridge (terminal 1)

```powershell
cd bridge
npm install        # sekali saja, memasang library ws
npm run simulate   # mode simulator, TANPA TikFinity
```

Bridge membuka server WebSocket di `ws://127.0.0.1:8765` dan menunggu
Godot connect. Begitu Godot tersambung, simulator memainkan contoh event:
6 pemain JOIN (RED/BLUE), TROLL, COUNTER, gift simulasi tier 1–4, LIKE
sampai Community Chaos, REVENGE, dan VOTE.

### 4b. Godot (jendela terpisah)

1. Jalankan Godot 4.4.
2. **Import** → pilih folder `game/` di dalam repo → Import & Edit.
3. Tekan **Play** (F5).

Window dev tampil 540x960; kanvas logika tetap 1080x1920 portrait.
Godot connect ke bridge, kirim HELLO, bridge membalas WELCOME + snapshot
MATCH_STATE, lalu avatar + username muncul di arena, banner event tampil,
like meter bergerak.

Urutan start terbalik juga aman: Godot yang start duluan akan reconnect
otomatis (backoff 1/2/4/8/15 detik) sampai bridge hidup.

### 4c. Test otomatis

```powershell
cd bridge
npm test
```

Menjalankan `node --test "../tests/*.test.js"` (handshake, queue,
normalizer, match/skor/voting, config loader, challenge TEBAK KATA,
pemetaan audio, anti-abuse/beban, regresi balancing simulasi, registry
Duel 5 Jalur + perekam/replay fixture).
Hasil yang diharapkan: **69/69 hijau**. Test tidak
butuh TikFinity maupun Godot.

Validasi Godot tanpa editor (opsional, bridge simulator harus jalan):

```powershell
Godot_v4.4-stable_win64.exe --headless --path game --import
Godot_v4.4-stable_win64.exe --headless --path game -- --tw-smoke
# hasil: SMOKE_OK players=14 pranks=12 gift_tiers=4 counters=4 revenges=3 votes=14 chaos=1 challenge=6 winner=BestiMerah
```

## 5. Mode TikFinity (LIVE nyata — BELUM terverifikasi)

**Untuk Duel 5 Jalur, baca dan ikuti `PANDUAN-TIKFINITY.md`** — panduan
langkah demi langkah di PC Sean: install TikFinity, aktifkan Event API,
jalankan bridge mode battle + perekaman fixture, buka scene Godot
Battle5Lane, capture OBS/TikTok LIVE Studio 1080x1920, urutan tes
JOIN/SERANG/TAHAN/like/follow/gift, cara mengirim fixture ke Kit, dan
troubleshooting. Ringkasnya:

```powershell
cd bridge
npm run simulate:battle   # tes Bridge->Godot TANPA TikFinity (simulator Duel 5 Jalur)
npm run record            # LIVE uji: mode battle + TikFinity + rekam fixture tersanitasi
npm run start:battle      # LIVE biasa: mode battle + TikFinity, tanpa perekaman
npm run replay            # putar fixture contoh saat Godot connect (offline)
npm start                 # mode legacy (match lama) + TikFinity
```

Mode battle adalah mode LIVE utama Duel 5 Jalur: chat `JOIN`/`RED`/`BLUE`
menempati slot 5 petarung + 5 pendukung per tim, `SERANG` (alias `TROLL`)
menyerang, `TAHAN` (alias `COUNTER`) bertahan, follow masuk pendukung,
like 500 = chaos, gift = intervensi komedi yang tidak pernah menambah
skor/KO (gift tak dikenal memicu efek generik tier 1 ber-cap demi uji
LIVE, berlabel `unknown_gift:true`). `npm run record` merekam setiap
pesan mentah TikFinity ke `bridge/fixtures/raw/tikfinity-*.private.jsonl`
dengan identitas penonton tersanitasi sebelum menyentuh disk; file itu
privat + ter-gitignore, kirim ke Kit sesudah uji (lihat panduan).

`npm start` / `npm run start:battle` menjalankan bridge **plus** client
TikFinity yang connect ke `ws://127.0.0.1:21213/` (TikFinity Desktop
harus jalan di PC yang sama, sudah login dan LIVE/LIVE test aktif),
dengan reconnect backoff otomatis. Lalu jalankan Godot seperti langkah
4b (scene Battle5Lane untuk mode battle).

**Baca dulu:** endpoint dan nama field payload TikFinity berstatus
UNVERIFIED (bagian 8). Parser bridge bersifat defensif: event tak dikenal
atau malformed dilog dan di-drop, tidak crash; gift nyata yang belum
terpetakan di `config/gifts.json` (semua masih `enabled:false`) diabaikan
+ dilog. Jadi mode ini aman dicoba, tapi jangan berharap gift/chat nyata
langsung bekerja sebelum fixture aktual direkam dan schema dikunci.

Konfigurasi bridge lewat flag/env: `--battle`, `--simulate`,
`--no-tikfinity`, `--record-fixtures` (atau `TW_RECORD_FIXTURES=1`),
`--replay-fixture=<path> [--replay-speed=N]` (replay mematikan TikFinity
kecuali `--tikfinity` diberikan), `TW_BRIDGE_HOST`, `TW_BRIDGE_PORT`
(default 8765), `TW_TIKFINITY_URL`, `TW_LOG_LEVEL`, `TW_CONFIG_DIR`
(default folder `config/` repo). Script npm: `start`, `start:battle`,
`simulate`, `simulate:battle`, `record`, `replay`, `test`.
Nilai game dibaca dari `config/*.json` (fase, cooldown, bobot skor, like
meter, maks pemain, gift tier); file rusak/hilang jatuh ke konstanta
kanonis + log peringatan, bridge tidak crash. Log terstruktur satu baris
JSON per catatan.

Audio: Godot memutar `game/assets/audio/*.wav` (sintesis prosedural
orisinal, regenerate: `python3 tools/generate-audio.py`), musik latar
loop + announcer TTS Bahasa Indonesia bila suara `id` tersedia di
Windows (fallback banner). Mute: tombol 🔊/🔇 di layar atau key `M`.
Prototype web mensintesis audio yang sama via WebAudio sesudah klik
pertama; announcer memakai `speechSynthesis` id-ID bila tersedia.

## 6. Port yang dipakai

| Port | Arah | Isi |
|---|---|---|
| 8765 | Bridge (server) ← Godot (client) | `ws://127.0.0.1:8765`, JSON, `protocol_version "1.0"`, HELLO/WELCOME, PING/PONG |
| 21213 | TikFinity Desktop (server) ← Bridge (client) | `ws://127.0.0.1:21213/`, event chat/gift/like — **UNVERIFIED** |
| 3000 | Prototype web lokal | http://127.0.0.1:3000/ |

Semua localhost. Kalau Windows Firewall bertanya saat Node/Godot pertama
jalan, izinkan untuk jaringan Private saja.

## 7. Struktur folder

```text
troll-wars/
├── README.md        gambaran + status proyek
├── SETUP.md         dokumen ini
├── ROADMAP.md       checklist sudah/belum per fase
├── docs/            32 dokumen desain/teknis + CANONICAL-CONSTANTS + PROGRESS
├── config/          gifts, pranks, game_rules, cooldowns, teams, performance (.json)
├── prototype/       prototype design web (index.html, server.js, assets/)
├── bridge/          Node.js 24 event bridge (src/, fixtures/, package.json)
├── game/            proyek Godot 4.4 (project.godot, scenes/, scripts/, assets/)
├── assets/          aset bersama (sprite/audio/font final menyusul)
└── tests/           test bridge (node:test): bridge, normalizer, queue
```

Dokumen yang wajib dibaca sebelum mengubah apa pun:
`docs/CANONICAL-CONSTANTS.md` (nilai mengikat), `docs/27_IMPLEMENTATION_ROADMAP.md`
(fase + gerbang), `docs/28_CODING_AGENT_INSTRUCTIONS.md` (aturan kerja).

## 8. Catatan UNVERIFIED (penting, jangan dilewati)

- Endpoint TikFinity `ws://127.0.0.1:21213/` teramati konsisten di proyek
  komunitas, tetapi **tidak terdokumentasi resmi oleh TikFinity**.
  Status: COMMUNITY-VERIFIED, OFFICIALLY
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Nama field di dalam payload, gift ID, nama/harga gift, perilaku gift
  streak, dan autentikasi **belum terbukti**. Tidak boleh dikarang.
- Langkah wajib sebelum LIVE: rekam fixture raw aktual di PC ini saat
  LIVE test (prosedur di `docs/10_TIKFINITY_INTEGRATION.md`), simpan ke
  `bridge/fixtures/raw/`, kunci schema dari data nyata, baru petakan gift
  di `config/gifts.json`.
- Fixture rekaman bisa memuat data penonton: perekam mensanitasi
  identitas sebelum menulis, dan file `*.private.json`/`*.private.jsonl`
  sudah ditutup `.gitignore`. Tetap jangan commit, dan baca sekilas
  sebelum mengirim ke Kit (lihat `PANDUAN-TIKFINITY.md` langkah 8).

## 9. Troubleshooting umum

| Gejala | Penyebab paling mungkin | Perbaikan |
|---|---|---|
| `node --version` bukan v24 | Node versi lain terpasang | Install Node 24 LTS dari nodejs.org, buka terminal baru, cek lagi. |
| `npm install` gagal / `ws` tidak ketemu | Belum `npm install`, atau jalan dari folder salah | `cd bridge` dulu, lalu `npm install`. `node_modules/` memang tidak ikut repo. |
| Godot diam di CONNECTING/RECONNECTING | Bridge belum jalan | Jalankan `npm run simulate` (atau `npm start`) di `bridge/`; Godot reconnect sendiri begitu bridge hidup. |
| `EADDRINUSE` port 8765 | Bridge lama masih jalan di terminal lain | Tutup terminal bridge lama, atau ganti port: `$env:TW_BRIDGE_PORT=8766` (Godot harus diarahkan ke port yang sama). |
| Godot menolak / ERROR protokol | Versi protokol tidak cocok | Pastikan bridge dan game dari commit yang sama; `protocol_version` harus `"1.0"`. |
| Avatar tidak muncul padahal connect | Simulator baru main setelah Godot connect | Tunggu beberapa detik setelah WELCOME; cek log bridge ada event PLAYER_JOIN. |
| `npm start` tapi event TikTok tidak masuk | TikFinity belum jalan / belum LIVE / payload beda dari tebakan | Ini wilayah UNVERIFIED (bagian 8). Cek TikFinity Desktop jalan + LIVE test aktif; baca log bridge: event tak dikenal dilog, bukan crash. Rekam fixture dulu (`npm run record`, panduan langkah 7–8). |
| Gift masuk tapi efeknya selalu hujan tomat tier 1 | Mapping gift asli belum terverifikasi; mode battle memakai efek generik `unknown_gift:true` ber-cap | Memang begitu sampai fixture gift terkirim dan mapping dikunci di `config/gifts.json`. Gift tidak menambah skor/KO. |
| Prototype lokal tidak terbuka | Server belum jalan / port 3000 dipakai | `node prototype/server.js` dari root repo; tutup aplikasi lain di port 3000. |
| Window Godot kecil | Memang window dev 540x960 | Kanvas logika 1080x1920; untuk siaran, capture window-nya di OBS/TikTok LIVE Studio dan scale ke canvas 1080x1920. |
| Firewall Windows memblokir | Node/Godot pertama kali jalan | Izinkan akses jaringan Private saat diminta. |

Detail operasional lebih dalam: `docs/26_TROUBLESHOOTING.md`.
