# 23 — PERFORMANCE REQUIREMENTS

> Acuan nilai: `CANONICAL-CONSTANTS.md`. **Semua target di dokumen ini adalah target awal dan WAJIB profiling** di PC Windows Sean sebelum disebut tercapai. Godot 4.4 stable GDScript renderer Compatibility; Node.js 24 LTS `ws`; canvas 1080x1920; pemain aktif maks 24 (12/tim); efek aktif bersamaan maks 12; queue maks 500 TTL 30 detik; event-to-screen < 500 ms lokal; 60 FPS.

## 1. Prinsip

1. Angka target bukan klaim. Belum ada pengukuran di PC Sean; dokumen ini menetapkan target + cara ukur, bukan hasil.
2. Beban desain maksimum yang diuji: 24 karakter tampil, 12 efek prank aktif bersamaan, queue penuh 500, burst chat/gift. Lulus di beban ringan tidak berarti lulus.
3. Siaran adalah produknya: FPS game yang bagus tetapi OBS/TikTok LIVE Studio tersendat tetap gagal. Ukur bersama tumpukan siaran nyata.
4. Degradasi visual lebih baik daripada frame drop: kurangi efek sebelum mengorbankan keterbacaan username/skor.

## 2. Tabel target awal (wajib profiling)

| # | Metrik | Target awal | Cara ukur |
|---|---|---|---|
| 1 | FPS Godot saat beban maks (24 karakter, 12 efek) | 60 FPS stabil, frame time p95 ≤ 16,7 ms | Godot profiler + overlay FPS; rekam sesi uji 5 menit beban maks |
| 2 | Frame time terburuk (spike) | tidak ada spike > 50 ms berulang (ASUMSI ambang) | Godot profiler per frame; tandai spike saat prank mulai |
| 3 | Rendering 1080x1920 Compatibility | GPU tidak jenuh; draw call terkendali (ASUMSI catat angka dasar dulu, target sesudah baseline) | Godot monitor (draw calls, primitives) + Task Manager GPU |
| 4 | Event-to-screen latency lokal | < 500 ms dari event diterima bridge sampai efek terlihat di Godot | timestamp bridge saat terima vs timestamp Godot saat efek mulai; uji 100 event, laporkan median + p95 |
| 5 | WebSocket bridge→Godot latency | bagian dari #4; ASUMSI alokasi < 50 ms lokal | ping/pong aplikasi atau selisih timestamp kirim/terima jam sama (satu PC) |
| 6 | Queue latency | event prioritas GIFT/PLAYER_COMMAND tidak menunggu > 1 detik pada burst uji (ASUMSI) | log waktu masuk vs keluar queue per prioritas |
| 7 | Throughput event bridge | menelan burst uji dokumen 24 tanpa crash dan tanpa membuang SYSTEM/MATCH_STATE | load test: catat diterima/ditolak/overflow per prioritas |
| 8 | Pemain tampil | 24 karakter + label username terbaca di 1080x1920 | uji visual beban maks + tangkapan layar |
| 9 | Efek bersamaan | 12 efek aktif tanpa melanggar #1 | paksa 12 prank bersamaan di sesi uji |
| 10 | Memory Godot | ASUMSI < 1 GB selama sesi 2 jam, tanpa pertumbuhan monoton (bocor) | Task Manager / Godot monitor tiap 10 menit |
| 11 | Memory bridge (Node) | ASUMSI < 300 MB selama sesi 2 jam; registry antrean dibersihkan | `process.memoryUsage()` dicatat berkala ke log operasional |
| 12 | CPU total (Godot + bridge + OBS/LIVE Studio) | ASUMSI < 80% berkelanjutan di PC Sean agar siaran tidak tersendat | Task Manager selama uji siaran penuh |
| 13 | Waktu start | bridge siap < 5 detik, Godot ke IDLE < 10 detik (ASUMSI) | ukur manual 3x, catat median |
| 14 | Reconnect | putus TikFinity/Godot terdeteksi dan pulih otomatis tanpa restart manual (target waktu ASUMSI < 10 detik sesudah sumber kembali) | cabut/sambung simulasi dokumen 24/26 |

Target bertanda ASUMSI adalah titik awal negosiasi dengan data profiling, bukan janji. Mengubah target sesudah profiling wajib mencatat angka ukur dan alasannya di dokumen ini.

## 3. Budget per frame (60 FPS = 16,7 ms)

Alokasi awal ASUMSI untuk Godot, divalidasi profiler:

| Bagian | Budget |
|---|---|
| Poll WebSocket + parse event masuk | ≤ 1 ms (batasi event diproses per frame; sisanya frame berikut) |
| Update karakter/animasi 24 pemain | ≤ 4 ms |
| Efek prank/particle 12 efek | ≤ 4 ms |
| UI/HUD/scoreboard | ≤ 1 ms (update hanya saat nilai berubah) |
| Rendering | sisa budget; jaga draw call rendah, tekstur seperlunya |
| Cadangan spike | ≥ 2 ms tidak teralokasi |

Aturan turunan:

- `WebSocketPeer.poll()` tiap `_process` (kanonis), tetapi pemrosesan paket dibatasi per frame (ASUMSI maks 20 event/frame) agar burst tidak membekukan satu frame.
- Tidak ada alokasi besar berulang per frame (string username, array baru) di jalur panas; label diperbarui saat berubah saja.
- Particle per efek dibatasi config; 12 efek × particle tak terbatas adalah cara tercepat membunuh FPS.

Budget bridge (Node): event loop tidak boleh terblokir pekerjaan sinkron panjang; parse + normalisasi + queue per event harus jauh di bawah 1 ms rata-rata (ASUMSI, ukur). Tulis log di-buffer (dokumen 21), bukan fsync per baris.

## 4. Metode profiling Godot

1. Jalankan scene beban maks (24 karakter, 12 efek) di PC Sean, resolusi 1080x1920, renderer Compatibility — bukan di VM Kit (Godot belum terpasang di VM Kit; target PC Windows Sean).
2. Buka Godot Debugger → Profiler: rekam minimal 60 detik beban maks + 60 detik gameplay biasa. Catat frame time rata-rata/p95/spike dan fungsi teratas.
3. Pantau Monitors: FPS, draw calls, primitives, memory. Catat nilai dasar (baseline) sebelum optimasi apa pun.
4. Uji bersama OBS/TikTok LIVE Studio menangkap jendela game seperti siaran sungguhan; FPS di editor tanpa siaran tidak mewakili LIVE.
5. Ulangi sesudah setiap perubahan visual besar (efek baru, font, latar). Simpan catatan hasil (tanggal, spesifikasi PC, angka) di `PROGRESS.md` atau lampiran dokumen ini — bukan hanya "terasa lancar".

## 5. Metode profiling Node (bridge)

1. Jalankan load test dokumen 24 (burst JOIN/gift, overflow 500, reconnect) sambil mencatat: event/detik diterima, ditolak per alasan, queue latency per prioritas, `process.memoryUsage()`, dan event loop delay (ASUMSI memakai `perf_hooks.monitorEventLoopDelay` bawaan Node 24).
2. Ukur event-to-screen ujung-ke-ujung: bridge mencatat `ts` terima, Godot mencatat `ts` efek mulai, keduanya satu PC sehingga jam sama. Laporkan median + p95 dari ≥100 event, bukan satu contoh tercepat.
3. Profil CPU hanya bila ada gejala: `node --cpu-prof` pada sesi uji (bukan saat LIVE) lalu baca hasilnya; jangan mengoptimasi membabi buta.
4. Uji sesi panjang (ASUMSI 2 jam simulasi event) untuk memory leak registry/queue/log buffer.

## 6. Degradasi bertahap bila FPS turun

Pemicu ASUMSI: FPS rata-rata 3 detik < 50 atau frame time p95 > 20 ms berkelanjutan. Turun satu tingkat, tahan minimal 10 detik sebelum turun lagi, naik kembali hanya sesudah FPS stabil di atas 58 selama 10 detik (histeresis anti-ayun).

| Tingkat | Tindakan | Yang tidak boleh dikorbankan |
|---|---|---|
| 0 Normal | 24 karakter, 12 efek, particle penuh | — |
| 1 | Kurangi jumlah particle per efek (ASUMSI 50%), matikan efek latar dekoratif | label username, skor, timer fase |
| 2 | Efek aktif bersamaan maks 8 (prank berikutnya antre/ditolak tercatat), animasi karakter disederhanakan | keterbacaan tim RED/BLUE |
| 3 | Efek aktif maks 4, particle minimal, bayangan/transparansi mahal dimatikan | hasil match dan banner fase tetap jelas |
| 4 Darurat | Efek visual prank diganti penanda sederhana (ikon + teks), game logika tetap jalan penuh | pertandingan tidak berhenti karena visual |

- Degradasi dicatat di log operasional (tingkat, waktu, FPS pemicu) agar laporan sesi jujur.
- Degradasi tidak mengubah skor, cooldown, atau hasil match — murni visual.
- Bila tingkat 4 sering tercapai di PC Sean, itu temuan profiling: turunkan beban desain (particle/tekstur) permanen, bukan mengandalkan degradasi tiap LIVE.

## 7. Edge case performa

- **Burst sesudah fase berganti:** JOIN/VOTE massal tepat di awal fase; queue 500 + TTL 30 + prioritas menjaga SYSTEM/MATCH_STATE, tetapi uji harus membuktikan event sah tidak ikut kedaluwarsa massal.
- **Username sangat panjang/emoji gabungan:** pemotongan grapheme (dokumen 22) juga melindungi layout dari hitung ulang mahal.
- **12 efek yang sama persis bersamaan** (mis. TOMATO_RAIN ×12): uji kasus terburuk per prank, bukan campuran ringan saja.
- **Sesi LIVE panjang:** memory registry penonton antre tak terbatas harus dibersihkan berkala (dokumen 20 §7); ukur di uji 2 jam.
- **PC Sean menjalankan aplikasi lain** (browser, TikFinity, OBS): profiling wajib dengan tumpukan nyata itu, bukan PC kosong.

## 8. Acceptance criteria

- [ ] Baseline profiling Godot + Node tercatat dengan angka (bukan kesan) di PC Sean pada beban 24 karakter/12 efek.
- [ ] Event-to-screen median dan p95 < 500 ms pada ≥100 event uji lokal.
- [ ] FPS 60 stabil (p95 frame ≤ 16,7 ms) pada beban maks bersama aplikasi siaran, atau degradasi §6 terbukti menjaga keterbacaan dan tercatat.
- [ ] Memory Godot dan bridge tidak tumbuh monoton pada uji sesi panjang.
- [ ] Queue burst uji tidak membuang event SYSTEM/MATCH_STATE.
- [ ] Target ASUMSI yang berubah sesudah profiling diperbarui di dokumen ini beserta angka ukurnya.
