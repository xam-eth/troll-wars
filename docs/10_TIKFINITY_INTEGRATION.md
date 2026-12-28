# 10 — TikFinity Integration — TROLL WARS

> Dokumen ini mendapat perhatian khusus karena ia adalah titik paling rawan mengarang fakta.
> Aturan keras: **jangan mengarang endpoint, field payload, auth, gift ID, atau harga gift.**
> Yang belum terbukti dilabeli persis: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
> Nilai mengikuti `CANONICAL-CONSTANTS.md`.

---

## 1. Purpose

TikFinity Desktop adalah jembatan pihak ketiga antara TikTok LIVE dan PC streamer. TROLL WARS memakainya hanya lewat Event API WebSocket lokal yang dibaca Node Bridge. Godot tidak pernah berbicara dengan TikFinity.

Tujuan dokumen ini:

1. Memisahkan dengan tegas yang terverifikasi, yang teramati komunitas, dan yang belum diketahui.
2. Memberi prosedur pengujian manual 14 langkah untuk membuktikan integrasi di PC Sean.
3. Menetapkan cara menyimpan dan mensanitasi fixture agar schema lahir dari data aktual.
4. Menetapkan perilaku reconnect dan per jenis event beserta status verifikasinya.

Dokumen ini **tidak** mengklaim integrasi sudah bekerja. Klaim itu hanya boleh dibuat sesudah prosedur §5 dijalankan dan fixture tersimpan. Status implementasi sisi bridge per 28 Desember 2026 ada di §12: bridge mode Duel 5 Jalur siap diuji, fixture asli **belum** ada, label UNVERIFIED tetap berlaku penuh untuk sisi TikFinity.

---

## 2. Yang Terverifikasi, Teramati, dan Belum Diketahui

### 2.1 Terverifikasi / Keputusan Proyek

| Hal | Status | Keterangan |
|---|---|---|
| Bridge adalah satu-satunya klien TikFinity; Godot tidak terhubung ke TikFinity | Keputusan arsitektur proyek | Lihat dokumen 07 |
| Bridge berjalan Node.js 24 LTS dengan library `ws` sebagai klien WebSocket | Keputusan proyek; Node 24 LTS terverifikasi nodejs.org | Lihat dokumen 09 |
| Semua koneksi lokal di `127.0.0.1`; tidak membuka port publik | Keputusan proyek | Keamanan lokal |
| Event yang tidak dikenal/invalid harus di-drop + log, tidak crash | Keputusan proyek | Validator dokumen 09/12 |
| Gift tidak menambah skor kemenangan | Keputusan gameplay kanonis | Gift = intervensi komedi |

### 2.2 Teramati Komunitas, Resmi Belum Terverifikasi

| Hal | Status persis |
|---|---|
| TikFinity Desktop Event API dapat dihubungi di `ws://127.0.0.1:21213/` | COMMUNITY-VERIFIED (teramati konsisten di banyak proyek komunitas, Des 2026), OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Dokumentasi resmi TikFinity tidak mendokumentasikan alamat ini. |
| Payload berbentuk JSON `{event: string, data: object}` | Teramati komunitas; nama field di dalam `data` adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture aktual direkam. |
| Contoh nama event: `chat`, `gift`, `subscribe` | Teramati komunitas; ejaan persis dan kelengkapannya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` di PC Sean. |

Artinya: alamat dan bentuk envelope di atas cukup beralasan untuk dijadikan hipotesis pengujian, **tidak** cukup untuk diklaim sebagai API resmi yang stabil. TikFinity dapat mengubahnya kapan pun tanpa kewajiban kompatibilitas kepada kita.

### 2.3 Belum Diketahui Sama Sekali

Semua berikut berstatus `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`:

- Apakah ada autentikasi (token, header, pairing) untuk Event API lokal, dan bagaimana bentuknya bila ada. **Jangan mengarang auth.**
- Nama field di dalam `data` untuk setiap event: identitas user, username, teks chat, identitas/nama gift, jumlah, timestamp, dan field lain apa pun.
- Nama event selain contoh teramati, termasuk apakah like, follow, share, dan room-user dipancarkan, dan dengan nama apa.
- Perilaku gift streak/repeat: apakah gift beruntun menjadi banyak event, satu event dengan hitungan, atau bentuk lain.
- Perilaku like: apakah per ketukan, per batch, atau total kumulatif.
- Apakah ada pesan hello/heartbeat/ack dari sisi TikFinity.
- Batas laju, ukuran pesan maksimum, dan perilaku saat banyak klien connect bersamaan.
- Apakah Event API tetap aktif saat LIVE berakhir, dan event apa yang dipancarkan saat sesi mulai/berakhir.
- Versi TikFinity Desktop yang memancarkan perilaku teramati, dan apakah versi lain berperilaku sama.

---

## 3. Larangan Mengarang

Dilarang dalam kode, config, dan dokumen:

1. Mengarang endpoint selain hipotesis `ws://127.0.0.1:21213/` yang sedang diuji, termasuk path, query, atau port cadangan.
2. Mengarang nama field `data` (misalnya menebak nama field user/gift/timestamp) lalu membangun normalizer di atas tebakan itu.
3. Mengarang mekanisme auth, token, atau header.
4. Mengarang gift ID, nama gift, atau harga gift TikTok.
5. Mengklaim event like/follow/share/room-user pasti ada.
6. Menyalin schema dari proyek komunitas lain lalu menyatakannya sebagai fakta TikFinity tanpa fixture sendiri. Schema komunitas hanya boleh menjadi hipotesis yang diuji.
7. Mengklaim integrasi "sudah teruji" sebelum prosedur §5 selesai di PC Sean.

Yang diizinkan: menulis kode defensif terhadap envelope teramati `{event, data}`, mencatat raw payload, dan menurunkan schema dari fixture aktual.

---

## 4. Prasyarat Pengujian

- PC Sean dengan TikFinity Desktop terinstal; catat versi persisnya.
- Akun TikTok yang dapat memulai LIVE dan terhubung ke TikFinity. Bila LIVE publik tidak diinginkan untuk pengujian, gunakan cara uji yang memang disediakan TikTok/TikFinity; jangan mengarang mode uji yang belum tentu ada. Status cara uji privat: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Node.js 24 LTS terinstal (dokumen 09) untuk listener uji / Bridge mode perekaman fixture.
- Akun penonton kedua (atau penonton sukarela) untuk mengirim chat/gift/like/follow/share uji. Gift uji memakai gift sungguhan pilihan Sean; dokumen ini tidak menyebut nama/harga gift.
- Folder fixture siap: `bridge/fixtures/{raw,normalized,chat,gift,like,connection}`.
- Catatan pengujian: tanggal, versi TikFinity, versi Node, siapa pengirim uji, urutan aksi yang dilakukan.

---

## 5. Langkah Pengujian Manual 14 Langkah

Jalankan berurutan. Setiap langkah mencatat hasil apa adanya, termasuk kegagalan. Kegagalan adalah data, bukan aib yang disembunyikan.

### Langkah 1 — Jalankan TikFinity Desktop

Buka TikFinity Desktop, masuk dengan akun yang akan LIVE, catat versi aplikasi dan status koneksi akun yang ditampilkan UI. Jangan mengubah pengaturan lain dulu.

### Langkah 2 — Aktifkan Event API

Aktifkan fitur Event API / koneksi aplikasi eksternal di TikFinity Desktop sesuai UI versi yang terinstal. Catat nama menu persis, posisi toggle, dan teks yang ditampilkan. Bila UI menampilkan alamat/port, catat persis dan bandingkan dengan hipotesis `ws://127.0.0.1:21213/`. Bila UI tidak menampilkan alamat, catat itu juga; jangan mengarang.

> Nama menu persis adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai terlihat di PC Sean.

### Langkah 3 — Siapkan Listener Uji

Jalankan listener WebSocket uji paling sederhana (script Node `ws` sekali pakai atau Bridge dalam mode perekaman fixture `TW_RECORD_FIXTURES=1`) yang hanya: connect, mencetak status, dan menyimpan setiap raw message apa adanya beserta waktu terima. Listener uji tidak mem-parse field `data` dan tidak mengambil keputusan gameplay.

### Langkah 4 — Connect ke Event API

Hubungkan listener ke `ws://127.0.0.1:21213/`. Catat: berhasil/gagal, pesan error persis bila gagal, apakah ada pesan pembuka dari server, dan berapa lama sampai open. Bila gagal, periksa berurutan: TikFinity berjalan, Event API aktif, tidak ada aplikasi lain memakai port, firewall lokal tidak memblokir loopback. Jangan mencoba port/path tebakan lain dan menyatakannya solusi; bila alamat hipotesis gagal, catat sebagai temuan dan berhenti untuk evaluasi.

### Langkah 5 — Kirim Event Uji Pertama (Chat)

Mulai sesi LIVE uji, lalu dari akun penonton kirim chat unik yang mudah dikenali, misalnya `TROLLWARS-TEST-CHAT-001`. Catat waktu kirim. Amati apakah listener menerima pesan, dan berapa lama jedanya.

### Langkah 6 — Simpan Raw Payload

Simpan raw message persis seperti diterima ke `bridge/fixtures/raw/` dengan nama berisi tanggal-waktu dan jenis aksi, misalnya `2026-12-26_chat-001.raw.json`. Jangan menyunting isi sebelum disimpan; sanitasi dilakukan pada salinan (§7), bukan pada bukti asli lokal.

### Langkah 7 — Analisis Struktur Aktual

Buka raw payload dan catat: apakah bentuknya `{event, data}`, nilai `event` persis, semua nama field di dalam `data` beserta tipe dan contoh nilainya, field mana yang tampak sebagai identitas user, username, teks, dan timestamp. Tandai setiap kesimpulan sebagai "teramati pada fixture X", bukan fakta umum. Ulangi chat dengan isi berbeda dan pengirim berbeda untuk melihat field mana yang berubah.

### Langkah 8 — Turunkan Schema dari Data Aktual

Susun schema chat dari fixture: field wajib yang selalu ada, field opsional, tipe data. Perbarui dokumen 12 dan Validator/Normalizer berdasarkan schema ini. Field yang hanya muncul sekali belum cukup untuk disebut wajib. Simpan contoh normalized hasil pemetaan ke `bridge/fixtures/normalized/` dan salinan chat ke `bridge/fixtures/chat/`.

### Langkah 9 — Uji Gift

Dari akun penonton, kirim satu gift uji. Simpan raw ke `fixtures/raw/` dan salinan ke `fixtures/gift/`. Catat field apa yang mengidentifikasi gift, pengirim, dan jumlah. **Jangan mencatat harga dari tebakan**; bila payload memuat nilai yang tampak seperti harga/koin, catat nama field dan nilainya apa adanya sebagai teramati, tanpa menyimpulkan mata uangnya. Ulangi dengan gift yang sama dan gift berbeda bila Sean bersedia, untuk melihat field pembeda.

### Langkah 10 — Uji Gift Streak / Repeat

Kirim gift yang sama beruntun dengan cepat (streak) sesuai cara TikTok menyajikannya. Catat: berapa pesan diterima, apakah ada field hitungan/repeat yang berubah, dan apakah ada penanda akhir streak. Perilaku ini `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai langkah ini selesai. Hasilnya menentukan aturan Gift Processor: hitung tiap pesan, gabung streak, atau abaikan duplikat.

### Langkah 11 — Uji Chat Perintah dan Like

Kirim perintah `JOIN`, `!join`, `RED`, `VOTE <username>` sebagai chat biasa; pastikan semuanya tiba sebagai event chat yang sama bentuknya. Kemudian berikan like dalam jumlah terhitung (mis. 10 ketukan) dan catat: berapa pesan like tiba, field jumlahnya, apakah kumulatif atau per batch. Simpan raw like ke `fixtures/like/`. Bila tidak ada event like yang tiba, catat sebagai temuan: like meter 500 tidak dapat dibangun di atas event yang tidak ada, dan desain harus dievaluasi ulang, bukan diarang.

### Langkah 12 — Uji Follow / Share / Subscribe / Room User

Bila memungkinkan dengan akun uji: follow, share LIVE, subscribe (bila fitur tersedia), dan masuk/keluar room sebagai penonton. Simpan raw apa pun yang tiba; catat aksi yang **tidak** menghasilkan pesan. Nama event untuk kategori ini `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai terbukti. Jangan memaksa fitur berbayar hanya demi pengujian tanpa keputusan Sean.

### Langkah 13 — Uji Disconnect

Satu per satu, catat perilaku listener/Bridge: (a) akhiri LIVE, (b) matikan toggle Event API, (c) tutup TikFinity Desktop, (d) putuskan jaringan sesaat bila aman dilakukan. Untuk tiap kasus catat: apakah WebSocket tertutup, kode/alasan penutupan bila ada, pesan terakhir yang diterima, dan status yang ditampilkan Bridge. Simpan catatan koneksi ke `fixtures/connection/`.

### Langkah 14 — Uji Reconnect dan Simpulkan

Nyalakan kembali TikFinity + Event API + LIVE, biarkan Bridge reconnect sendiri dengan backoff, kirim chat uji lagi, dan pastikan event mengalir tanpa restart Bridge. Tulis kesimpulan pengujian: endpoint terbukti/tidak, daftar event terbukti, schema per event, perilaku streak/like, perilaku disconnect/reconnect, versi TikFinity, dan hal yang tetap `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Perbarui dokumen 07/09/12/13 dari kesimpulan ini.

---

## 6. Folder Fixture

```text
bridge/fixtures/
  raw/          # raw payload persis seperti diterima (bukti lokal)
  normalized/   # hasil pemetaan format internal dokumen 12
  chat/         # salinan fixture chat tersanitasi untuk test
  gift/         # salinan fixture gift tersanitasi untuk test
  like/         # salinan fixture like tersanitasi untuk test
  connection/   # catatan connect/disconnect/reconnect, error, versi
```

Aturan:

- Nama file memuat tanggal, jenis aksi, dan nomor urut; tidak memuat username penonton asli bila file akan dibagikan.
- Setiap fixture disertai catatan pendamping (file `.md` atau entri indeks) berisi: aksi yang dilakukan, waktu, versi TikFinity, dan kesimpulan teramati.
- Fixture contoh buatan tangan untuk unit test harus dilabeli `example` dan tidak pernah dicampur dengan fixture hasil perekaman sebagai bukti.
- `raw/` adalah bukti lokal; yang di-commit/dibagikan adalah salinan tersanitasi di folder kategori.

---

## 7. Sanitasi Fixture

Sebelum fixture dibagikan, di-commit, atau dipakai di luar PC Sean:

1. Ganti username dan user id penonton asli dengan nilai samaran konsisten (mis. `user_test_001`, `Penonton Uji 1`), termasuk di dalam teks chat bila menyebut nama.
2. Hapus URL foto profil/avatar dan identifier lain yang dapat menunjuk ke orang nyata, kecuali milik akun uji Sean sendiri dan Sean menyetujui.
3. Hapus token, cookie, atau kredensial bila secara tak terduga muncul di payload — dan catat kemunculannya sebagai temuan keamanan tanpa menyebarkan nilainya.
4. Pertahankan struktur, nama field, tipe data, dan hubungan antar field; sanitasi mengubah nilai identitas, bukan bentuk schema.
5. Periksa ulang file hasil sanitasi dengan membaca penuh sebelum dibagikan.
6. Raw asli yang belum tersanitasi tetap lokal dan tidak di-commit.

---

## 8. Perilaku Reconnect (Spesifikasi Bridge)

Perilaku sisi Bridge dispesifikasikan; perilaku sisi TikFinity saat reconnect adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai langkah 13–14 selesai.

- Bridge (TikFinityConnector, dokumen 09) reconnect otomatis dengan backoff eksponensial + jitter (usulan 1, 2, 4, 8, maks 15 detik).
- Selama putus: status integrasi degraded, Godot diberi tahu lewat pesan status/MATCH_STATE, pertandingan lokal diteruskan, event penonton baru berhenti. Tidak ada event yang direka untuk mengisi kekosongan.
- Sesudah reconnect: Bridge tidak mengasumsikan event selama putus akan dikirim ulang. Bila pengujian membuktikan ada pengiriman ulang, aturan deduplikasi dokumen 12 diperbarui.
- Reconnect berulang yang gagal dalam waktu lama menaikkan level log dan terlihat di Health Monitor; operator memeriksa TikFinity secara manual.
- Menutup Bridge menghentikan retry; tidak ada proses latar yang tertinggal.

---

## 9. Perilaku per Jenis Event dan Status Verifikasi

| Kategori | Nama event | Field `data` | Perilaku yang dispesifikasikan | Status |
|---|---|---|---|---|
| Chat | `chat` teramati komunitas | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Legacy: JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE. Battle Duel 5 Jalur: JOIN/RED/BLUE menempati slot, SERANG (alias TROLL)/TAHAN (alias COUNTER) menyerang/bertahan; chat biasa bukan perintah | Envelope teramati; field menunggu fixture langkah 5–8 |
| Gift | `gift` teramati komunitas | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Tier asli hanya dari mapping config `enabled`+terverifikasi; legacy unknown gift diabaikan+log, battle unknown gift memicu efek generik tier 1 `tomato_rain` `unknown_gift:true` ber-cap (demi uji LIVE); gift tidak menambah skor/KO | Envelope teramati; field menunggu fixture langkah 9 |
| Gift streak/repeat | Sama seperti gift, bentuk pengulangan belum diketahui | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Aturan penggabungan ditentukan sesudah langkah 10; sebelum itu tiap pesan diperlakukan apa adanya tanpa asumsi hitungan | Belum diketahui |
| Like | Belum diketahui | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Like 500 = chaos, reset, cooldown 60 dtk (legacy LIKE_METER/COMMUNITY_CHAOS, battle BATTLE_LIKE) — hanya bila event like terbukti dan cara hitungnya jelas | Belum diketahui; langkah 11 |
| Follow | Belum diketahui | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Legacy: notifikasi cosmetic. Battle: follow = join slot support, penuh = notice antrean — hanya bila event follow terbukti ada | Belum diketahui; langkah 12 |
| Share | Belum diketahui | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Notifikasi cosmetic/community bila terbukti ada | Belum diketahui; langkah 12 |
| Subscribe | `subscribe` teramati komunitas | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Notifikasi community bila terbukti di PC Sean | Envelope teramati; field menunggu fixture |
| Room user (masuk/keluar) | Belum diketahui | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Kehadiran penonton untuk registry bila terbukti ada; tanpa itu registry hanya belajar dari chat/gift | Belum diketahui; langkah 12 |
| Koneksi (hello/heartbeat/akhir sesi) | Belum diketahui | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Bridge tidak menunggu hello/heartbeat TikFinity; status dari WebSocket open/close saja | Belum diketahui; langkah 4, 13 |

Prinsip: fitur inti (join, tim, prank chat, counter, revenge, vote, gift prank) hanya bergantung pada chat dan gift yang teramati. Like meter dan notifikasi follow/share adalah peningkatan yang menunggu bukti; ketiadaannya tidak boleh meruntuhkan permainan.

---

## 10. Validation, Failure, Edge Cases

- Pesan bukan JSON, bukan objek, tanpa `event`/`data`: drop + log + statistik; tidak crash.
- `event` tak dikenal: drop + log; kumpulkan nama event tak dikenal untuk dievaluasi, jangan langsung memprosesnya.
- Banjir event (chat ramai, like massal): rate limiter + queue prioritas dokumen 09; COSMETIC/COMMUNITY dikorbankan sebelum GIFT/PLAYER_COMMAND.
- Pesan sangat besar: batas ukuran wajar di receiver; pesan melebihi batas di-drop + log. Angka batas ditetapkan saat implementasi dari fixture terbesar yang teramati, bukan dikarang.
- TikFinity versi berubah: ulangi langkah 4, 5, 9, 13, 14 sebagai regresi; bandingkan fixture lama dan baru.
- Dua aplikasi connect ke Event API bersamaan (mis. listener uji + Bridge): perilaku TikFinity `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; selama pengujian hanya satu klien yang connect agar hasil bersih.
- LIVE berakhir di tengah pertandingan: event berhenti; Godot menyelesaikan pertandingan lokal; Bridge status degraded sampai sesi berikutnya.

---

## 11. Acceptance Criteria

Integrasi TikFinity dinyatakan terbukti hanya bila semua berikut terpenuhi:

1. Prosedur 14 langkah dijalankan di PC Sean dan catatannya tersimpan di `fixtures/connection/`.
2. Endpoint yang terbukti dicatat persis; bila berbeda dari `ws://127.0.0.1:21213/`, CANONICAL-CONSTANTS dan semua dokumen turunan diperbarui bersama.
3. Fixture raw chat dan gift tersimpan; salinan tersanitasi ada di folder kategori.
4. Schema chat dan gift di dokumen 12 berasal dari fixture, dengan field wajib/opsional yang dibedakan berdasarkan pengamatan berulang.
5. Perilaku gift streak dan like dicatat apa adanya, termasuk bila hasilnya "tidak ada event".
6. Disconnect dan reconnect terbukti: Bridge pulih tanpa restart dan event mengalir lagi.
7. Tidak ada endpoint, field, auth, gift ID, atau harga karangan di kode/config/dokumen.
8. Hal yang belum terbukti tetap berlabel `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.


---

## 12. Status Implementasi Bridge Duel 5 Jalur (28 Desember 2026)

Sean menyetujui Duel 5 Jalur (5v5) lanjut ke penyambungan TikFinity.
Sisi bridge sudah dibangun dan teruji otomatis **tanpa** mengubah status
verifikasi TikFinity: semua yang berlabel UNVERIFIED di dokumen ini
tetap UNVERIFIED sampai fixture asli dari PC Sean membuktikannya.

Yang sudah ada di bridge:

- **Mode battle** (`npm run start:battle` / `--battle`, mode LIVE utama):
  registry Duel 5 Jalur (`bridge/src/battle.js`) — JOIN tanpa tim ke tim
  paling sedikit, preferensi RED/BLUE, 5 main + 5 support per tim, lane
  0–4 urutan slot, join ulang idempoten, SERANG alias TROLL / TAHAN alias
  COUNTER dengan cooldown per pemain 2/5 detik, penonton belum join yang
  mengetik SERANG/TAHAN di-auto-join dulu, follow masuk slot support,
  like 500 = chaos + reset + cooldown 60 detik, gift tier 1–4 =
  `tomato_rain`/`foam`/`sticky_net`/`chaos` dengan `adds_win_score:false`
  selalu. Protokol keluar `BATTLE_PLAYER_JOIN`/`BATTLE_COMMAND`/
  `BATTLE_GIFT`/`BATTLE_LIKE` + `SYSTEM_NOTICE`, envelope tetap
  `protocol_version "1.0"` (dokumen 11 §6.1), snapshot WELCOME/MATCH_STATE
  membawa `battle_players` + `tikfinity_status`. Mode legacy tetap
  default agar perilaku lama tidak berubah.
- **Gift tak dikenal di mode battle** tidak crash dan demi uji LIVE
  memicu efek generik tier 1 `tomato_rain` `unknown_gift:true`, di-cap
  10 detik/pengirim + 3 detik global. Ini **bukan** mapping gift asli:
  tier persis tetap hanya dari `config/gifts.json` yang `enabled` +
  terverifikasi, dan semua entri saat ini masih placeholder
  `UNVERIFIED_GIFT_ID` `enabled:false`.
- **Perekam fixture** (`npm run record`, `--record-fixtures`, atau
  `TW_RECORD_FIXTURES=1`): setiap frame mentah TikFinity direkam ke
  `bridge/fixtures/raw/tikfinity-<timestamp>.private.jsonl`, satu baris
  `{received_at, raw}`, dengan sanitasi rekursif **sebelum** menyentuh
  disk (username/nickname/uniqueId/userId/user_id/id menjadi samaran
  konsisten ber-hash pendek, avatar/profile/token/cookie diredaksi, URL
  dihapus). File `.private.jsonl` ter-gitignore, tidak pernah di-commit.
  Ini menjalankan langkah 3/6 prosedur §5 secara otomatis; sanitasi §7
  sebagian besar sudah terjadi saat perekaman, pemeriksaan ulang sebelum
  dibagikan tetap wajib.
- **Replay fixture** (`npm run replay`,
  `--replay-fixture=<path> [--replay-speed=N]`): memutar file `.jsonl`
  (format perekam atau raw langsung) lewat `normalizeRaw` → pipeline
  yang sama dengan LIVE, jeda antar baris 250 ms/speed, dimainkan saat
  Godot connect. Contoh buatan tangan berlabel example ada di
  `bridge/fixtures/battle-example.jsonl` (baris pertama `{"_example":true,...}`
  dilewati replay) — contoh itu **bukan bukti** schema apa pun.
- **Simulator battle** (`npm run simulate:battle`): 10 JOIN 5 MERAH +
  5 BIRU, follow pendukung, SERANG/TAHAN bergantian, like 500, gift
  simulasi tier 1–4 + gift tak dikenal, jalan saat Godot connect.
- **Normalizer defensif dipertahankan** apa adanya: field `data` yang
  diprobe tetap tebakan best-effort berlabel `unverified_fields:true`,
  event tak dikenal/malformed di-drop + log, tidak crash, tidak
  mengarang identitas user.
- Panduan operasional untuk Sean: `PANDUAN-TIKFINITY.md` (install,
  aktifkan Event API dengan nama menu persis dicatat sebagai UNVERIFIED,
  urutan tes JOIN/SERANG/TAHAN/like/follow/gift, cara mengirim fixture).

Yang **belum** ada / belum terbukti:

- Fixture asli dari PC Sean: **belum**. Endpoint, envelope, nama event,
  nama field, auth, gift ID, perilaku streak/like/follow tetap
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Mapping gift nyata ke tier: belum, menunggu fixture gift.
- Acceptance criteria §11: belum terpenuhi satu pun yang bergantung pada
  PC Sean; gerbang TikFinity di ROADMAP berstatus "bridge siap uji,
  fixture asli belum".
