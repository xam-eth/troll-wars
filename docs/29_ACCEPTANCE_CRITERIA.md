# 29 — ACCEPTANCE CRITERIA — TROLL WARS

Dokumen ini adalah daftar periksa lulus. Setiap butir punya **prosedur verifikasi** (langkah yang bisa diulang orang lain) dan **hasil diharapkan**. Butir tanpa bukti hasil prosedur = belum lulus, apa pun klaimnya.

Nilai kanonis: `CANONICAL-CONSTANTS.md` — Godot 4.4, Node.js 24 LTS, TikFinity `ws://127.0.0.1:21213/` (community-verified, officially `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`), bridge `ws://127.0.0.1:8765` protocol `1.0`, fase 15/15/45/30/15/10 (total 130 detik), maks 24 pemain (12/tim), skor 30/30/25/15, 12 prank, queue 500/TTL 30, like meter 500/60.

## Cara memakai dokumen ini

- Verifikasi MVP = 19 butir bagian 1, dikerjakan berurutan pada build kandidat rilis di PC Sean.
- Catat untuk tiap butir: tanggal, build/versi, siapa memverifikasi, bukti (log, tangkapan layar, rekaman, output tes), LULUS/GAGAL.
- Satu butir GAGAL = MVP belum lulus. Pengecualian hanya lewat decision log (dokumen 30) yang ditandatangani Sean sebagai penerimaan risiko.
- Butir yang menyentuh TikTok nyata (9–11, 16, 19) hanya bisa lulus lewat LIVE test nyata; simulasi tidak menggantikannya.

---

## 1. Acceptance criteria MVP (19 butir)

### MVP-01 — Game berjalan di PC Sean
- **Prosedur:** 1) Dari PC menyala dingin, ikuti runbook start (TikFinity → bridge → game). 2) Tunggu sampai layar IDLE tampil. 3) Biarkan 5 menit tanpa input.
- **Hasil diharapkan:** Game terbuka tanpa error, status koneksi bridge CONNECTED, layar IDLE/attract tampil, tidak crash selama 5 menit, log sesi terbentuk.

### MVP-02 — Arena portrait tampil benar
- **Prosedur:** 1) Tampilkan game di OBS / TikTok LIVE Studio, canvas 1080x1920. 2) Periksa tepi arena, banner fase, skor, leaderboard. 3) Perkecil pratinjau ke lebar ±360 px.
- **Hasil diharapkan:** Seluruh arena terlihat tanpa crop/gepeng (stretch `canvas_items`, aspect `keep`); teks fase, skor, dan ajakan perintah terbaca di 360 px; elemen penting tidak tertutup safe area UI TikTok.

### MVP-03 — Minimal 2 avatar tampil bersamaan
- **Prosedur:** 1) Mulai match (simulasi atau LIVE). 2) Masukkan 2 pemain (JOIN dari dua akun/simulasi). 3) Amati arena.
- **Hasil diharapkan:** Dua avatar tampil bersamaan di arena, masing-masing berlabel username yang benar dan berada di timnya (RED/BLUE), bergerak/beranimasi idle, tidak menumpuk di titik yang sama.

### MVP-04 — Perintah JOIN bekerja
- **Prosedur:** 1) Pada fase JOIN, kirim chat `JOIN` dari akun penonton. 2) Ulangi varian `join`, `!JOIN`, `!join` dari akun lain. 3) Kirim JOIN lagi dari akun pertama dalam < 5 detik.
- **Hasil diharapkan:** Setiap varian diterima (case-insensitive, prefix `!` opsional); pemain masuk registry dan arena/antrean; JOIN berulang dalam cooldown 5 detik ditolak tanpa avatar ganda.

### MVP-05 — Username tampil benar
- **Prosedur:** 1) Masukkan pemain dengan username pendek, panjang, dan mengandung angka/underscore. 2) Periksa label avatar, leaderboard, layar RESULT.
- **Hasil diharapkan:** Username persis seperti akun TikTok (kapitalisasi dipertahankan untuk tampilan); username panjang dipotong rapi (ellipsis) tanpa merusak layout; tidak ada username kosong/`undefined`.

### MVP-06 — Pembagian tim RED/BLUE bekerja
- **Prosedur:** 1) Masukkan pemain bergantian dengan JOIN biasa. 2) Masukkan pemain dengan perintah `RED` lalu `BLUE`. 3) Isi sampai melebihi 12 per tim.
- **Hasil diharapkan:** JOIN biasa menyeimbangkan tim; perintah RED/BLUE menempatkan sesuai permintaan selama slot ada; batas 12 per tim dan 24 aktif tidak pernah terlampaui, kelebihan masuk antrean registry.

### MVP-07 — Match berjalan otomatis
- **Prosedur:** 1) Mulai dari IDLE dengan minimal 2 pemain. 2) Tanpa menyentuh apa pun, rekam waktu tiap pergantian fase selama satu match penuh.
- **Hasil diharapkan:** Urutan CHALLENGE 15 → JOIN 15 → MATCH/TROLL_BATTLE 45 → REVENGE 30 → FINAL_CHAOS 15 → RESULT 10 berjalan sendiri (toleransi ±1 detik per fase, total ±130 detik), banner dan timer fase selalu sesuai state.

### MVP-08 — Minimal 6 prank berfungsi
- **Prosedur:** 1) Picu enam prank berbeda dari daftar kanonis (GIANT_HEAD, TINY_BODY, CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET, WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL) lewat perintah/gift/simulasi. 2) Amati target, durasi, dan berakhirnya efek.
- **Hasil diharapkan:** Minimal 6 prank tampil jelas, mengenai target yang benar, berakhir sesuai durasi `config/pranks.json`, dan avatar kembali normal sesudahnya; cooldown prank 8 detik/pengirim ditegakkan.

### MVP-09 — Revenge berfungsi
- **Prosedur:** 1) Kenai pemain A dengan prank selama MATCH. 2) Masuk fase REVENGE; A mengirim `REVENGE`. 3) A mengirim `REVENGE` kedua dalam fase yang sama. 4) Pemain yang tidak pernah kena prank mencoba `REVENGE` (bila aturan melarang).
- **Hasil diharapkan:** Revenge pertama A membalas ke penyerang/rivalnya dengan efek terlihat; revenge kedua ditolak (maks 1x/fase/pemain); perilaku pemain tak berhak sesuai dokumen 02 dan dilog.

### MVP-10 — Gift diproses dari TikTok nyata
- **Prosedur:** 1) LIVE test nyata dengan TikFinity berjalan. 2) Penonton mengirim gift yang sudah terpetakan di `config/gifts.json` (ID nyata dari fixture Phase 0; contoh `UNVERIFIED_GIFT_ID` yang `enabled: false` tidak dihitung). 3) Periksa log bridge dan game.
- **Hasil diharapkan:** Event gift diterima bridge dari `ws://127.0.0.1:21213/`, ternormalisasi, tercatat di log dengan pengirim dan tier; tidak ada field yang ditebak di luar fixture.

### MVP-11 — Gift memicu efek yang benar, bukan kemenangan
- **Prosedur:** 1) Catat skor semua pemain. 2) Kirim gift tiap tier yang terpetakan (1 Small Prank, 2 Transformation, 3 Major Sabotage, 4 Ultimate Chaos) sesuai ketersediaan. 3) Bandingkan efek di layar dan skor sesudahnya. 4) Kirim gift yang sama lagi sebelum cooldown tier habis (5/10/20/45 detik).
- **Hasil diharapkan:** Efek sesuai mapping tier dan target mode config; **skor kemenangan tidak berubah karena gift**; pengiriman dalam cooldown tier ditahan sesuai aturan; gift tak dikenal tidak crash dan tidak memicu efek karangan.

### MVP-12 — Event bersamaan tertangani
- **Prosedur:** 1) Suntik/kirim banyak event nyaris bersamaan: JOIN massal, TROLL beruntun, gift, like banjir (simulasi beban atau LIVE ramai). 2) Amati queue, FPS, dan arena.
- **Hasil diharapkan:** Maks 12 efek aktif bersamaan; queue tidak melewati 500; prioritas SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC dihormati; game tidak crash dan fase tetap berjalan; event-to-screen lokal terukur (target < 500 ms).

### MVP-13 — Anti-duplicate bekerja
- **Prosedur:** 1) Kirim event gift yang sama (id sama) dua kali lewat replay fixture. 2) Kirim JOIN dan VOTE berulang cepat dari akun sama.
- **Hasil diharapkan:** Efek gift hanya terjadi sekali; tidak ada avatar ganda; suara vote hanya satu per penonton; duplikat tercatat di log/metrik sebagai dibuang.

### MVP-14 — Leaderboard benar
- **Prosedur:** 1) Mainkan match contoh dengan hasil yang bisa dihitung tangan (challenge, voting, counter, activity diketahui). 2) Bandingkan leaderboard personal dan skor tim dengan hitungan bobot Challenge 30% / Voting 30% / Counter 25% / Activity 15%.
- **Hasil diharapkan:** Urutan dan angka leaderboard cocok dengan hitungan; gift tidak masuk hitungan; leaderboard terbarui selama match tanpa menghalangi arena.

### MVP-15 — Hasil akhir (RESULT) diumumkan benar
- **Prosedur:** 1) Selesaikan match contoh MVP-14 sampai RESULT. 2) Periksa layar hasil selama fase RESULT 10 detik.
- **Hasil diharapkan:** Pemenang personal dan tim yang diumumkan sama dengan leaderboard akhir; rival utama ditampilkan; tidak ada skor yang berubah sesudah RESULT dimulai kecuali aturan dokumen 15 menentukan lain.

### MVP-16 — Reset otomatis antar-match
- **Prosedur:** 1) Selesai satu match penuh. 2) Tanpa restart aplikasi, biarkan match berikutnya mulai. 3) Periksa pemain, efek, cooldown, skor, like meter.
- **Hasil diharapkan:** Match baru mulai bersih: tidak ada efek/sisa skor/cooldown match lama; pemain antre naik mengisi slot; siklus bisa berulang minimal 3 match berturut-turut tanpa campur tangan.

### MVP-17 — Recovery koneksi bekerja
- **Prosedur:** 1) Di tengah match, matikan TikFinity; tunggu 30 detik; hidupkan lagi. 2) Di match lain, matikan bridge; tunggu; hidupkan lagi. 3) Amati status di layar dan log.
- **Hasil diharapkan:** Game tidak crash pada kedua kasus; status koneksi jujur (RECONNECTING/banner sumber event mati); match lanjut atau berhenti terkendali; sesudah layanan hidup lagi, event mengalir kembali tanpa restart game; tidak ada event basi (> TTL 30 detik) yang tiba-tiba dieksekusi.

### MVP-18 — Logging cukup untuk rekonstruksi
- **Prosedur:** 1) Ambil log satu match penuh. 2) Dari log saja, jawab: siapa saja join dan timnya, prank/gift apa terjadi dari siapa ke siapa, bagaimana skor akhir terbentuk, kapan fase berganti, adakah error/duplikat dibuang.
- **Hasil diharapkan:** Semua pertanyaan terjawab dari log bridge + game; timestamp konsisten; tidak ada kredensial/data sensitif di log.

### MVP-19 — LIVE test tanpa crash tak tertangani
- **Prosedur:** 1) LIVE test nyata minimal satu sesi penuh (target: minimal 3 match berturut-turut) dengan penonton asli memakai JOIN/TROLL/COUNTER/REVENGE/VOTE dan gift. 2) Catat setiap insiden.
- **Hasil diharapkan:** Tidak ada crash tak tertangani; kegagalan eksternal (TikFinity/jaringan) tertangani sesuai MVP-17; sesi selesai karena keputusan host, bukan karena aplikasi mati.

---

## 2. Kriteria per fase (ringkas)

Rincian fase ada di dokumen 27; ringkasan gerbangnya:

### Phase 0 — Environment Validation
- Versi Godot 4.4.x dan Node.js 24.x tercatat.
- Fixture raw chat + gift dari TikFinity PC Sean tersimpan, atau kegagalan endpoint terbukti dengan error persis.
- Status tiap asumsi TikFinity dinyatakan: terbukti / `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Canvas 1080x1920 tampil benar di OBS/TikTok LIVE Studio.

### Phase 1 — Technical Foundation
- Handshake bridge↔Godot protocol 1.0 di `ws://127.0.0.1:8765` sukses dua arah urutan start.
- Reconnect otomatis + heartbeat terbukti; pesan rusak ditolak tanpa crash.
- Enam config JSON terbaca dan tervalidasi; config rusak gagal startup dengan pesan jelas.
- Tes `node:test` dan tes state machine (BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR) lulus.

### Phase 2 — Core Game
- Arena portrait + minimal 2 avatar bernama tampil.
- Batas 24 aktif (12 RED, 12 BLUE) dan antrean registry terbukti.
- Siklus fase 15/15/45/30/15/10 otomatis minimal 2 putaran; reset bersih.

### Phase 3 — Gameplay
- Minimal 6 prank berfungsi (target 12), counter window 5 detik, revenge 1x/fase/pemain.
- Perintah JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE bekerja (simulasi).
- Skor 30/30/25/15 terbukti hitungan tangan; gift terbukti tidak menambah skor.
- Leaderboard, RESULT, like meter 500/60 berfungsi.

### Phase 4 — TikTok Integration
- JOIN dan gift nyata dari LIVE test masuk game lewat normalisasi berbasis fixture.
- Queue 500/TTL 30/prioritas, dedup, rate limiting terbukti tes otomatis.
- Recovery TikFinity dan bridge terbukti; tidak ada field payload karangan.

### Phase 5 — UI/Effects
- Uji baca 360 px dan safe area lulus semua fase.
- 12 prank terlihat berbeda; profiling 24 karakter + 12 efek tercatat (target 60 FPS).
- Audio tidak clipping; tidak ada placeholder di jalur utama.

### Phase 6 — Testing
- Suite tes otomatis hijau dari checkout bersih; beban dan soak (minimal 2 jam simulasi) tanpa crash.
- Chaos TikFinity/bridge pulih sendiri.
- 19 butir MVP bagian 1 diperiksa dengan bukti.

### Phase 7 — Production
- Runbook terbukti: dari PC dingin sampai JOIN nyata hanya mengikuti dokumen.
- Build rilis Godot 4.4 + bridge Node.js 24 LTS + rollback tersedia.
- Evaluasi LIVE pertama tercatat; target performa diperbarui dari data nyata.

## 3. Format catatan verifikasi

```markdown
| Butir | Tanggal | Build | Verifikator | Bukti | Hasil |
|---|---|---|---|---|---|
| MVP-01 | 2026-..-.. | v0.x | nama | log/screenshot path | LULUS/GAGAL |
```

Catatan verifikasi disimpan bersama laporan fase (mis. `docs/validation/`) dan dirujuk dari `PROGRESS.md`.
