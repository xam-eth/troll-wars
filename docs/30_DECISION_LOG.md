# 30 — DECISION LOG — TROLL WARS

Catatan keputusan desain dan teknis. Setiap perubahan desain wajib entri baru di sini (lihat dokumen 28, Aturan 2). Entri lama tidak dihapus; keputusan yang diganti ditandai SUPERSEDED dan menunjuk entri penggantinya.

## Format entri (wajib)

```markdown
## DECISION ID: TW-DEC-<nomor>
DATE: YYYY-MM-DD
TITLE: <judul keputusan>
CONTEXT: <masalah/situasi yang memaksa keputusan>
OPTIONS: <opsi yang dipertimbangkan, termasuk yang ditolak>
DECISION: <yang dipilih, persis>
REASON: <mengapa opsi ini menang>
TRADE-OFFS: <yang dikorbankan / risiko yang diterima>
IMPACTED DOCUMENTS: <dokumen + config yang harus selaras>
STATUS: ACCEPTED | SUPERSEDED by TW-DEC-<nomor> | REJECTED
```

Semua keputusan awal di bawah bertanggal **2026-12-26**, tanggal master prompt TROLL WARS ditetapkan Sean. Nilai teknis mengikuti `CANONICAL-CONSTANTS.md`.

---

## DECISION ID: TW-DEC-001
DATE: 2026-12-26
TITLE: Personal Rivalry utama, Team Rivalry pendukung
CONTEXT: Game LIVE butuh alasan penonton bertahan dan kembali: konflik yang terasa personal lebih kuat daripada sekadar skor tim, tetapi tim memberi identitas kubu yang mudah dipilih penonton baru.
OPTIONS: (a) Team rivalry saja RED vs BLUE; (b) Personal rivalry saja antar-pemain; (c) Personal utama + team pendukung.
DECISION: Opsi (c). Poros cerita adalah rivalitas personal antar-pemain (siapa mengerjai siapa, revenge ke siapa); tim RED vs BLUE menjadi lapisan pendukung (kubu, skor tim, arena).
REASON: Prank dan revenge terasa personal sehingga memicu emosi dan komentar; tim memberi pintu masuk cepat bagi penonton yang belum punya rival.
TRADE-OFFS: UI dan narasi harus menampilkan dua lapisan sekaligus tanpa membingungkan; scoring harus menyeimbangkan pencapaian personal dan tim.
IMPACTED DOCUMENTS: 01, 02, 05, 14, 15; config/teams.json, config/game_rules.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-002
DATE: 2026-12-26
TITLE: Gift membeli intervensi komedi, bukan kemenangan
CONTEXT: Gift adalah monetisasi utama LIVE, tetapi bila gift menentukan pemenang, game terasa pay-to-win dan penonton gratis kehilangan alasan ikut.
OPTIONS: (a) Gift menambah skor; (b) Gift hanya kosmetik tanpa efek gameplay; (c) Gift memicu prank/intervensi komedi tanpa menambah skor kemenangan.
DECISION: Opsi (c). Gift tier 1 Small Prank, 2 Transformation, 3 Major Sabotage, 4 Ultimate Chaos memicu efek ke target sesuai mapping; bobot skor tetap Challenge 30%, Voting 30%, Counter 25%, Activity 15% tanpa komponen gift.
REASON: Pengirim gift tetap dapat momen panggung dan kekacauan yang terlihat, sementara kemenangan ditentukan partisipasi dan permainan; lebih adil dan lebih tahan ditonton.
TRADE-OFFS: Nilai jual gift bergantung pada kualitas efek komedi, bukan keunggulan; perlu cooldown tier 5/10/20/45 detik agar kekacauan tidak menenggelamkan gameplay.
IMPACTED DOCUMENTS: 01, 02, 04, 13, 15, 29 (MVP-11); config/gifts.json, config/cooldowns.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-003
DATE: 2026-12-26
TITLE: Godot 4.4 stable, GDScript, renderer Compatibility
CONTEXT: Butuh engine 2D portrait yang ringan, cepat dikembangkan, dan punya WebSocket client bawaan untuk menerima event dari bridge.
OPTIONS: (a) Godot 4.4 Compatibility; (b) Godot 4.4 Forward+/Mobile; (c) Unity; (d) Web/canvas di browser.
DECISION: Opsi (a). Godot 4.4 stable, GDScript, renderer Compatibility, canvas 1080x1920, stretch `canvas_items`, aspect `keep`. Klien WebSocket memakai `WebSocketPeer` (`connect_to_url()`, `poll()` tiap `_process`, `get_ready_state()`, `get_packet()`, `send()` text frame) sesuai docs resmi Godot 4.4.
REASON: Compatibility paling ringan dan kompatibel untuk game 2D siaran; versi dikunci agar perilaku API tidak berubah di tengah pengembangan.
TRADE-OFFS: Fitur grafis lanjutan Forward+ tidak tersedia (tidak dibutuhkan MVP); naik versi Godot di tengah jalan wajib decision log dan tes ulang.
IMPACTED DOCUMENTS: 07, 08, 23, 25, 27; config/performance.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-004
DATE: 2026-12-26
TITLE: Node.js Event Bridge terpisah dari game
CONTEXT: Event TikTok datang dari TikFinity Desktop; game tidak boleh rapuh terhadap payload eksternal, banjir event, dan putus-sambung sumber event.
OPTIONS: (a) Godot konek langsung ke TikFinity; (b) Bridge Node.js terpisah menormalisasi event lalu meneruskan ke Godot; (c) Semua logika di Node, Godot hanya tampilan.
DECISION: Opsi (b). Bridge Node.js 24 LTS (library `ws`, tes `node:test`) menangani koneksi TikFinity, normalisasi, queue, dedup, rate limiting; Godot menangani gameplay dan tampilan. Keduanya proses terpisah yang bisa restart sendiri-sendiri.
REASON: Pemisahan membuat game bisa dikembangkan/dites dengan fixture tanpa TikTok, payload rusak berhenti di bridge, dan tiap sisi bisa pulih tanpa menjatuhkan sisi lain.
TRADE-OFFS: Dua proses yang harus dijalankan dan dipantau; perlu protocol internal yang disiplin (TW-DEC-006) dan runbook urutan start.
IMPACTED DOCUMENTS: 07, 09, 11, 12, 16, 17, 19; bridge/, game/
STATUS: ACCEPTED

## DECISION ID: TW-DEC-005
DATE: 2026-12-26
TITLE: Endpoint TikFinity 21213 dipakai dengan status unverified resmi
CONTEXT: Banyak proyek komunitas (Des 2026) teramati memakai TikFinity Desktop Event API di `ws://127.0.0.1:21213/` dengan payload JSON `{event, data}`, tetapi dokumentasi resmi TikFinity tidak mendokumentasikan alamat ini.
OPTIONS: (a) Anggap resmi dan bangun di atasnya tanpa validasi; (b) Tolak memakai sampai ada dokumentasi resmi; (c) Pakai sebagai hipotesis kerja berlabel unverified, validasi fixture di PC Sean sebagai tugas pertama.
DECISION: Opsi (c). Status: COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Phase 0/FIRST TASK A merekam fixture raw di PC Sean sebelum normalizer ditulis; nama field payload tidak boleh dikarang.
REASON: Menolak total menghentikan proyek; menganggap resmi mengundang fondasi rapuh. Validasi awal membuat risiko terlihat sebelum investasi gameplay.
TRADE-OFFS: Jadwal integrasi bergantung hasil validasi; bila endpoint/payload berbeda, dokumen 10/12/13 dan normalizer harus direvisi.
IMPACTED DOCUMENTS: 10, 12, 13, 27 (Phase 0, Phase 4); bridge/fixtures/
STATUS: ACCEPTED

## DECISION ID: TW-DEC-006
DATE: 2026-12-26
TITLE: Protocol bridge ke Godot: WebSocket 8765, JSON, versi 1.0
CONTEXT: Bridge dan Godot butuh kontrak pesan yang sederhana, bisa dilog, dan bisa berkembang tanpa mematahkan sisi lain diam-diam.
OPTIONS: (a) TCP mentah; (b) WebSocket JSON text frame berversi; (c) File/queue di disk; (d) HTTP polling.
DECISION: Opsi (b). `ws://127.0.0.1:8765`, JSON text frame, setiap pesan membawa `protocol_version: "1.0"`. Perubahan protocol/schema wajib update dokumen 11 + validator kedua sisi (dokumen 28 Aturan 7); kenaikan versi wajib decision log.
REASON: JSON mudah dilog dan dites dari fixture; versi eksplisit membuat ketidakcocokan terdeteksi saat handshake, bukan di tengah match.
TRADE-OFFS: JSON lebih besar dari biner (tidak masalah di localhost dengan volume event ini); disiplin skema harus dijaga manual lewat validator.
IMPACTED DOCUMENTS: 09, 11, 12, 28; bridge/src/protocol.js, game/scripts/network/
STATUS: ACCEPTED

## DECISION ID: TW-DEC-007
DATE: 2026-12-26
TITLE: MVP tanpa database
CONTEXT: Leaderboard lintas hari dan riwayat pemain menarik, tetapi menambah beban operasional dan risiko data sebelum loop game terbukti seru.
OPTIONS: (a) Database sejak MVP (SQLite/Postgres); (b) Tanpa database: state di memori + log sesi; (c) File JSON persisten sederhana.
DECISION: Opsi (b). Registry pemain, skor, dan sesi hidup di memori selama aplikasi berjalan; log dan ringkasan sesi disimpan sebagai file untuk evaluasi. Tidak ada akun pemain dan tidak ada leaderboard persisten di MVP.
REASON: Fokus MVP adalah membuktikan loop LIVE; tanpa database, reset dan recovery lebih sederhana dan tidak ada migrasi skema yang menghalangi iterasi.
TRADE-OFFS: Restart aplikasi menghilangkan state sesi; fitur retensi jangka panjang (peringkat mingguan, riwayat rival) menunggu keputusan pasca-MVP.
IMPACTED DOCUMENTS: 14, 15, 20, 21, 27 (di luar MVP)
STATUS: ACCEPTED

## DECISION ID: TW-DEC-008
DATE: 2026-12-26
TITLE: Portrait 1080x1920 sebagai kanvas utama
CONTEXT: TikTok LIVE ditonton vertikal di HP; game harus terbaca penuh di layar penonton dan aman dari UI TikTok.
OPTIONS: (a) Landscape 1920x1080; (b) Portrait 1080x1920 9:16; (c) Kotak 1080x1080.
DECISION: Opsi (b). Canvas 1080x1920 portrait 9:16, Godot stretch `canvas_items`, aspect `keep`, broadcast lewat OBS / TikTok LIVE Studio, safe area UI TikTok dihormati.
REASON: Mengisi layar penonton tanpa letterbox; arena dua tim dan leaderboard cocok ditumpuk vertikal.
TRADE-OFFS: Ruang horizontal sempit untuk 24 avatar; layout dan ukuran teks harus diuji di lebar ±360 px.
IMPACTED DOCUMENTS: 05, 06, 08, 25; config/performance.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-009
DATE: 2026-12-26
TITLE: Durasi fase total 130 detik sebagai baseline
CONTEXT: Match harus cukup pendek agar penonton baru cepat dapat giliran dan cukup panjang agar rivalitas/revenge sempat terbentuk.
OPTIONS: (a) Match ±60 detik; (b) Match 130 detik lima fase + result; (c) Match 5 menit.
DECISION: Opsi (b). CHALLENGE 15, JOIN 15, TROLL_BATTLE 45 (state MATCH), REVENGE 30, FINAL_CHAOS 15, RESULT 10; total 130 detik. Nilai hidup di `config/game_rules.json`.
REASON: Ritme cepat khas LIVE, revenge punya panggung sendiri, dan penonton yang baru masuk tidak menunggu lama untuk match berikutnya.
TRADE-OFFS: Challenge dan voting harus dirancang selesai dalam jendela pendek; mengubah durasi sesudah data LIVE pertama wajib decision log agar perbandingan data tetap sah.
IMPACTED DOCUMENTS: 02, 03, 27, 29; config/game_rules.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-010
DATE: 2026-12-26
TITLE: Bobot skor tanpa gift: 30/30/25/15
CONTEXT: Skor menentukan pemenang personal dan tim; komposisinya menentukan perilaku apa yang dihargai game.
OPTIONS: (a) Skor dari gift; (b) Skor dari satu sumber saja (mis. voting); (c) Campuran Challenge/Voting/Counter/Activity tanpa gift.
DECISION: Opsi (c). Challenge 30%, Voting 30%, Counter 25%, Activity 15%. Gift 0% (lihat TW-DEC-002).
REASON: Menghargai keberanian ikut challenge, dukungan penonton, keterampilan membalas, dan keaktifan — empat perilaku yang membuat LIVE hidup — tanpa menjual kemenangan.
TRADE-OFFS: Rumus lebih kompleks dijelaskan ke penonton; UI harus menunjukkan asal poin secara ringkas agar hasil terasa adil.
IMPACTED DOCUMENTS: 02, 04, 15, 29; config/game_rules.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-011
DATE: 2026-12-26
TITLE: Queue prioritas 500 event, TTL 30 detik
CONTEXT: Banjir chat/like/gift saat ramai bisa menenggelamkan event penting dan membuat game mengeksekusi perintah basi dari fase yang sudah lewat.
OPTIONS: (a) Tanpa queue, proses langsung; (b) Queue FIFO tanpa batas; (c) Queue berbatas dengan prioritas dan kedaluwarsa.
DECISION: Opsi (c). Maks 500 event, TTL 30 detik, prioritas SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC. Queue penuh membuang prioritas terendah dulu; event kedaluwarsa dibuang dan dihitung. Cooldown terkait: join 5 dtk/pemain, prank 8 dtk/pengirim, counter window 5 dtk, revenge 1x/fase/pemain, gift tier 5/10/20/45 dtk; like meter 500 like = Community Chaos, cooldown 60 dtk.
REASON: Event sistem dan gift tidak boleh kalah oleh banjir kosmetik; TTL mencegah perintah basi meledak di fase berikutnya.
TRADE-OFFS: Sebagian event penonton akan dibuang saat sangat ramai; metrik pembuangan wajib dilog agar batas bisa disetel dari data.
IMPACTED DOCUMENTS: 16, 17, 23, 29; config/cooldowns.json, config/performance.json, config/game_rules.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-012
DATE: 2026-12-26
TITLE: Humor prank dalam batas aman
CONTEXT: Prank adalah inti komedi, tetapi targetnya penonton asli dengan username tampil di layar; humor yang merendahkan orang nyata merusak komunitas dan berisiko melanggar aturan platform.
OPTIONS: (a) Prank bebas termasuk ejekan personal; (b) Prank visual slapstick ke avatar, bukan ke orangnya; (c) Tanpa prank ke pemain, hanya ke objek arena.
DECISION: Opsi (b). 12 prank kanonis (GIANT_HEAD, TINY_BODY, CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET, WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL) adalah kekonyolan visual pada avatar. Dilarang: ejekan identitas/fisik orang nyata, konten seksual, kekerasan grafis, ujaran kebencian, doxxing, dan teks bebas penonton yang ditampilkan tanpa filter.
REASON: Avatar yang kena tomat itu lucu dan aman diulang; orang yang dipermalukan tidak kembali dan bisa melaporkan siaran.
TRADE-OFFS: Perlu filter kata untuk username/teks tampil dan moderasi host; sebagian ide prank "pedas" sengaja tidak dipakai.
IMPACTED DOCUMENTS: 01, 02, 06, 22; config/pranks.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-013
DATE: 2026-12-26
TITLE: Balancing berbasis simulasi: late-join netral 30, gift tier 1/2 tidak membuka counter
CONTEXT: Harness simulasi headless (tools/balance-sim.js) menjalankan MatchEngine nyata 2000 match x 8 skenario (profil skill/counter/aktivitas/popularitas/gifter/whale/pasif/spam/join telat). Hasil baseline: gift TIDAK membeli kemenangan (gifter setara-skill H2H 46-50%, whale malas vs aktif gratis 12,7%); tetapi join telat mati total (win 0,0%, H2H 20,5%, -12,8 poin dari challenge 0) dan gift tier 1/2 secara tidak langsung merugikan pengirim karena memberi korban kesempatan counter + revenge (H2H turun ke 41,8% sesudah guard anti-abuse).
OPTIONS: (a) Biarkan A-15.2 challenge 0 untuk late join; (b) komponen challenge netral via config untuk yang join sesudah CHALLENGE; (c) ubah bobot kanonis 30/30/25/15; (d) gift tetap counterable.
DECISION: Opsi (b) dengan late_join_challenge_points=30 di config/game_rules.json (pemain yang hadir saat challenge dan skor 0 tetap 0), dan gift tier 1/2 tidak membuka counter window (counterable_tier_1_2=false di config/anti_abuse.json; korban tetap dapat hak revenge). Bobot 30/30/25/15 TIDAK diubah: data tidak menunjukkan komponen penentu tunggal yang melanggar prinsip.
REASON: Penonton baru yang join di tengah ronde adalah corong LIVE; menghukumnya sampai mustahil menang membunuh corong itu. Gift harus netral terhadap skor dua arah: tidak membeli kemenangan, tidak pula menghukum pendukung. Angka lengkap sebelum/sesudah: BALANCING-REPORT.md.
TRADE-OFFS: Counter window kini hanya dari TROLL/REVENGE pemain; late joiner tetap dirugikan (target H2H ~42% vs kembaran tepat waktu) agar join awal tetap dihargai. A-15.11 direvisi sebagian.
IMPACTED DOCUMENTS: 15, 22, CANONICAL-CONSTANTS; config/game_rules.json, config/anti_abuse.json
STATUS: ACCEPTED

## DECISION ID: TW-DEC-014
DATE: 2026-12-26
TITLE: Anti-abuse mitigasi lunak terimplementasi (config/anti_abuse.json)
CONTEXT: Dokumen 22 mensyaratkan pagar spam/harassment/multi-akun; Phase 4 roadmap mencatatnya belum dikerjakan. Prinsip Sean: semua bisa join gratis, personal rivalry utama, gift intervensi komedi bukan kemenangan, humor ke avatar/situasi.
OPTIONS: (a) Blokir keras akun mencurigakan; (b) mitigasi lunak: nilai abuse menurun progresif, pemain legit tidak dihukum; (c) tanpa guard sampai LIVE.
DECISION: Opsi (b). Vote burst/nama-mirip bobotnya menurun + cap vote efektif per target per jendela; join burst/nama-mirip antre ronde berikut; rate-limit chat per pemain+global + coalescing perintah identik; shield korban prank beruntun (efek visual diminished, revenge tetap bisa menembus); cap kesempatan counter per pengirim-target; dedup gift event_id + cooldown tier 3/4 arena-wide; username toxic disensor tampil, mirip host ditandai "(fans)"; notice berulang ke orang sama di-throttle, announcer tidak mengejek nama sama dalam 25 detik. Semua ambang di config/anti_abuse.json.
REASON: Blokir keras menghukum legit (nama mirip, surge fans asli) dan mudah dihindari farmer sabar; mitigasi lunak membuat farming burst tidak worth it (simulasi: farmer 20 alt win 20,0% -> 7,3%) tanpa menutup pintu join gratis.
TRADE-OFFS: Batas jujur dicatat di dokumen 22 + BALANCING-REPORT.md: multi-akun sabar, nama beda, vote pelan tidak bisa dibedakan dari fans asli hanya dari event chat; identitas sumber masih UNVERIFIED sampai fixture Phase 0.
IMPACTED DOCUMENTS: 22, 15, 16, CANONICAL-CONSTANTS; config/anti_abuse.json
STATUS: ACCEPTED

## Menambah keputusan baru

1. Salin format di atas, nomor berikutnya berurutan.
2. Perbarui dokumen dan config pada IMPACTED DOCUMENTS dalam perubahan yang sama.
3. Bila mengganti keputusan lama, ubah STATUS entri lama menjadi `SUPERSEDED by TW-DEC-<nomor baru>` dan sebutkan di entri baru.
4. Keputusan yang belum diambil ditulis sebagai usulan di laporan tugas, bukan entri ACCEPTED.
