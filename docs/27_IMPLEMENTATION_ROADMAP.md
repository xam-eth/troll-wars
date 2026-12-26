# 27 — IMPLEMENTATION ROADMAP — TROLL WARS

> Sumber nilai kanonis: `CANONICAL-CONSTANTS.md`. Konflik nilai = dokumen ini yang salah.
> Status saat dokumen ditulis: **dokumentasi selesai disusun, implementasi belum dimulai**. Tidak ada klaim teruji di dokumen ini.
> Label wajib untuk hal belum terverifikasi: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

## 1. Prinsip roadmap

1. **Gerbang fase (phase gate) mengikat.** Jangan lanjut ke fase berikutnya sebelum acceptance criteria fase sebelumnya terpenuhi dan dibuktikan dengan hasil tes yang bisa diulang. "Sudah kelihatan jalan" bukan bukti.
2. **Satu risiko terbesar dibuktikan paling awal.** Risiko terbesar proyek ini bukan gameplay, melainkan apakah TikFinity Desktop di PC Sean benar-benar membuka Event API di `ws://127.0.0.1:21213/` dan apa bentuk payload-nya. Karena itu validasi itu adalah tugas pertama, sebelum menulis gameplay apa pun.
3. **Game harus bisa jalan tanpa TikTok.** Setiap fase gameplay wajib bisa didemokan dengan event simulasi (fixture / perintah debug lokal). Integrasi TikTok adalah lapisan di atas, bukan syarat game hidup.
4. **Nilai kanonis tidak dinegosiasikan di tengah jalan.** Godot 4.4 stable + GDScript + renderer Compatibility; Node.js 24 LTS; bridge→Godot `ws://127.0.0.1:8765`, JSON text frame, `protocol_version: "1.0"`; fase 15/15/45/30/15/10 detik (total 130); maks 24 pemain aktif (12 per tim); bobot skor Challenge 30% / Voting 30% / Counter 25% / Activity 15%; gift tidak menambah skor kemenangan.
5. **Setiap fase menghasilkan sesuatu yang bisa dijalankan dan dites**, bukan hanya kode. Fase yang tidak bisa didemokan dianggap belum selesai.

## 2. FIRST TASK (tugas pertama, eksplisit)

Sebelum tugas lain apa pun, kerjakan dua hal ini berurutan:

### FIRST TASK A — Validasi TikFinity fixture di PC Sean

- Di PC Sean: jalankan TikFinity Desktop, masuk LIVE test (akun uji / LIVE privat bila tersedia), lalu dari script Node.js 24 LTS kecil coba konek ke `ws://127.0.0.1:21213/`.
- Rekam mentah (raw) setiap pesan yang masuk ke file fixture di `bridge/fixtures/raw/` — tanpa mengubah, tanpa menebak nama field.
- Picu minimal: satu pesan chat, satu gift (gift termurah yang tersedia saat itu; **jangan mengarang gift ID atau harga** — catat apa adanya dari payload), satu like, satu follow/share bila memungkinkan.
- Catat: apakah koneksi diterima, format pesan (teramati komunitas: JSON `{event: string, data: object}` — `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` untuk PC Sean), nama event persis, nama field di dalam `data` persis.
- Hasil tugas ini menentukan apakah dokumen 10, 12, 13 perlu direvisi. Sampai tugas ini selesai, seluruh pemetaan field TikFinity berstatus `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

### FIRST TASK B — Skeleton bridge + Godot handshake

- Bridge Node.js 24 LTS minimal: server WebSocket (`ws`) di `ws://127.0.0.1:8765`, menerima satu klien Godot, mengirim pesan `HELLO`/`WELCOME` JSON dengan `protocol_version: "1.0"`, menerima `PING`, membalas `PONG` (heartbeat).
- Proyek Godot 4.4 minimal (renderer Compatibility, canvas 1080x1920, stretch `canvas_items`, aspect `keep`): `WebSocketPeer.connect_to_url("ws://127.0.0.1:8765")`, `poll()` tiap `_process`, baca `get_ready_state()`, `get_packet()`, kirim dengan `send()` text frame.
- Layar Godot menampilkan status koneksi (CONNECTING / CONNECTED / DISCONNECTED) dan log pesan terakhir.
- Selesai bila: bridge dan Godot bisa start dalam urutan mana pun, handshake berhasil, putus-sambung kabel jaringan lokal (matikan bridge, nyalakan lagi) membuat Godot reconnect otomatis tanpa restart manual.

Baru setelah FIRST TASK A dan B terbukti, Phase 1 dimulai. Bila FIRST TASK A gagal (endpoint tidak ada / payload berbeda jauh), berhenti dan perbarui decision log (dokumen 30) sebelum menulis kode lanjutan.

## 3. Ringkasan fase

| Fase | Nama | Hasil akhir fase |
|---|---|---|
| 0 | Environment Validation | TikFinity terbukti/tidak terbukti di PC Sean; fixture raw terekam; toolchain terpasang |
| 1 | Technical Foundation | Skeleton bridge + Godot, protocol 1.0, config loader, logging, state machine kosong |
| 2 | Core Game | Arena portrait, avatar, registry pemain, tim RED/BLUE, fase match otomatis |
| 3 | Gameplay | 12 prank, counter, revenge, voting, skor 30/30/25/15, leaderboard, result, reset |
| 4 | TikTok Integration | Event nyata TikFinity → normalisasi → queue → game; dedup; rate limiting |
| 5 | UI/Effects | UI final, efek prank, audio, safe area, polish visual portrait |
| 6 | Testing | Tes otomatis + soak test + simulasi beban event + LIVE test terkendali |
| 7 | Production | Build rilis, OBS/TikTok LIVE Studio, runbook operasional, pemantauan |

---

## Phase 0 — Environment Validation

### Objective
Membuktikan lingkungan nyata sebelum menulis kode produksi: TikFinity di PC Sean, Godot 4.4, Node.js 24 LTS, dan jalur broadcast portrait.

### Prerequisites
- PC Sean dengan TikFinity Desktop terpasang dan akun TikTok yang bisa LIVE (atau LIVE test).
- Akses internet untuk unduh Godot 4.4 stable dan Node.js 24 LTS.
- Dokumen 10 (TikFinity), 07 (arsitektur), dan `CANONICAL-CONSTANTS.md` sudah dibaca.

### Tasks
1. Pasang Godot 4.4 stable; catat versi persis dari `godot --version` ke laporan fase.
2. Pasang Node.js 24 LTS; catat `node --version` dan `npm --version`.
3. Jalankan FIRST TASK A: koneksi uji ke `ws://127.0.0.1:21213/`, rekam fixture raw chat/gift/like/follow.
4. Periksa apakah TikFinity punya pengaturan Event API yang harus diaktifkan manual; catat langkah persisnya (screenshot/catatan) bila ada.
5. Uji perilaku saat TikFinity ditutup di tengah koneksi: apakah socket tertutup bersih, error apa yang muncul.
6. Uji reconnect ke TikFinity setelah TikFinity direstart.
7. Buat proyek Godot kosong 1080x1920 portrait, stretch `canvas_items`, aspect `keep`, renderer Compatibility; tampilkan di OBS / TikTok LIVE Studio sebagai sumber; pastikan tidak terpotong dan tidak gepeng.
8. Tulis laporan validasi: mana yang terbukti, mana yang masih `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, lampirkan fixture.

### Files to create
- `bridge/fixtures/raw/*.json` (rekaman mentah, satu file per sesi/jenis event)
- `docs/validation/PHASE0-VALIDATION-REPORT.md` (atau lampiran di decision log)
- `game/project.godot` (proyek kosong portrait)
- `bridge/package.json` (script uji koneksi saja pada fase ini)

### Dependencies
Tidak ada fase sebelumnya. Bergantung pada ketersediaan PC Sean + TikFinity + kemampuan LIVE test.

### Implementation order
Tugas 1–2 (toolchain) → 3–6 (TikFinity) → 7 (broadcast) → 8 (laporan). Tugas 3 adalah gerbang: bila gagal total, jangan lanjut ke Phase 1 sebelum decision log diperbarui dengan alternatif (mis. sumber event lain).

### Test cases
- TC-0.1: Script uji konek ke `ws://127.0.0.1:21213/` saat TikFinity berjalan → koneksi terbuka atau error tercatat persis.
- TC-0.2: Kirim chat di LIVE test → minimal satu pesan JSON diterima dan terekam raw.
- TC-0.3: Kirim gift di LIVE test → pesan gift diterima; field apa adanya dicatat, tidak ditebak.
- TC-0.4: Tutup TikFinity → script uji mendeteksi putus tanpa crash.
- TC-0.5: Buka lagi TikFinity → script uji bisa reconnect.
- TC-0.6: Scene Godot kosong tampil penuh 1080x1920 di OBS/TikTok LIVE Studio tanpa crop.

### Expected result
Fakta terukur tentang endpoint dan payload TikFinity di PC Sean menggantikan status komunitas. Toolchain terkunci versinya.

### Acceptance criteria
- [ ] Versi Godot 4.4.x dan Node 24.x tercatat.
- [ ] Fixture raw chat dan gift tersimpan (atau kegagalan koneksi terbukti dan tercatat dengan error persis).
- [ ] Laporan validasi menyatakan status tiap asumsi: terbukti / masih `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- [ ] Canvas portrait tampil benar di aplikasi broadcast.

### Common failures
- TikFinity belum login / belum LIVE sehingga Event API belum membuka port → pastikan LIVE test aktif dulu.
- Firewall Windows memblokir koneksi localhost antarproses → izinkan aplikasi terkait; catat aturannya.
- Port 21213 dipakai aplikasi lain → periksa dengan `netstat -ano | findstr 21213` (Windows).
- Payload ternyata bukan `{event, data}` → jangan paksa; rekam apa adanya, revisi dokumen 10/12.
- Godot terpasang versi 4.3/4.5 → pasang 4.4 stable persis; beda minor bisa beda perilaku `WebSocketPeer`.

---

## Phase 1 — Technical Foundation

### Objective
Fondasi teknis yang dipakai semua fase berikutnya: protocol bridge↔Godot 1.0, config loader, logging, state machine kerangka, dan harness tes.

### Prerequisites
- Phase 0 acceptance terpenuhi.
- Dokumen 07, 08, 09, 11, 18, 19 dibaca.

### Tasks
1. Struktur folder sesuai dokumen 19 (`game/`, `bridge/`, `config/`, `tests/`, `assets/`, `docs/`).
2. FIRST TASK B: skeleton bridge (`ws`, port 8765) + klien Godot `WebSocketPeer` + handshake `protocol_version: "1.0"` + heartbeat PING/PONG.
3. Definisikan skema pesan protocol 1.0 (dokumen 11) sebagai validator di bridge dan parser defensif di Godot: pesan tak dikenal diabaikan + dilog, tidak crash.
4. Config loader: bridge dan Godot membaca `config/*.json` (gifts, pranks, game_rules, cooldowns, teams, performance); nilai tidak valid → error jelas saat startup, bukan diam-diam memakai default karangan.
5. Logging terstruktur kedua sisi (timestamp, level, sumber, event id bila ada) ke file + konsol; rotasi sederhana.
6. State machine kerangka di Godot dengan state kanonis: BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR; transisi hanya lewat satu pintu (satu fungsi/kelas pengelola state).
7. Reconnect otomatis Godot↔bridge dengan backoff; status koneksi tampil di layar debug.
8. Harness tes: `node:test` untuk bridge; tes scene/script Godot headless untuk logika murni (state machine, parser).
9. Event simulasi lokal: perintah debug di bridge untuk menyuntik event palsu (JOIN, prank, gift) tanpa TikTok.

### Files to create
- `bridge/src/index.js`, `bridge/src/server.js`, `bridge/src/protocol.js`, `bridge/src/config.js`, `bridge/src/logger.js`
- `game/project.godot`, `game/scripts/main.gd`, `game/scripts/network/bridge_client.gd`, `game/scripts/core/state_machine.gd`, `game/scripts/core/config_loader.gd`, `game/scripts/core/logger.gd`
- `config/*.json` (enam file contoh kanonis)
- `tests/bridge/*.test.js`, `tests/game/*`

### Dependencies
Phase 0. Library `ws` dari npm. Tidak bergantung pada TikFinity untuk fase ini (simulasi cukup).

### Implementation order
Tugas 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9. Handshake dulu, baru skema; logging sebelum state machine agar transisi bisa dilacak.

### Test cases
- TC-1.1: Start bridge lalu Godot → handshake sukses, status CONNECTED.
- TC-1.2: Start Godot dulu, bridge menyusul → Godot reconnect dan handshake sukses tanpa restart.
- TC-1.3: Matikan bridge di tengah → Godot masuk RECONNECTING, tidak crash; nyalakan bridge → kembali CONNECTED.
- TC-1.4: Kirim pesan JSON rusak / `protocol_version` salah → ditolak + dilog, koneksi tetap hidup atau ditutup terkendali sesuai dokumen 11.
- TC-1.5: Config rusak (JSON invalid / nilai di luar rentang) → startup gagal dengan pesan yang menunjuk file dan field.
- TC-1.6: Transisi state ilegal (mis. IDLE → RESULT) ditolak dan dilog.
- TC-1.7: Heartbeat berhenti (bridge dibekukan) → Godot mendeteksi timeout dan masuk RECONNECTING.

### Expected result
Dua proses bisa hidup-mati dalam urutan apa pun dan selalu bertemu kembali; fondasi siap menerima gameplay.

### Acceptance criteria
- [ ] Handshake protocol 1.0 terbukti dua arah urutan start.
- [ ] Reconnect otomatis terbukti (TC-1.2, TC-1.3, TC-1.7).
- [ ] Config enam file terbaca dan tervalidasi.
- [ ] Tes `node:test` lulus; tes state machine lulus.
- [ ] Tidak ada logika gameplay di fase ini (sengaja).

### Common failures
- `WebSocketPeer.poll()` lupa dipanggil tiap `_process` → pesan tidak pernah tiba.
- Mengirim binary frame padahal protocol JSON text frame → parser gagal; pastikan text.
- Port 8765 bentrok aplikasi lain → error bind harus jelas, bukan hang.
- Godot membaca config dengan path relatif yang salah saat diekspor → uji path di build ekspor sejak fase ini.
- Backoff reconnect terlalu agresif membanjiri log → batasi dan log ringkas.

---

## Phase 2 — Core Game

### Objective
Arena portrait hidup dengan pemain: registry, tim RED/BLUE, avatar bernama, dan siklus fase match berjalan otomatis memakai event simulasi.

### Prerequisites
- Phase 1 acceptance terpenuhi.
- Dokumen 01, 02, 03, 05, 14 dibaca.

### Tasks
1. Scene arena portrait 1080x1920: area tim RED, area tim BLUE, zona tengah, safe area untuk UI TikTok (dokumen 05).
2. Player registry di Godot (dan cermin ringkas di bridge bila perlu): username, tim, status aktif/antre, waktu join; tanpa database (keputusan MVP, dokumen 30).
3. Perintah simulasi JOIN: pemain masuk, ditempatkan ke tim yang lebih sedikit (atau sesuai perintah RED/BLUE), maks 24 aktif (12 per tim), sisanya antre di registry.
4. Avatar placeholder berlabel username yang terbaca di 1080x1920; minimal 2 avatar tampil bersamaan terbukti.
5. Siklus fase otomatis dengan timer kanonis: CHALLENGE 15 → JOIN 15 → MATCH (TROLL_BATTLE) 45 → REVENGE 30 → FINAL_CHAOS 15 → RESULT 10 → kembali IDLE/CHALLENGE; total 130 detik.
6. Aturan join per fase (mis. join utama di fase JOIN; join terlambat masuk antrean match berikutnya) sesuai dokumen 03.
7. Cooldown join 5 detik/pemain diterapkan di titik masuk event.
8. Reset match: pemain, skor sementara, efek dibersihkan; match berikutnya mulai bersih tanpa restart aplikasi.
9. Layar IDLE/attract saat belum ada pemain, dengan ajakan JOIN yang jelas.

### Files to create
- `game/scenes/arena.tscn`, `game/scenes/player_avatar.tscn`
- `game/scripts/core/player_registry.gd`, `game/scripts/core/match_controller.gd`, `game/scripts/core/phase_timer.gd`
- `game/scripts/ui/arena_ui.gd`, `game/scripts/ui/phase_banner.gd`

### Dependencies
Phase 1 (state machine, config, simulasi event). Config `teams.json`, `game_rules.json`, `cooldowns.json`.

### Implementation order
Tugas 1 → 4 (avatar) → 2 → 3 → 5 → 6 → 7 → 8 → 9. Registry sebelum fase agar fase punya data nyata.

### Test cases
- TC-2.1: Suntik 2 JOIN simulasi → 2 avatar tampil dengan username benar, tim berlawanan/terbagi seimbang.
- TC-2.2: Suntik 30 JOIN → tepat 24 aktif (12 RED, 12 BLUE), 6 antre; tidak ada avatar ke-25 di arena.
- TC-2.3: JOIN berulang dari username sama dalam 5 detik → ditolak cooldown, tidak ada avatar ganda.
- TC-2.4: Biarkan siklus berjalan → urutan dan durasi fase sesuai 15/15/45/30/15/10 (toleransi ±1 detik).
- TC-2.5: Selesai RESULT → reset otomatis, match baru bisa dimulai tanpa restart.
- TC-2.6: Pemain antre naik mengisi slot kosong pada match berikutnya.

### Expected result
Match kosong (tanpa prank/gift) bisa berputar sendiri terus-menerus dengan pemain simulasi.

### Acceptance criteria
- [ ] Arena portrait benar di OBS/TikTok LIVE Studio.
- [ ] Batas 24 aktif / 12 per tim terbukti.
- [ ] Siklus 130 detik otomatis terbukti minimal 2 putaran berturut-turut.
- [ ] Reset bersih terbukti (tidak ada sisa pemain/efek match sebelumnya).

### Common failures
- Username panjang merusak layout → potong/ellipsis dengan aturan jelas, uji username ekstrem.
- Timer fase memakai waktu frame yang melayang saat FPS turun → pakai akumulasi delta / jam monotonik.
- Avatar menumpuk di satu titik → slot posisi per tim yang deterministik.
- State MATCH vs nama fase TROLL_BATTLE tertukar → ingat pemetaan kanonis: state MATCH = fase TROLL_BATTLE.

---

## Phase 3 — Gameplay

### Objective
Seluruh loop permainan: 12 prank, counter, revenge, voting, skor berbobot, leaderboard, hasil akhir — masih dengan event simulasi.

### Prerequisites
- Phase 2 acceptance terpenuhi.
- Dokumen 02, 04, 13, 15 dibaca. Config `pranks.json`, `gifts.json` tersedia.

### Tasks
1. Sistem prank generik: prank didefinisikan data (`config/pranks.json`), bukan hardcode per prank; efek visual placeholder per prank.
2. Implementasikan 12 prank kanonis: GIANT_HEAD, TINY_BODY, CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET, WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL — masing-masing durasi, cooldown, prioritas, aturan stack sesuai config.
3. Perintah chat (simulasi): JOIN, RED, BLUE, TROLL, COUNTER, REVENGE, VOTE <username>; case-insensitive, prefix `!` diterima, tanpa prefix wajib.
4. Counterattack: jendela counter 5 detik sesudah prank kena; counter berhasil membalik/mengurangi efek dan memberi poin Counter.
5. Revenge: fase REVENGE 30 detik; pemain yang kena prank bisa membalas; maks 1x per fase per pemain.
6. Voting: VOTE <username> selama fase yang ditentukan; satu suara aktif per penonton (ganti suara menggantikan, bukan menambah).
7. Skor: Challenge 30%, Voting 30%, Counter 25%, Activity 15%; gift tidak menambah skor kemenangan — ditegakkan di kode dan tes.
8. Gift simulasi tier 1–4 (Small Prank, Transformation, Major Sabotage, Ultimate Chaos) memicu intervensi komedi sesuai mapping config; cooldown tier 5/10/20/45 detik.
9. Cooldown prank 8 detik/pengirim; maks 12 efek aktif bersamaan (kelebihan antre/dibuang sesuai prioritas queue).
10. Leaderboard personal + skor tim; layar RESULT mengumumkan pemenang personal dan tim.
11. Like meter simulasi: 500 like = Community Chaos, reset sesudah trigger, cooldown 60 detik.
12. Personal Rivalry sebagai poros: pasangan rival ditampilkan, riwayat prank antar-rival memengaruhi narasi UI (tanpa mengubah bobot skor kanonis).

### Files to create
- `game/scripts/gameplay/prank_system.gd`, `game/scripts/gameplay/prank_effect.gd`
- `game/scripts/gameplay/scoring.gd`, `game/scripts/gameplay/voting.gd`, `game/scripts/gameplay/revenge.gd`
- `game/scripts/ui/leaderboard.gd`, `game/scripts/ui/result_screen.gd`
- `tests/game/scoring_test.*`, `tests/game/prank_test.*`

### Dependencies
Phase 2. Config pranks/gifts/cooldowns. Belum bergantung TikFinity.

### Implementation order
Tugas 1 → 2 (minimal 6 prank dulu untuk gerbang tengah, lalu 12) → 3 → 4 → 5 → 6 → 7 → 8 → 9 → 10 → 11 → 12.

### Test cases
- TC-3.1: Tiap prank dari 12 bisa dipicu simulasi, tampil, dan berakhir sesuai durasi config.
- TC-3.2: Prank kedua dari pengirim sama dalam 8 detik → ditolak cooldown.
- TC-3.3: Counter dalam 5 detik berhasil; counter sesudah 5 detik gagal.
- TC-3.4: Revenge kedua oleh pemain sama dalam satu fase REVENGE → ditolak.
- TC-3.5: Skor akhir contoh hitungan tangan cocok dengan bobot 30/30/25/15.
- TC-3.6: Gift tier 4 tidak mengubah skor kemenangan siapa pun (hanya efek).
- TC-3.7: 20 prank bersamaan → maks 12 efek aktif, sisanya tertangani tanpa crash.
- TC-3.8: VOTE ganda dari penonton sama → hanya suara terakhir yang dihitung.
- TC-3.9: Like meter mencapai 500 → Community Chaos sekali, lalu cooldown 60 detik mencegah trigger ulang.

### Expected result
Satu match penuh 130 detik terasa seperti permainan utuh hanya dengan event simulasi.

### Acceptance criteria
- [ ] Minimal 6 prank berfungsi penuh (gerbang MVP), target fase: 12.
- [ ] Revenge, counter, voting terbukti lewat tes.
- [ ] Rumus skor terbukti; gift terbukti tidak menambah skor.
- [ ] Leaderboard dan RESULT benar untuk skenario contoh.
- [ ] Match berulang tanpa kebocoran efek/cooldown antar-match.

### Common failures
- Efek prank tidak dibersihkan saat fase berganti → semua efek wajib punya jalur cleanup saat RESULT/reset.
- Stack prank yang sama menumpuk tanpa batas → terapkan aturan stack dari config.
- Skor dihitung dari event mentah berulang (duplikat) → dedup di Phase 4, tapi scoring harus idempoten terhadap event id yang sama sejak fase ini.
- Voting dihitung per pesan, bukan per penonton → simpan suara per username.

---

## Phase 4 — TikTok Integration

### Objective
Event nyata dari TikFinity mengalir aman ke game: normalisasi, queue prioritas, dedup, rate limiting, recovery.

### Prerequisites
- Phase 3 acceptance terpenuhi.
- Phase 0 fixture tersedia; dokumen 10, 12, 16, 17, 22 dibaca.
- Bila fixture Phase 0 belum ada, fase ini **tidak boleh** mengarang field: status tetap `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` dan pekerjaan dibatasi pada kerangka normalizer berbasis fixture simulasi berlabel jelas.

### Tasks
1. Klien TikFinity di bridge: konek `ws://127.0.0.1:21213/`, reconnect dengan backoff, status dilaporkan ke Godot (sumber event hidup/mati).
2. Normalizer: payload raw TikFinity → event internal protocol 1.0 (chat command, gift, like, follow, share, subscribe) berdasarkan fixture nyata Phase 0 — bukan tebakan field.
3. Parser perintah chat dari pesan chat nyata: JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE, case-insensitive, prefix `!` opsional; pesan bukan perintah diabaikan (atau jadi Activity bila dokumen 02 menentukan).
4. Gift mapping: gift nyata dipetakan ke tier 1–4 lewat `config/gifts.json`; gift tak dikenal → perilaku aman (abaikan + log, atau tier default hanya bila decision log mengizinkan). Gift ID contoh tetap `UNVERIFIED_GIFT_ID` dan `enabled: false` sampai ID nyata dari fixture.
5. Queue maks 500 event, TTL 30 detik, prioritas SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC; event kedaluwarsa dibuang dan dihitung.
6. Deduplication: event id / sidik jari event yang sama tidak diproses dua kali (terutama gift).
7. Rate limiting + cooldown di bridge dan/atau Godot sesuai dokumen 16: join 5 dtk/pemain, prank 8 dtk/pengirim, gift tier 5/10/20/45 dtk, like meter 500/60 dtk.
8. Backpressure & coalescing: banjir like/chat digabung; queue penuh membuang prioritas terendah dulu, tidak pernah membuang SYSTEM.
9. Recovery: TikFinity mati di tengah match → game lanjut (graceful degradation), banner status tampil, reconnect otomatis saat TikFinity hidup lagi; bridge mati → Godot RECONNECTING lalu pulih.
10. Mode fixture replay: putar ulang rekaman raw untuk tes tanpa LIVE.

### Files to create
- `bridge/src/tikfinity_client.js`, `bridge/src/normalizer.js`, `bridge/src/command_parser.js`, `bridge/src/gift_mapper.js`, `bridge/src/event_queue.js`, `bridge/src/dedup.js`, `bridge/src/rate_limiter.js`
- `bridge/fixtures/normalized/*.json`
- `tests/bridge/normalizer.test.js`, `tests/bridge/queue.test.js`, `tests/bridge/dedup.test.js`

### Dependencies
Phase 0 fixture, Phase 1 protocol, Phase 3 gameplay. TikFinity Desktop berjalan saat tes integrasi.

### Implementation order
Tugas 10 (replay) → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 1 → 9. Normalizer dites dari fixture dulu sebelum menyentuh koneksi live.

### Test cases
- TC-4.1: Replay fixture chat JOIN → pemain masuk game.
- TC-4.2: Replay fixture gift → efek tier yang benar muncul; skor kemenangan tidak berubah.
- TC-4.3: Event gift yang sama dikirim dua kali (id sama) → efek hanya sekali.
- TC-4.4: 1000 event campuran disuntik cepat → queue tidak melewati 500, SYSTEM tidak hilang, tidak crash.
- TC-4.5: Event menunggu > 30 detik di queue → dibuang sebagai kedaluwarsa, tercatat di metrik.
- TC-4.6: Matikan TikFinity di tengah match → match selesai normal; hidupkan lagi → event mengalir lagi tanpa restart game.
- TC-4.7: Chat spam perintah dari satu akun → rate limit menahan, pemain lain tetap bisa bermain.
- TC-4.8: Gift tak dikenal → tidak crash, dilog, tidak ada efek karangan.

### Expected result
LIVE test nyata bisa dimainkan penonton asli lewat chat dan gift, dengan perlindungan banjir event.

### Acceptance criteria
- [ ] JOIN dan gift nyata dari LIVE test terbukti masuk game.
- [ ] Dedup, queue, TTL, prioritas terbukti lewat tes otomatis.
- [ ] Recovery TikFinity dan bridge terbukti.
- [ ] Tidak ada field payload karangan: semua field yang dipakai ada di fixture.

### Common failures
- Nama field fixture berbeda dari dugaan komunitas → perbaiki normalizer + dokumen 12, jangan tambal diam-diam.
- Gift combo/streak menghasilkan banyak event → perlakukan sesuai data fixture; uji dedup khusus streak.
- Username berubah kapitalisasi antar-event → normalisasi kunci pemain secara konsisten.
- Queue memproses event basi sesudah match berganti → TTL + stempel fase pada event.

---

## Phase 5 — UI/Effects

### Objective
Tampilan siap siaran: UI terbaca di HP penonton, efek prank jelas dan lucu, audio mendukung, safe area aman.

### Prerequisites
- Phase 4 acceptance terpenuhi (atau Phase 3 bila integrasi menunggu jadwal LIVE; catat di decision log bila urutan ditukar).
- Dokumen 05, 06 dibaca.

### Tasks
1. UI final: banner fase + timer, skor tim, leaderboard personal, indikator rival, meter like, status koneksi, ajakan perintah (JOIN/TROLL/VOTE) yang berganti sesuai fase.
2. Safe area: elemen penting tidak tertutup UI TikTok (komentar, gift tray, tombol kanan) pada 1080x1920.
3. Efek visual 12 prank versi final (animasi/partikel), maks 12 efek aktif, target 60 FPS dengan 24 karakter.
4. Audio: SFX prank, stinger fase, musik latar pelan; satu suara dominan per momen; mute cepat untuk host.
5. Animasi avatar: idle, kena prank, counter, menang/kalah; transformasi GIANT_HEAD/TINY_BODY/CLOWN_TRANSFORM terbaca dari jauh.
6. Teks besar terbaca di layar HP kecil: uji tangkapan layar diperkecil ke lebar ±360 px.
7. Aksesibilitas dasar: warna tim tidak satu-satunya pembeda (label RED/BLUE + ikon/bentuk), teks kontras tinggi.

### Files to create
- `game/scenes/ui/*.tscn`, `game/scripts/ui/*.gd`
- `assets/sprites/*`, `assets/audio/*`, `assets/fonts/*`
- `game/scripts/effects/*.gd`

### Dependencies
Phase 3 gameplay (efek placeholder diganti), Phase 2 arena. Aset dari Sean/generator sesuai arahan visual dokumen 06.

### Implementation order
Tugas 1 → 2 → 6 (uji baca) → 3 → 5 → 4 → 7.

### Test cases
- TC-5.1: Tangkapan layar tiap fase diperkecil 360 px → fase, skor, ajakan perintah tetap terbaca.
- TC-5.2: Overlay UI TikTok contoh ditumpuk → tidak ada elemen penting tertutup.
- TC-5.3: 24 karakter + 12 efek aktif → FPS terukur dicatat (target 60; hasil profiling menentukan, bukan klaim).
- TC-5.4: Semua 12 prank terlihat berbeda satu sama lain tanpa membaca teks.
- TC-5.5: Audio tidak clipping saat banyak SFX bersamaan; limiter/volume grup bekerja.

### Expected result
Penonton baru paham cara ikut dalam ±5 detik hanya dari layar.

### Acceptance criteria
- [ ] Uji baca 360 px lulus untuk semua fase.
- [ ] Safe area lulus.
- [ ] Profiling FPS tercatat dengan 24 karakter + 12 efek.
- [ ] Tidak ada aset placeholder tersisa di jalur utama.

### Common failures
- Teks bagus di monitor, tak terbaca di HP → uji kecil sejak awal, bukan di akhir.
- Partikel berlebihan menjatuhkan FPS → anggaran efek di `performance.json` ditegakkan.
- Musik menutupi suara host → ducking/volume rendah default.

---

## Phase 6 — Testing

### Objective
Membuktikan MVP layak LIVE: tes otomatis hijau, soak test, simulasi beban, dan LIVE test terkendali tanpa crash tak tertangani.

### Prerequisites
- Phase 5 acceptance terpenuhi.
- Dokumen 24, 29 dibaca; acceptance criteria MVP 19 butir jadi daftar periksa.

### Tasks
1. Lengkapi tes unit/integrasi bridge (`node:test`) dan logika game; target jalur kritis: protocol, normalizer, queue, dedup, scoring, cooldown, state machine.
2. Tes beban simulasi: banjir chat/like/gift di atas perkiraan ramai; ukur event-to-screen (target < 500 ms lokal), panjang queue, FPS.
3. Soak test: match berputar otomatis minimal 2 jam dengan event simulasi acak; pantau memori dan log error.
4. Tes kekacauan (chaos): matikan/hidupkan TikFinity dan bridge acak di tengah match; cabut jaringan; config diubah salah.
5. LIVE test terkendali dengan penonton terbatas; catat semua insiden; perbaiki yang menghalangi acceptance MVP.
6. Periksa log: cukup untuk merekonstruksi satu match (siapa join, gift apa, skor bagaimana) tanpa data sensitif berlebih.
7. Bekukan config rilis contoh; pastikan gift contoh `UNVERIFIED_GIFT_ID` tetap `enabled: false` kecuali sudah diganti ID nyata dari fixture dan dicatat di decision log.

### Files to create
- `tests/` (lengkap), `docs/validation/PHASE6-TEST-REPORT.md`
- `bridge/tools/load_simulator.js` (atau setara)

### Dependencies
Semua fase sebelumnya. Jadwal LIVE test bersama Sean.

### Implementation order
Tugas 1 → 2 → 3 → 4 → 5 → 6 → 7. LIVE test sesudah soak test, bukan sebelumnya.

### Test cases
- TC-6.1: Seluruh suite tes otomatis lulus dari checkout bersih.
- TC-6.2: Beban 10x perkiraan event normal → tidak crash, queue terkendali, event-to-screen terukur.
- TC-6.3: Soak 2 jam → tidak ada crash, memori stabil, match terus berputar.
- TC-6.4: Chaos TikFinity/bridge → game pulih sendiri tiap kali.
- TC-6.5: LIVE test → 19 acceptance MVP (dokumen 29) diperiksa satu per satu.

### Expected result
Bukti tertulis bahwa MVP memenuhi dokumen 29, bukan sekadar keyakinan.

### Acceptance criteria
- [ ] Laporan tes dengan angka terukur (FPS, latensi, queue, durasi soak).
- [ ] 19 butir acceptance MVP lulus atau kegagalan tercatat dengan rencana perbaikan.
- [ ] Tidak ada crash tak tertangani selama LIVE test.

### Common failures
- Tes hanya jalur bahagia → tambahkan event rusak, duplikat, dan banjir.
- Soak test menemukan kebocoran node/efek → perbaiki cleanup, ulangi soak dari awal.
- LIVE test ramai tak terduga → rate limiting harus sudah terbukti di simulasi beban dulu.

---

## Phase 7 — Production

### Objective
Rilis yang bisa dijalankan Sean berulang kali tanpa pendampingan teknis: build, runbook, pemantauan, dan jalur rollback.

### Prerequisites
- Phase 6 acceptance terpenuhi.
- Dokumen 25, 26 dibaca.

### Tasks
1. Build ekspor Godot 4.4 (Windows) renderer Compatibility; uji di PC Sean dari folder bersih.
2. Paket bridge: cara start satu klik/skrip, Node.js 24 LTS, dependensi terkunci (`package-lock.json`).
3. Integrasi OBS / TikTok LIVE Studio final: scene, resolusi 1080x1920, audio routing, urutan start (TikFinity → bridge → game → broadcast).
4. Runbook operasional: checklist sebelum LIVE, selama LIVE, sesudah LIVE; apa yang dilakukan bila TikFinity/bridge/game mati di tengah siaran (dokumen 26).
5. Pemantauan ringan: log sesi tersimpan per tanggal, ringkasan match (pemain, gift per tier, pemenang) untuk evaluasi konten.
6. Versioning: tag rilis, catatan perubahan, salinan config yang dipakai saat LIVE.
7. Rollback: versi sebelumnya tersimpan dan bisa dijalankan bila rilis baru bermasalah di tengah jadwal.
8. Evaluasi pasca-LIVE pertama: bandingkan target performa (60 FPS, < 500 ms) dengan angka nyata; perbarui `performance.json` dan decision log bila perlu.

### Files to create
- `build/` (hasil ekspor, tidak di-commit bila besar), `docs/validation/RELEASE-NOTES-*.md`
- Skrip start di root proyek (mis. `start-troll-wars.bat` untuk Windows)

### Dependencies
Phase 6. PC Sean sebagai mesin produksi.

### Implementation order
Tugas 1 → 2 → 3 → 4 → 6 → 7 → 5 → 8.

### Test cases
- TC-7.1: Dari PC menyala dingin, mengikuti runbook saja → game tampil di broadcast dan menerima JOIN nyata.
- TC-7.2: Simulasi kegagalan di tengah "LIVE" (matikan bridge) → pemulihan sesuai runbook tanpa panik.
- TC-7.3: Rollback ke versi sebelumnya terbukti bisa jalan.
- TC-7.4: Log dan ringkasan sesi tersimpan dan terbaca sesudah LIVE.

### Expected result
Sean bisa LIVE berulang dengan prosedur tertulis; kegagalan umum punya jawaban tertulis.

### Acceptance criteria
- [ ] Runbook terbukti dipakai orang selain penulisnya (atau Sean sendiri tanpa bantuan).
- [ ] Build rilis + rollback tersedia.
- [ ] Evaluasi LIVE pertama tercatat; nilai target diperbarui dari data, bukan tebakan.

### Common failures
- Build ekspor tidak menemukan config → path config diuji di build, bukan hanya editor.
- Urutan start salah membuat status koneksi membingungkan → runbook + indikator status yang jujur.
- Update TikFinity mengubah payload → fixture replay + tes normalizer menangkapnya; kembali ke Phase 0 validasi singkat.

---

## 4. Aturan gerbang antar-fase

1. Acceptance fase sebelumnya harus dicentang dengan bukti (hasil tes, fixture, laporan), bukan pernyataan.
2. Kegagalan acceptance yang disadari dan diterima Sean dicatat di decision log (dokumen 30) dengan risiko dan rencana bayar utangnya.
3. Perubahan nilai kanonis di tengah jalan wajib decision log + pembaruan `CANONICAL-CONSTANTS.md` + config + dokumen terdampak dalam satu perubahan yang sama.
4. Urutan fase boleh ditukar hanya dengan decision log (contoh sah: Phase 5 sebelum Phase 4 bila jadwal LIVE test TikFinity belum tersedia).

## 5. Di luar MVP (sengaja ditunda)

- Database persisten / leaderboard lintas hari (MVP tanpa database).
- Akun pemain, login, pembayaran di luar gift TikTok.
- Multi-host / multi-room.
- Editor prank visual untuk host.
- Analitik lanjutan selain ringkasan sesi.

Menambah item di atas sebelum Phase 6 selesai memerlukan decision log baru.
