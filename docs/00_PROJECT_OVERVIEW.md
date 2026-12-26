# 00 — PROJECT OVERVIEW — TROLL WARS

> Dokumen ini adalah pintu masuk seluruh dokumentasi TROLL WARS.
> Nilai kanonis (fase, state, skor, prank, cooldown, port, versi) bersumber
> dari `CANONICAL-CONSTANTS.md`. Jika dokumen ini bertentangan dengan file
> tersebut, dokumen ini yang salah dan wajib diperbaiki.

| Atribut | Nilai |
|---|---|
| Nama proyek | TROLL WARS |
| Jenis | Interactive TikTok LIVE Multiplayer Party Game |
| Genre | Social party / comedy / audience participation / asymmetric social rivalry |
| Format layar | Portrait 9:16, canvas 1080x1920 |
| Engine | Godot 4.4 stable, GDScript, renderer Compatibility |
| Event Bridge | Node.js 24 LTS, library WebSocket `ws`, test runner `node:test` |
| Sumber event LIVE | TikFinity Desktop Event API — `ws://127.0.0.1:21213/` (lihat status verifikasi di §5) |
| Bridge → Godot | `ws://127.0.0.1:8765`, JSON text frame, `protocol_version` `"1.0"` |
| Broadcast | OBS / TikTok LIVE Studio |
| Bahasa dokumen | Bahasa Indonesia; identifier/class/file/API berbahasa Inggris |
| Status proyek saat dokumen ditulis | Dokumentasi awal; belum ada klaim implementasi teruji |

---

## 1. Ringkasan proyek

TROLL WARS adalah game party interaktif yang dimainkan penonton TikTok LIVE
melalui komentar dan gift. Penonton bergabung ke arena sebagai avatar,
memilih lawan pribadi (*personal rival*), saling menjahili dengan prank
komedi absurd, membalas serangan (*counterattack*), menuntut balas dendam
(*revenge*), dan mengumpulkan skor serta reputasi dari ronde ke ronde.

Dua lapis persaingan berjalan bersamaan:

1. **Personal Rivalry (utama).** Setiap pemain punya avatar, username,
   lawan pribadi, riwayat prank yang diterima/dikirim, kesempatan
   counterattack dan revenge, skor pribadi, dan reputasi. Inilah alasan
   utama pemain kembali: "lawan saya belum kalah, saya harus balas."
2. **Team Rivalry (pendukung).** Pemain terbagi ke tim **RED** vs **BLUE**.
   Skor tim, meter dukungan, dan kemenangan tim memberi konteks sosial
   yang lebih besar tanpa menenggelamkan rivalitas pribadi.

Prinsip monetisasi yang tidak boleh dilanggar:

- **Gift membeli intervensi komedi, BUKAN kemenangan.**
- **Join gratis.** Tidak ada biaya untuk masuk arena.
- **Gift tidak otomatis menentukan pemenang.** Gift tidak menambah skor
  kemenangan (lihat komposisi skor di §3).
- **Non-gifter bisa menang.** Pemain yang hanya aktif berkomentar, voting,
  dan melakukan counter yang tepat dapat mengalahkan gifter besar.

Humor berasal dari kondisi avatar dan situasi, bukan dari penghinaan:

- Boleh: kepala membesar, tubuh mengecil, kostum badut, lantai licin,
  hujan tomat, ledakan busa, jaring lengket, angin kencang, gravitasi
  aneh, wajah konyol, tarian konyol, kontrol terbalik.
- Tidak boleh: penghinaan identitas, serangan terhadap atribut sensitif,
  doxxing, perundungan tanpa batas, atau humor yang menargetkan siapa
  pemainnya di dunia nyata, bukan avatarnya di arena.

Tujuan bisnis/produk yang dikejar desain ini, berurutan:

1. Partisipasi (penonton pasif berubah menjadi pemain aktif).
2. Gift, dan khususnya gift berulang dalam satu LIVE.
3. Durasi menonton (penonton bertahan melewati beberapa ronde).
4. Komentar (perintah chat yang terbaca dan terasa berdampak).
5. Persaingan yang terasa personal dan berkelanjutan.
6. Kembali ke LIVE berikutnya (reputasi dan rivalitas yang belum selesai).

---

## 2. Audit awal repositori

Audit ini mencatat keadaan repositori pada saat dokumentasi dimulai.
Ini adalah catatan faktual struktur folder, bukan rencana.

- Repositori **baru dibuat pada 26 Desember 2026**.
- Pada saat audit, isi repositori adalah kerangka folder dan dokumen
  kanonis; belum ada kode game, kode bridge, aset, atau konfigurasi final
  yang dapat diklaim berfungsi.
- Folder tingkat atas yang ada:

```text
troll-wars/
├── assets/        # aset visual/audio (belum terisi saat audit)
├── bridge/        # Node.js Event Bridge
│   └── fixtures/  # contoh payload untuk pengujian normalisasi
│       ├── raw/         # payload mentah apa adanya dari sumber
│       ├── normalized/  # hasil normalisasi yang diharapkan
│       ├── chat/        # fixture event chat
│       ├── gift/        # fixture event gift
│       ├── like/        # fixture event like
│       └── connection/  # fixture event koneksi
├── config/        # file konfigurasi (JSON)
├── docs/          # dokumentasi (dokumen ini dan 31 dokumen lain)
├── game/          # proyek Godot 4.4
└── tests/         # pengujian lintas komponen
```

Catatan audit:

| Aspek | Temuan saat audit | Konsekuensi |
|---|---|---|
| Kode game Godot | Belum ada yang terverifikasi | Semua perilaku game di dokumen ini adalah spesifikasi, bukan deskripsi kode yang sudah berjalan |
| Kode bridge Node.js | Belum ada yang terverifikasi | Protokol di dokumen adalah kontrak yang harus diimplementasikan, bukan hasil pengamatan |
| Fixture TikFinity | Folder tersedia, isi aktual belum direkam | Nama field payload tetap `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture nyata direkam di PC Sean |
| Aset | Belum diasumsikan tersedia | Lihat daftar kebutuhan aset di `06_VISUAL_AND_AUDIO_DIRECTION.md` |
| Konfigurasi | Skema konseptual di dokumen | Nilai final menunggu eksperimen dan tuning |

Aturan turunan audit: **jangan mengklaim sesuatu sudah teruji** hanya
karena tertulis di dokumentasi. Klaim teruji hanya boleh muncul setelah
ada bukti eksperimen (fixture, log, rekaman, atau hasil test) yang dirujuk.

---

## 3. Keputusan desain yang sudah dikunci

Keputusan berikut adalah keputusan tetap proyek. Mengubahnya memerlukan
keputusan eksplisit baru dan pembaruan `CANONICAL-CONSTANTS.md` terlebih
dahulu, baru dokumen turunan.

### 3.1 Struktur ronde

| Fase | Durasi (detik) | Fungsi |
|---|---:|---|
| CHALLENGE | 15 | Tantangan/tema ronde diumumkan; pemain lama ditantang kembali |
| JOIN | 15 | Penonton bergabung dengan perintah `JOIN` (atau memilih `RED`/`BLUE`) |
| TROLL_BATTLE | 45 | Pertarungan prank utama (state `MATCH`) |
| REVENGE | 30 | Korban prank menuntut balas dendam |
| FINAL_CHAOS | 15 | Kekacauan penutup; prank global dan intervensi terbesar |
| RESULT | 10 | Pemenang, skor, dan leaderboard ditampilkan |
| **Total** | **130** | Baseline uji awal |

Durasi di atas adalah **baseline uji**, bukan durasi optimal yang terbukti.
Tuning hanya boleh dilakukan berdasarkan data LIVE nyata (retensi,
partisipasi, gift per ronde), dan setiap perubahan dicatat sebagai
keputusan baru.

### 3.2 Pemain dan tim

- Pemain aktif maksimum **24** di arena, **12 per tim** (RED dan BLUE).
- Antrean/registry penonton tidak terbatas; yang tampil di arena maksimum 24.
- Personal Rivalry adalah lapisan utama; Team Rivalry pendukung.

### 3.3 Skor

| Komponen skor | Bobot |
|---|---:|
| Challenge | 30% |
| Voting | 30% |
| Counter | 25% |
| Activity | 15% |
| **Total** | **100%** |

Gift **tidak** menambah skor kemenangan. Gift memicu intervensi komedi
(prank, transformasi, sabotase, chaos) yang mengubah situasi visual dan
memberi kesempatan interaksi, tetapi poin kemenangan hanya datang dari
empat komponen di atas.

### 3.4 Prank kanonis (12)

`GIANT_HEAD`, `TINY_BODY`, `CLOWN_TRANSFORM`, `SLIPPERY_FLOOR`,
`TOMATO_RAIN`, `FOAM_EXPLOSION`, `STICKY_NET`, `WIND_BLAST`,
`GRAVITY_FLIP`, `FUNNY_FACE`, `SILLY_DANCE`, `REVERSE_CONTROL`.

Spesifikasi lengkap tiap prank ada di `02_GAMEPLAY_SYSTEMS.md`.

### 3.5 Perintah chat kanonis

`JOIN`, `RED`, `BLUE`, `TROLL`, `COUNTER`, `REVENGE`, `VOTE <username>`.

- Case-insensitive (`join`, `Join`, `JOIN` setara).
- Prefix `!` diterima (`!JOIN` setara `JOIN`), tetapi tidak wajib.
- Perintah di luar daftar ini bukan perintah game; komentar biasa tetap
  boleh tampil sebagai aktivitas sosial sesuai aturan UI.

### 3.6 Cooldown dan batas kanonis

| Parameter | Nilai |
|---|---|
| Cooldown join | 5 detik per pemain |
| Cooldown prank | 8 detik per pengirim |
| Window counterattack | 5 detik |
| Revenge | 1x per fase per pemain |
| Cooldown gift tier 1 / 2 / 3 / 4 | 5 / 10 / 20 / 45 detik |
| Like meter | 500 like = Community Chaos (config), reset sesudah trigger, cooldown 60 detik |
| Queue event | Maksimum 500 event, TTL 30 detik |
| Prioritas queue | SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC |
| Target performa awal | 60 FPS, event-to-screen < 500 ms lokal, maks 24 karakter, maks 12 efek aktif bersamaan |

Target performa adalah target awal yang wajib dibuktikan dengan profiling,
bukan hasil pengukuran.

### 3.7 Gift tier

| Tier | Nama | Makna |
|---:|---|---|
| 1 | Small Prank | Prank kecil, cepat, sering |
| 2 | Transformation | Perubahan bentuk/kostum avatar |
| 3 | Major Sabotage | Sabotase besar terhadap target/area |
| 4 | Ultimate Chaos | Kekacauan terbesar, paling jarang |

Detail ekonomi ada di `04_GAME_ECONOMY_AND_MONETIZATION.md`. Gift ID dan
harga gift **tidak dikarang** di dokumentasi; keduanya
`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai data aktual tersedia.

---

## 4. Arsitektur tingkat tinggi

```text
Penonton TikTok LIVE
        │  komentar / gift / like
        ▼
TikTok LIVE ──► TikFinity Desktop ──ws://127.0.0.1:21213/──► Node.js Event Bridge
                                                                 │  normalisasi,
                                                                 │  validasi, queue,
                                                                 │  rate limiting
                                                                 ▼
                                              ws://127.0.0.1:8765 (JSON, protocol_version "1.0")
                                                                 │
                                                                 ▼
                                                          Godot 4.4 Game
                                                          (state machine,
                                                           arena 1080x1920,
                                                           avatar, prank, UI)
                                                                 │
                                                                 ▼
                                                   OBS / TikTok LIVE Studio
                                                                 │
                                                                 ▼
                                                          Penonton TikTok LIVE
```

Pembagian tanggung jawab:

| Komponen | Tanggung jawab | Bukan tanggung jawabnya |
|---|---|---|
| TikFinity Desktop | Menyediakan event LIVE (chat, gift, like, koneksi) | Logika game, skor, rendering |
| Node.js Event Bridge | Koneksi ke TikFinity, normalisasi event, validasi, dedupe, queue prioritas, rate limiting, meneruskan event bersih ke Godot | Rendering, animasi, keputusan visual |
| Godot Game | State machine ronde, arena, avatar, prank, skor tampilan, UI, audio | Parsing payload mentah TikFinity |
| OBS / TikTok LIVE Studio | Menangkap jendela game dan menyiarkannya ke TikTok | Logika apa pun |

Prinsip pemisahan: Godot tidak pernah menerima payload mentah TikFinity.
Semua ketidakpastian format sumber berhenti di bridge. Jika format
TikFinity berubah, yang berubah adalah bridge dan fixture-nya, bukan game.

---

## 5. Tabel riset dan status verifikasi

Tabel ini membedakan apa yang sudah terverifikasi dari sumber resmi,
apa yang hanya teramati dari komunitas, dan apa yang belum diketahui.

| # | Klaim | Status | Dasar / catatan |
|---:|---|---|---|
| 1 | Godot 4.4 menyediakan `WebSocketPeer` dengan `connect_to_url()`, `poll()` tiap `_process`, `get_ready_state()`, `get_packet()`, `send()` text frame | **Verified** | Dokumentasi resmi Godot 4.4 |
| 2 | Node.js 24 adalah LTS (Maintenance LTS) dengan dukungan sampai 30 April 2028 | **Verified** | nodejs.org |
| 3 | Library WebSocket `ws` (npm) dan test runner bawaan `node:test` tersedia untuk Node 24 | **Verified** | Dokumentasi npm / Node.js; pilihan proyek |
| 4 | TikFinity Desktop Event API dapat dihubungi di `ws://127.0.0.1:21213/` | **Community-verified, officially UNVERIFIED** | Teramati konsisten di banyak proyek komunitas (Des 2026); dokumentasi resmi TikFinity tidak mendokumentasikan alamat ini. `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` di PC Sean |
| 5 | Payload TikFinity berbentuk JSON `{event: string, data: object}` dengan event contoh `chat`, `gift`, `subscribe` | **Community-observed, field UNVERIFIED** | Bentuk luar teramati komunitas; nama field di dalam `data` adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture aktual direkam |
| 6 | Gift ID, nama gift, dan harga gift TikTok yang akan dipetakan ke tier 1–4 | **UNVERIFIED** | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; jangan mengarang ID/harga |
| 7 | Durasi fase total 130 detik adalah durasi optimal | **Tidak diklaim** | Baseline uji awal; optimalitas hanya bisa dibuktikan data LIVE |
| 8 | Target 60 FPS dan event-to-screen < 500 ms tercapai di PC Sean | **Tidak diklaim** | Target awal; wajib profiling di perangkat target |
| 9 | OBS / TikTok LIVE Studio dapat menangkap jendela Godot 1080x1920 portrait | **Asumsi wajar, belum diuji di setup Sean** | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` pada setup broadcast aktual |

Konsekuensi praktis dari baris 4–6: pekerjaan pertama yang membuka
ketidakpastian terbesar adalah **eksperimen koneksi TikFinity di PC Sean**
dan perekaman fixture mentah ke `bridge/fixtures/raw/`. Selama fixture
belum ada, semua field payload di dokumen mana pun harus diperlakukan
sebagai placeholder konseptual, bukan fakta.

---

## 6. Fakta, keputusan, asumsi, risiko

Empat kategori ini tidak boleh dicampur dalam dokumen mana pun.

### 6.1 Fakta (terverifikasi)

- Godot 4.4 `WebSocketPeer` API sebagaimana baris 1 tabel §5.
- Node.js 24 LTS sampai 30 April 2028 sebagaimana baris 2 tabel §5.
- Repositori dibuat 26 Desember 2026 dengan struktur folder §2.
- Canvas portrait 1080x1920 adalah format target broadcast proyek.

### 6.2 Keputusan (dipilih proyek, dapat diubah dengan keputusan baru)

- Personal Rivalry utama, Team Rivalry (RED vs BLUE) pendukung.
- Gift membeli intervensi komedi, bukan kemenangan; join gratis;
  non-gifter bisa menang.
- Fase dan durasi baseline 15/15/45/30/15/10 = 130 detik.
- Maksimum 24 pemain aktif, 12 per tim.
- Komposisi skor 30/30/25/15; gift tidak menambah skor kemenangan.
- 12 prank kanonis; 7 perintah chat kanonis; cooldown kanonis (§3.6).
- Bridge memisahkan Godot dari payload mentah TikFinity.
- Humor dari kondisi avatar/situasi, bukan penghinaan identitas.

### 6.3 Asumsi (dilabeli, harus diuji)

- **Asumsi A1:** TikFinity di PC Sean benar-benar membuka
  `ws://127.0.0.1:21213/`. `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- **Asumsi A2:** Payload berbentuk `{event, data}` dengan field yang
  cukup untuk mengidentifikasi pengirim, isi chat, dan gift.
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- **Asumsi A3:** Penonton memahami perintah satu kata (`JOIN`, `TROLL`,
  dst.) tanpa tutorial panjang, dibantu UI yang selalu menampilkan
  perintah yang sedang berlaku.
- **Asumsi A4:** 24 avatar stylized 3D low-poly/cartoon dapat dirender
  60 FPS di PC Sean bersamaan dengan OBS. Wajib profiling.
- **Asumsi A5:** Ronde 130 detik cukup pendek untuk mempertahankan
  penonton kasual dan cukup panjang untuk membangun rivalitas.
  Hanya data LIVE yang dapat membuktikan/menolak asumsi ini.
- **Asumsi A6:** Username penonton cukup stabil selama satu sesi LIVE
  untuk dijadikan identitas pemain sesi tersebut. Ketahanan identitas
  lintas sesi adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

### 6.4 Risiko utama

| Risiko | Dampak | Mitigasi di desain |
|---|---|---|
| Alamat/format TikFinity berbeda dari pengamatan komunitas | Event tidak masuk; game tidak bisa dimainkan | Eksperimen fixture paling awal; bridge mengisolasi perubahan format |
| Spam perintah/gift membanjiri arena | Layar tidak terbaca, FPS turun, pemain frustrasi | Queue maks 500, TTL 30 detik, prioritas, cooldown per pengirim, maks 12 efek aktif |
| Gift terasa pay-to-win | Non-gifter pergi; kepercayaan rusak | Gift tidak menambah skor; counter/revenge gratis; voting dan activity berbobot besar |
| Humor meluncur jadi perundungan | Laporan, penonton tidak nyaman, risiko platform | Prank hanya mengubah avatar/situasi; anti target berulang; batas durasi efek |
| Satu pemain ditarget terus-menerus | Pemain keluar, reputasi buruk | Aturan anti target berulang dan revenge (lihat `01` dan `02`) |
| Disconnect di tengah ronde | Ronde macet atau skor tidak adil | State `RECONNECTING`, timer tunggal, aturan pembatalan/penyelesaian ronde (`03`) |
| Performa di bawah target saat OBS berjalan | Siaran patah-patah | Renderer Compatibility, low-poly, batas efek, profiling sebelum LIVE publik |
| Username tidak unik/berubah | Rivalitas dan skor tertukar | Identitas sesi berbasis ID ter-normalisasi dari bridge; detail di dokumen player/session |

---

## 7. Cara membaca dokumentasi

Urutan baca yang disarankan menurut peran:

| Peran | Urutan baca |
|---|---|
| Pemilik proyek / pengambil keputusan | `00` → `01` → `04` → `27` (roadmap) → `30` (decision log) |
| Desainer gameplay | `00` → `01` → `02` → `03` → `04` → `15` |
| Desainer UI/visual/audio | `01` → `05` → `06` → `02` (katalog prank) |
| Programmer Godot | `03` → `08` → `11` → `02` → `05` → `23` |
| Programmer bridge | `09` → `10` → `11` → `12` → `13` → `16` → `17` |
| QA / penguji | `24` → `29` → `02` (acceptance criteria tiap sistem) |
| Agent coding | `28` terlebih dahulu, lalu dokumen sistem yang dikerjakan, selalu dengan `CANONICAL-CONSTANTS.md` terbuka |

Konvensi penulisan di seluruh dokumentasi:

1. Bahasa Indonesia untuk penjelasan; identifier, nama class, nama file,
   nama event, dan nama state berbahasa Inggris (`TROLL_BATTLE`,
   `GIANT_HEAD`, `RECONNECTING`).
2. Setiap asumsi dilabeli kata **Asumsi**. Setiap hal belum terverifikasi
   ditulis persis: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
3. Setiap sistem dispesifikasikan dengan pola yang sama: purpose,
   responsibilities, inputs, outputs, internal state, data structure,
   processing flow, validation, failure cases, edge cases, dan
   acceptance criteria. Pola ini membuat dokumen dapat langsung
   diterjemahkan menjadi tugas implementasi dan kasus uji.
4. Angka kanonis tidak boleh ditulis ulang dengan nilai berbeda. Jika
   sebuah dokumen membutuhkan nilai baru, nilai itu harus masuk
   `CANONICAL-CONSTANTS.md` dulu atau dilabeli sebagai usulan tuning.
5. Contoh konkret wajib menyertai aturan abstrak (mis. contoh urutan
   perintah chat, contoh alur gift), agar aturan dapat diuji terhadap
   contohnya.

---

## 8. Indeks 32 dokumen

Dokumentasi proyek terdiri dari 32 dokumen bernomor `00`–`31`, ditambah
`README.md` sebagai ringkasan repositori, `CANONICAL-CONSTANTS.md` sebagai
sumber kebenaran nilai, `PROGRESS.md` sebagai pelacak status, dan laporan
penyelesaian dokumentasi. Status tiap dokumen dilacak di `PROGRESS.md`;
indeks di bawah adalah peta isi, bukan klaim status selesai.

| No | Dokumen | Isi pokok |
|---:|---|---|
| 00 | `00_PROJECT_OVERVIEW.md` | Gambaran proyek, audit awal, verifikasi riset, indeks (dokumen ini) |
| 01 | `01_GAME_DESIGN_DOCUMENT.md` | Premis, core loop, aturan lengkap, pengalaman pemain |
| 02 | `02_GAMEPLAY_SYSTEMS.md` | Join, rival matching, 12 prank, counterattack, revenge, team, community event |
| 03 | `03_GAME_FLOW_AND_STATE_MACHINE.md` | State machine, transisi, timer tunggal, event per state |
| 04 | `04_GAME_ECONOMY_AND_MONETIZATION.md` | Gift tier 1–4, mapping, monetisasi tanpa pay-to-win |
| 05 | `05_UI_UX_SPECIFICATION.md` | Layout portrait 1080x1920, 13 komponen UI |
| 06 | `06_VISUAL_AND_AUDIO_DIRECTION.md` | Arah visual stylized 3D, animasi, VFX, audio, standar aset |
| 07 | `07_TECHNICAL_ARCHITECTURE.md` | Arsitektur komponen dan batas tanggung jawab |
| 08 | `08_GODOT_ENGINE_SPECIFICATION.md` | Spesifikasi implementasi Godot 4.4 |
| 09 | `09_NODEJS_EVENT_BRIDGE.md` | Spesifikasi Node.js Event Bridge |
| 10 | `10_TIKFINITY_INTEGRATION.md` | Integrasi TikFinity dan eksperimen validasi |
| 11 | `11_WEBSOCKET_PROTOCOL.md` | Protokol bridge ↔ Godot (`ws://127.0.0.1:8765`, versi `1.0`) |
| 12 | `12_EVENT_NORMALIZATION.md` | Normalisasi event mentah menjadi event bersih |
| 13 | `13_GIFT_MAPPING_SYSTEM.md` | Pemetaan gift ke tier dan prank |
| 14 | `14_PLAYER_AND_SESSION_MANAGEMENT.md` | Identitas pemain, sesi, reconnect |
| 15 | `15_SCORING_AND_LEADERBOARD.md` | Skor 30/30/25/15 dan leaderboard |
| 16 | `16_QUEUE_AND_RATE_LIMITING.md` | Queue 500/TTL 30 detik, prioritas, rate limiting |
| 17 | `17_ERROR_HANDLING_AND_RECOVERY.md` | Penanganan error dan pemulihan |
| 18 | `18_CONFIGURATION_AND_ENVIRONMENT.md` | Konfigurasi dan environment |
| 19 | `19_PROJECT_FOLDER_STRUCTURE.md` | Struktur folder proyek |
| 20 | `20_DATABASE_AND_DATA_MODELS.md` | Model data dan penyimpanan |
| 21 | `21_LOGGING_AND_ANALYTICS.md` | Logging dan analitik |
| 22 | `22_SECURITY_AND_ABUSE_PREVENTION.md` | Keamanan dan pencegahan penyalahgunaan |
| 23 | `23_PERFORMANCE_REQUIREMENTS.md` | Kebutuhan dan target performa |
| 24 | `24_TESTING_AND_QA.md` | Pengujian dan QA |
| 25 | `25_BUILD_AND_DEPLOYMENT.md` | Build dan deployment |
| 26 | `26_TROUBLESHOOTING.md` | Pemecahan masalah operasional |
| 27 | `27_IMPLEMENTATION_ROADMAP.md` | Roadmap implementasi |
| 28 | `28_CODING_AGENT_INSTRUCTIONS.md` | Instruksi untuk agent coding |
| 29 | `29_ACCEPTANCE_CRITERIA.md` | Kriteria penerimaan keseluruhan |
| 30 | `30_DECISION_LOG.md` | Catatan keputusan |
| 31 | `31_GLOSSARY.md` | Glosarium istilah |

Dokumen kelompok DESAIN adalah `00`–`06`. Dokumen lain ditulis kelompok
terpisah; indeks ini tidak menjamin isi dokumen di luar kelompok DESAIN,
tetapi nilai kanonis di dalamnya tetap wajib sama.

---

## 9. Definisi selesai untuk tahap dokumentasi

Tahap dokumentasi dianggap selesai bila:

1. Ke-32 dokumen ada dan saling merujuk tanpa kontradiksi nilai kanonis.
2. Setiap hal `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` tercatat
   sebagai eksperimen yang harus dilakukan, bukan disembunyikan.
3. Setiap sistem punya acceptance criteria yang dapat diuji.
4. `PROGRESS.md` mencerminkan status akhir tiap dokumen.
5. Tidak ada gift ID, harga gift, atau field payload TikFinity yang
   dikarang.

Dokumentasi selesai **tidak** berarti game selesai atau teruji. Itu hanya
berarti implementasi dapat dimulai tanpa menebak keputusan desain dasar.

---

## 10. Acceptance criteria dokumen ini

- [ ] Pembaca baru dapat menjelaskan premis, dua lapis rivalitas, dan
      prinsip gift-bukan-kemenangan setelah membaca §1.
- [ ] Audit awal §2 cocok dengan struktur folder aktual repositori.
- [ ] Tabel verifikasi §5 tidak mengklaim TikFinity terverifikasi resmi.
- [ ] Semua angka di dokumen ini sama dengan `CANONICAL-CONSTANTS.md`.
- [ ] Indeks §8 memuat tepat 32 dokumen bernomor `00`–`31`.
