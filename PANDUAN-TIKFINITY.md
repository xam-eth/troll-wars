# PANDUAN TIKFINITY — Duel 5 Jalur (TROLL WARS) di PC Sean

Panduan langkah demi langkah menyambungkan **TikFinity Desktop → Bridge
Node → Godot (Duel 5 Jalur) → OBS / TikTok LIVE Studio** untuk uji LIVE
pertama, sekaligus merekam **fixture** (rekaman payload asli) supaya Kit
bisa mengunci schema TikFinity dari data nyata, bukan tebakan.

> **Status jujur (28 Desember 2026):** sisi bridge mode battle **siap
> diuji** — registry 5 jalur, perintah SERANG/TAHAN, like 500, gift,
> perekam fixture, replay, dan simulator sudah jalan dan teruji otomatis.
> Yang **belum terbukti** adalah TikFinity-nya sendiri: alamat
> `ws://127.0.0.1:21213/` dan bentuk payload `{event, data}` baru
> teramati dari proyek komunitas, resmi berstatus
> `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Nama field di dalam
> payload, nama menu Event API, gift ID, perilaku like/follow/streak —
> semuanya menunggu fixture dari PC ini. Panduan ini memang dibuat untuk
> membuktikannya, bukan mengklaimnya sudah terbukti.

Urutan besar yang benar: **TikFinity jalan → Bridge jalan → Godot jalan →
OBS capture → mulai LIVE → tes perintah satu-satu.**

---

## 0. Yang perlu disiapkan

| Software | Versi | Catatan |
|---|---|---|
| TikFinity Desktop | terbaru | Unduh dari situs resmi TikFinity. Catat versi persisnya (biasanya tampil di menu About/Settings) — versi ini penting untuk catatan fixture. |
| Node.js | **24 LTS** | Dari nodejs.org. Cek di PowerShell: `node --version` harus `v24.x.x`. |
| Godot | **4.4 stable, varian standar** (bukan .NET) | Dari godotengine.org, cukup ekstrak. |
| Git | terbaru | Dari git-scm.com. |
| OBS Studio **atau** TikTok LIVE Studio | terbaru | Canvas portrait 1080x1920. |

Akun TikTok yang bisa LIVE (umumnya ±1.000 follower, 18+) untuk akun
host, dan **satu akun penonton kedua** (HP lain / akun cadangan /
penonton sukarela) untuk mengirim chat, like, follow, dan gift uji.
Gift uji memakai gift sungguhan pilihan Sean sendiri — panduan ini
sengaja tidak menyebut nama/harga gift apa pun karena belum terverifikasi.

## 1. Ambil kode terbaru + decode assets

Kalau belum pernah clone:

```powershell
git clone https://github.com/xam-eth/troll-wars.git
cd troll-wars
powershell -ExecutionPolicy Bypass -File tools\decode-assets.ps1
```

Langkah decode wajib sekali: gambar dan audio Godot tersimpan di repo
sebagai `assets-b64/*.b64` dan script itu mengembalikannya ke path asli
(`game/assets/`, `prototype/assets/`).

Kalau sudah pernah clone, cukup ambil yang terbaru:

```powershell
cd troll-wars
git pull
```

Lalu pasang dependency bridge (sekali saja, atau sesudah `git pull`
besar):

```powershell
cd bridge
npm install
```

## 2. Tes dulu TANPA TikFinity (5 menit, jangan dilewati)

Sebelum LIVE beneran, buktikan jalur Bridge → Godot sehat memakai
simulator. Ini memisahkan masalah: kalau simulator jalan tapi LIVE
tidak, masalahnya di TikFinity; kalau simulator saja tidak jalan,
masalahnya di PC ini, bukan di TikTok.

Terminal 1 (bridge simulator battle):

```powershell
cd troll-wars\bridge
npm run simulate:battle
```

Lalu buka Godot: **Import** folder `troll-wars\game\`, buka scene
**Battle5Lane** (`game/scenes/Battle5Lane.tscn`), tekan **Play Scene
(F6)** — atau Play (F5) bila scene utama sudah diarahkan ke Battle5Lane.
Begitu Godot tersambung, simulator memainkan: 10 JOIN (5 MERAH + 5 BIRU
petarung), 1 follow masuk pendukung, SERANG/TAHAN bergantian, like
sampai 500 (chaos), gift simulasi tier 1–4, dan 1 gift tak dikenal.

Yang dicek:

- Log bridge menampilkan `bridge_ready` dengan `battle:true`, lalu
  `godot_handshake_complete`.
- Di layar Godot, 20 slot Duel 5 Jalur terisi sesuai event simulator
  (bila tampilan Godot belum bereaksi terhadap event `BATTLE_*`, catat
  itu sebagai temuan sisi game — log bridge adalah bukti event terkirim).
- Berhenti: `Ctrl+C` di terminal bridge, tutup Godot.

Alternatif tes tanpa simulator: replay fixture contoh buatan tangan:

```powershell
npm run replay
```

lalu buka Godot seperti di atas; 7 event contoh (JOIN/SERANG/TAHAN/
follow/like 500/gift tak dikenal) dimainkan sekali saat Godot connect.
File contohnya `bridge/fixtures/battle-example.jsonl` — itu **bukan**
fixture asli, hanya bahan tes replay.

## 3. Siapkan TikFinity Desktop

1. Buka **TikFinity Desktop**, masuk (login) dengan akun TikTok yang
   akan LIVE. Catat versi aplikasi dan status koneksi akun yang
   ditampilkan.
2. Aktifkan fitur **Event API / koneksi aplikasi eksternal**. ⚠️ Nama
   menu persisnya **UNVERIFIED** — panduan ini tidak mengarang nama menu.
   Cari di pengaturan TikFinity menu yang namanya mirip "Event API",
   "Developer", atau koneksi aplikasi eksternal, aktifkan toggle-nya,
   lalu **catat nama menu persis seperti yang tampil di layar** (foto
   atau screenshot lebih baik). Kalau UI menampilkan alamat/port, catat
   persis dan bandingkan dengan hipotesis `ws://127.0.0.1:21213/`. Kalau
   UI tidak menampilkan alamat, catat itu juga.
3. Biarkan TikFinity tetap terbuka selama pengujian. Jangan mengubah
   pengaturan lain dulu.

Catatan nama menu + versi ini kirim ke Kit bersama fixture (langkah 8) —
itu yang mengubah label UNVERIFIED menjadi fakta terverifikasi.

## 4. Jalankan bridge mode battle + perekaman fixture

Terminal 1:

```powershell
cd troll-wars\bridge
npm run record
```

`npm run record` = bridge mode **battle** (Duel 5 Jalur) + client
TikFinity + **perekam fixture**. Setiap pesan mentah dari TikFinity
direkam ke file baru:

```text
bridge\fixtures\raw\tikfinity-<tanggal-waktu>.private.jsonl
```

Identitas penonton **disanitasi sebelum menyentuh disk**: username,
user id, dan sejenisnya diganti samaran konsisten (mis.
`PenontonAnon_1a2b3c4d`), avatar/token/cookie diredaksi, URL dihapus.
Struktur dan nama field payload dipertahankan persis — itu yang Kit
butuhkan. File tetap bernama `.private.jsonl` dan ter-gitignore:
**jangan di-commit, jangan diunggah ke tempat publik.**

Alternatif tanpa perekaman (LIVE biasa sesudah schema terkunci):

```powershell
npm run start:battle
```

Log yang diharapkan:

- `bridge_ready` dengan `battle:true`, `record_fixtures` berisi path file.
- `tikfinity_connected` bila TikFinity + Event API sudah aktif. Kalau
  yang muncul `tikfinity_reconnect_scheduled` berulang, bridge belum
  bisa menjangkau TikFinity — lihat Troubleshooting, tapi bridge tidak
  crash dan akan terus mencoba sendiri (backoff 1/2/4/8/15 detik).

## 5. Buka Godot Duel 5 Jalur

1. Jalankan Godot 4.4, **Import** folder `troll-wars\game\` bila belum.
2. Buka scene **Battle5Lane** dan tekan **Play Scene (F6)** — atau Play
   (F5) bila scene utama sudah Battle5Lane.
3. Godot connect ke bridge (`ws://127.0.0.1:8765`), kirim HELLO, bridge
   membalas WELCOME + snapshot `MATCH_STATE` berisi `battle_players`
   (roster saat itu) dan `tikfinity_status`. Log bridge:
   `godot_handshake_complete`.

Urutan bridge/Godot terbalik juga aman: Godot yang start duluan akan
reconnect otomatis sampai bridge hidup.

## 6. OBS / TikTok LIVE Studio capture 1080x1920

1. Buat scene/canvas **portrait 1080x1920** (9:16).
2. Tambahkan sumber **Window Capture** (OBS) / capture jendela game
   (TikTok LIVE Studio) yang menunjuk jendela Godot Duel 5 Jalur.
   Jendela dev Godot tampil 540x960; kanvas logika game tetap
   1080x1920 — scale capture memenuhi canvas portrait.
3. Pastikan panel host/debug **tidak** ikut tertangkap siaran.
4. Cek di pratinjau: 5 jalur, kristal MERAH/BIRU, dan HUD ronde terbaca
   di ukuran HP. Teks instruksi untuk penonton (JOIN / SERANG / TAHAN)
   harus terbaca tanpa zoom.

## 7. Mulai LIVE dan urutan tes

Mulai LIVE dari TikTok LIVE Studio (atau aplikasi TikTok, sesuai cara
Sean biasa LIVE) dengan akun yang terhubung ke TikFinity. Lalu dari
**akun penonton kedua**, jalankan urutan ini satu-satu, beri jeda ±5
detik antar aksi, dan catat jam tiap aksi (untuk dicocokkan dengan
fixture):

| # | Aksi penonton | Hasil yang diharapkan |
|---|---|---|
| 1 | Chat `JOIN` | Masuk tim yang paling sedikit, slot petarung jalur berikutnya. Log/event `BATTLE_PLAYER_JOIN`. |
| 2 | Chat `RED` (akun lain) / `BLUE` | Masuk tim pilihan bila slot ada; penuh → tim lain, arena penuh → antrean + notice. |
| 3 | Chat `SERANG` | Petarung di jalurnya menyerang. Cooldown 2 detik/pemain. |
| 4 | Chat `TAHAN` | Bertahan/serangan balik. Cooldown 5 detik/pemain. |
| 5 | Chat `TROLL` lalu `COUNTER` | Alias: harus sama persis dengan SERANG lalu TAHAN. |
| 6 | Akun baru langsung chat `SERANG` tanpa JOIN | Auto-join dulu, lalu menyerang (penonton tidak ditolak). |
| 7 | Tap like berulang sampai total ±500 | `BATTLE_LIKE` chaos sekali, meter reset, cooldown chaos 60 detik. ⚠️ Event like dari TikFinity **UNVERIFIED** — kalau tidak ada reaksi sama sekali, itu temuan penting, catat. |
| 8 | Follow akun host dari akun yang belum follow | Masuk slot **pendukung** (`source:follow`); pendukung penuh → notice antrean. ⚠️ Event follow juga UNVERIFIED. |
| 9 | Kirim 1 gift sungguhan pilihan Sean | Karena mapping gift belum terverifikasi, gift apa pun memicu efek generik tier 1 `tomato_rain` dengan label `unknown_gift:true`, cap 10 detik/pengirim + 3 detik global. **Gift tidak menambah skor/KO** (`adds_win_score:false`) — hanya intervensi komedi. |
| 10 | Kirim gift yang sama beruntun (streak) bila TikTok menyajikannya | Catat berapa kali efek terpicu; perilaku streak UNVERIFIED dan fixture yang akan menjawabnya. |
| 11 | Tutup TikFinity sebentar, lalu buka lagi | Bridge log `tikfinity_disconnected`, Godot tetap jalan; sesudah TikFinity aktif lagi bridge reconnect sendiri dan chat berikutnya masuk tanpa restart bridge. |

Kalau ada aksi yang tidak bereaksi, **jangan utak-atik dulu**: catat
nomor langkah + jamnya, lanjutkan urutan sampai selesai. Fixture +
catatan jam jauh lebih berharga daripada tebakan di tengah LIVE. Log
bridge juga mencatat event yang di-drop beserta alasannya
(`tikfinity_event_dropped`) — itu petunjuk schema, bukan error fatal.

Sesudah urutan tes: akhiri LIVE, `Ctrl+C` di terminal bridge (log
`fixture_recording_finished` menampilkan path + jumlah pesan terekam),
tutup Godot dan TikFinity.

## 8. Kirim fixture ke Kit

1. Ambil file terbaru di `bridge\fixtures\raw\` yang bernama
   `tikfinity-*.private.jsonl` (yang tanggal-waktunya cocok dengan sesi
   tes).
2. **Buka dan baca sekilas dulu.** Isinya sudah tersanitasi (username
   jadi `PenontonAnon_...`, id jadi `anon_id_...`, URL/token hilang),
   tapi tetap perlakukan sebagai file privat: kirim ke Kit lewat chat
   pribadi / Drive pribadi, **bukan** commit GitHub, bukan unggahan
   publik.
3. Sertakan catatan singkat:
   - versi TikFinity Desktop,
   - nama menu Event API persis seperti yang tampil (+ screenshot bila ada),
   - tanggal/jam sesi dan urutan aksi yang dilakukan (langkah 7),
   - langkah mana yang bereaksi dan mana yang tidak.
4. Dari fixture itu Kit mengunci schema asli (nama field chat/gift/
   like/follow), memetakan gift nyata ke tier di `config/gifts.json`,
   dan mencabut label UNVERIFIED hanya untuk yang terbukti.

Privasi penonton: sanitasi mengganti nilai identitas, bukan struktur.
Satu pengecualian jujur: bila TikFinity mengirim frame bukan-JSON,
isinya disimpan sebagai teks (URL tetap dihapus) karena tidak bisa
disanitasi per-field — alasan lain file ini tetap privat dan tidak
pernah di-commit.

## 9. Troubleshooting

| Gejala | Penyebab paling mungkin | Perbaikan |
|---|---|---|
| `tikfinity_reconnect_scheduled` berulang, tidak pernah `tikfinity_connected` | TikFinity belum jalan / Event API belum aktif / alamat hipotesis `ws://127.0.0.1:21213/` tidak cocok dengan versi ini | Pastikan TikFinity terbuka + login + toggle Event API aktif (langkah 3). Catat nama menu + alamat yang ditampilkan UI bila ada. **Jangan mencoba port/path tebakan lain** dan menganggapnya solusi — catat sebagai temuan dan kirim ke Kit. |
| Windows Firewall bertanya saat Node/Godot pertama jalan | Normal di Windows | Izinkan untuk jaringan **Private** saja. Semua koneksi game ini localhost (`127.0.0.1`). |
| `EADDRINUSE` port 8765 | Bridge lama masih jalan di terminal lain | Tutup terminal bridge lama (`Ctrl+C`), lalu jalankan lagi. |
| Godot diam di CONNECTING/RECONNECTING | Bridge belum jalan | Jalankan `npm run record` (atau `simulate:battle` untuk tes) di `bridge\`; Godot reconnect sendiri. |
| TikFinity connected, LIVE jalan, tapi chat tidak bereaksi | Nama field payload berbeda dari tebakan defensif bridge | Ini persis wilayah UNVERIFIED. Pastikan mode `record` yang jalan, selesaikan urutan tes, kirim fixture. Log `tikfinity_event_dropped` + alasannya adalah petunjuknya. |
| Gift tidak memicu apa-apa | Cap gift tak dikenal (10 dtk/pengirim, 3 dtk global) atau event gift tidak tiba | Tunggu >10 detik, kirim sekali lagi. Kalau tetap diam, catat jamnya untuk fixture. |
| Like/follow tidak bereaksi | Event like/follow mungkin tidak dipancarkan TikFinity, atau namanya beda | Catat sebagai temuan (langkah 7 nomor 7–8). Desain tidak runtuh tanpa like/follow; fixture yang memutuskan. |
| TikFinity putus di tengah LIVE | TikFinity ditutup/crash, LIVE berakhir, jaringan putus | Bridge reconnect otomatis dengan backoff; pertandingan lokal di Godot diteruskan; event penonton berhenti selama putus dan tidak direka-reka. Nyalakan lagi TikFinity + Event API, event mengalir lagi tanpa restart bridge. |
| `node --version` bukan v24 | Node versi lain | Install Node 24 LTS dari nodejs.org, buka terminal baru, cek lagi. |
| `npm install` gagal / `ws` tidak ketemu | Jalan dari folder salah | `cd troll-wars\bridge` dulu, lalu `npm install`. |
| Replay tidak memainkan apa-apa | Replay menunggu Godot connect (sengaja, agar event tidak kedaluwarsa di antrean) | Buka Godot sesudah `npm run replay`; event dimainkan sekali saat HELLO diterima. |

Detail teknis di balik panduan ini: `docs/10_TIKFINITY_INTEGRATION.md`
(status verifikasi + prosedur 14 langkah), `docs/11_WEBSOCKET_PROTOCOL.md`
§6.1 (protokol `BATTLE_*` bridge→Godot), `SETUP.md` (setup umum).
