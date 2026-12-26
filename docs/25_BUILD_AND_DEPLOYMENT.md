# 25 — BUILD AND DEPLOYMENT

> Acuan nilai: `CANONICAL-CONSTANTS.md`. Godot 4.4 stable GDScript renderer Compatibility; Node.js 24 LTS, `ws`, `node:test`; TikFinity `ws://127.0.0.1:21213/` COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; bridge → Godot `ws://127.0.0.1:8765`, `protocol_version` `"1.0"`; canvas 1080x1920 portrait 9:16, stretch `canvas_items`, aspect `keep`; target 60 FPS, event-to-screen <500 ms, maks 24 karakter, maks 12 efek (target awal wajib profiling, dokumen 23).

## 0. Catatan lingkungan

- **Godot belum terpasang di VM Kit.** Build, uji visual, dan LIVE dijalankan di **PC Windows Sean**. Dokumen ini tidak mengklaim langkah Godot sudah teruji di VM.
- Semua proses (TikFinity, bridge, Godot, OBS/TikTok LIVE Studio) berjalan di PC yang sama; komunikasi hanya lewat `127.0.0.1`.
- Perintah terminal di bawah ditulis untuk PowerShell Windows (target Sean) dengan padanan bila perlu. ASUMSI shell Sean PowerShell; sesuaikan bila memakai Command Prompt/Git Bash, isi perintahnya sama.

## 1. Lima belas tahap deployment lokal

### Tahap 1 — Install tools

- Godot 4.4 stable (versi persis kanonis; jangan lompat versi minor tanpa mencatat dan menguji ulang WebSocketPeer).
- Node.js 24 LTS dari nodejs.org; verifikasi:

```powershell
node --version   # diharapkan v24.x
npm --version
git --version
```

- TikFinity Desktop terpasang dan akun LIVE Sean siap. Ketersediaan Event API di alamat kanonis tetap `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai tahap 11 membuktikannya di PC ini.
- OBS Studio dan/atau TikTok LIVE Studio, salah satu yang akan dipakai siaran.

### Tahap 2 — Ambil repo

```powershell
git clone <url-repo-troll-wars> troll-wars
cd troll-wars
git status
```

URL repo diisi dari sumber resmi proyek; jangan mengarang URL. Pastikan struktur sesuai dokumen 19 (`docs/ game/ bridge/ config/ tests/ assets/`).

### Tahap 3 — Siapkan proyek Godot

- Buka Godot 4.4 → Import → pilih `game/project.godot`.
- Periksa Project Settings: renderer Compatibility, window 1080x1920, stretch mode `canvas_items`, aspect `keep`.
- Jalankan scene utama sekali (F6/F5) untuk memastikan proyek terbuka tanpa error impor. Tanpa bridge, game harus menunjukkan state CONNECTING/IDLE yang wajar, bukan crash.

### Tahap 4 — Siapkan Node

Pastikan Node 24 LTS aktif (bila memakai version manager, pilih 24). `node --version` harus `v24.x` sebelum lanjut; versi lain = berhenti dan samakan dulu agar perilaku `node:test` dan `ws` konsisten.

### Tahap 5 — Install dependencies bridge

```powershell
cd bridge
npm install ws
```

MVP hanya bergantung pada `ws` (dokumen 20). Bila `package.json` sudah ada di repo, cukup `npm install` dan periksa tidak ada dependency database/asing yang menyelinap. `node_modules/` tidak di-commit.

### Tahap 6 — Konfigurasi

- Periksa `config/game_config.json`, `config/gift_mapping.json`, `config/prank_config.json`: nilai default sama dengan konstanta kanonis (fase 15/15/45/30/15/10, skor 30/30/25/15, queue 500 TTL 30, cooldown kanonis, like 500/cooldown 60, maks 24/12).
- `gift_mapping.json` hanya berisi pemetaan terverifikasi; kosong/belum terpetakan lebih baik daripada tebakan gift ID/harga.
- Bila ada `.env` lokal (token kelak), buat dari `example.env`, isi lokal, jangan commit.

### Tahap 7 — Konfigurasi TikFinity

- Jalankan TikFinity Desktop, masuk akun yang akan LIVE.
- Aktifkan fitur event/WebSocket bila aplikasi menyediakannya. Nama menu/pengaturan persisnya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` — catat langkah yang benar-benar bekerja di PC Sean ke dokumen ini sesudah terbukti, jangan menyalin tebakan dari internet sebagai fakta.
- TikFinity harus berjalan sebelum bridge start agar koneksi `ws://127.0.0.1:21213/` langsung berhasil; bridge tetap wajib bisa reconnect bila urutan terbalik.

### Tahap 8 — Jalankan bridge

```powershell
cd bridge
node src/index.js
```

(ASUMSI entry point `src/index.js` sesuai dokumen 19; bila `package.json` menyediakan script, `npm start` setara.) Log operasional harus menunjukkan: config valid, server Godot mendengarkan `127.0.0.1:8765`, dan status koneksi TikFinity. Config tidak valid = bridge menolak start; perbaiki config, jangan memaksa.

### Tahap 9 — Jalankan Godot

- Jalankan scene utama dari editor, atau build ekspor Windows (tahap 14 catatan ekspor). Untuk LIVE, build ekspor lebih stabil daripada editor (ASUMSI; putuskan sesudah uji di PC Sean).
- Jendela game 1080x1920 portrait; jangan mengubah ukuran jendela di tengah LIVE.

### Tahap 10 — Hubungkan WebSocket

- Godot (WebSocketPeer) `connect_to_url("ws://127.0.0.1:8765")`, `poll()` tiap `_process`.
- Bridge log mencatat klien Godot terhubung; Godot berpindah CONNECTING → IDLE.
- Bila refused: ikuti troubleshooting dokumen 26 (bridge belum jalan/port bentrok/bind salah).

### Tahap 11 — Verifikasi ujung-ke-ujung

1. Kirim chat uji dari akun penonton kedua (ASUMSI tersedia) berisi `JOIN` saat fase JOIN, atau gunakan mode uji/fixture bila ada.
2. Periksa: event masuk log bridge, pemain tampil di Godot, username terbaca.
3. Uji gift terkecil yang tersedia hanya bila Sean menyetujui biaya uji; selain itu gunakan fixture/mock. Gift harus memicu prank tier sesuai pemetaan terverifikasi dan tidak mengubah skor.
4. Rekam fixture aktual tersanitasi dari sesi ini (dokumen 24 §7) — inilah yang mengubah status field dari `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
5. Ukur kasar event-to-screen: harus terasa seketika; angka resmi dari profiling dokumen 23.

### Tahap 12 — Jalankan test

```powershell
cd troll-wars
node --test tests/unit/
node --test tests/integration/
```

Load test (`tests/load/`) dijalankan sebelum LIVE pertama dan sesudah perubahan queue/cooldown/parser, bukan wajib tiap LIVE. Semua test lulus adalah syarat checklist §3.

### Tahap 13 — Siapkan OBS

- Canvas OBS 1080x1920 portrait.
- Source: tangkap jendela Godot (Window Capture) memenuhi canvas; kunci posisi/ukuran source agar tidak bergeser.
- Audio: suara game + mikrofon host seimbang; uji rekaman 1 menit dan dengarkan.
- Scene cadangan "Sebentar" (ASUMSI) untuk gangguan teknis agar layar tidak kosong.

### Tahap 14 — Siapkan TikTok LIVE Studio

- Bila siaran lewat TikTok LIVE Studio: canvas portrait 1080x1920, tangkap jendela Godot sama seperti OBS, periksa area aman UI TikTok tidak menutup skor/username (dokumen 24 §5, 26).
- Pilih satu jalur siaran per sesi (OBS atau LIVE Studio); jangan keduanya menangkap bersamaan tanpa alasan.
- Catatan ekspor Godot: preset Windows di `game/export_presets.cfg`; hasil `.exe/.pck` tidak di-commit (dokumen 19). Build ekspor diuji terpisah dari editor sebelum dipakai LIVE.

### Tahap 15 — LIVE testing bertahap

1. Sesi uji tertutup/terbatas: jalankan 3 match penuh (130 detik/match) dengan penonton uji, catat log + analytics.
2. LIVE publik pertama dinyatakan sesi validasi: pantau queue overflow, rejection, koneksi; siapkan rencana berhenti (scene cadangan, match dihentikan host).
3. Sesudah sesi: buat ringkasan sesi (dokumen 21), rekam fixture baru, catat temuan ke PROGRESS, buat test case dari bug yang ditemukan.
4. Eksperimen A/B/C (dokumen 24 §6) hanya sesudah baseline stabil; jangan mengubah variabel saat sistem dasar belum terbukti.

## 2. Lingkungan: dev / local / production / shutdown

| Lingkungan | Arti di proyek ini | Aturan |
|---|---|---|
| Dev | menulis kode/test di repo, mock TikFinity, fixture | boleh port uji terpisah; tidak menyentuh akun LIVE |
| Local (uji) | semua proses di PC Sean tanpa siaran publik | verifikasi tahap 11; fixture direkam di sini |
| Production | LIVE publik sungguhan | hanya build/config yang lulus checklist §3; tidak ada edit kode di tengah LIVE |
| Shutdown | urutan berhenti di bawah | selalu, termasuk sesudah LIVE gagal |

Urutan start production: TikFinity → bridge → Godot → OBS/LIVE Studio → mulai siaran → match pertama.
Urutan shutdown: akhiri match/siaran → tutup OBS/LIVE Studio → tutup Godot → hentikan bridge (Ctrl+C, tunggu log sesi selesai) → tutup TikFinity → buat ringkasan sesi + backup log/analytics sesuai retensi dokumen 21/22.

## 3. Checklist pra-LIVE

- [ ] `node --version` v24.x; Godot 4.4; repo bersih dari perubahan setengah jadi.
- [ ] `node --test tests/unit/` dan `tests/integration/` lulus.
- [ ] Config sama konstanta kanonis (atau label eksperimen A/B/C tercatat + config_snapshot siap).
- [ ] TikFinity berjalan dan terhubung; bridge log bersih dari error berulang.
- [ ] Godot terhubung `127.0.0.1:8765`, state IDLE, 1080x1920, username uji terbaca.
- [ ] JOIN uji dan (bila disetujui) gift uji memicu efek benar; skor tidak berubah oleh gift.
- [ ] OBS/LIVE Studio canvas 1080x1920, source terkunci, audio host + game seimbang, scene cadangan siap.
- [ ] Ruang disk cukup untuk log/analytics/rekaman; folder log dapat ditulis.
- [ ] Block list host termuat; rencana moderasi dan penghentian match dipahami host.
- [ ] Aplikasi lain yang membebani PC ditutup; profiling beban (23) tidak menunjukkan degradasi tingkat 4.
- [ ] Rencana fixture: tahu cara merekam payload aktual tersanitasi sesudah sesi.

## 4. Edge case deployment

- **Port 8765 bentrok** (bridge lama masih jalan): hentikan proses lama; jangan ganti port diam-diam karena Godot dan dokumen mengacu 8765.
- **TikFinity update mengubah perilaku:** sesi pertama sesudah update = sesi validasi ulang tahap 11 + fixture baru.
- **Windows Firewall bertanya:** izinkan hanya jaringan lokal/pribadi seperlunya; bridge bind `127.0.0.1` tidak butuh akses masuk dari jaringan lain.
- **Build ekspor berbeda perilaku dari editor:** uji build ekspor itu sendiri sebelum LIVE; jangan menganggap editor lulus = ekspor lulus.
- **Config eksperimen tertinggal:** checklist memeriksa label eksperimen; sesudah eksperimen selesai kembalikan default kanonis.

## 5. Acceptance criteria

- [ ] Kelima belas tahap dapat diikuti orang lain di PC Windows bersih sampai verifikasi ujung-ke-ujung berhasil.
- [ ] Perintah terminal persis dan teruji di PC Sean; langkah TikFinity yang terbukti dicatat menggantikan status `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` hanya untuk bagian yang terbukti.
- [ ] Start/shutdown berurutan tanpa proses yatim memegang port 8765/21213.
- [ ] Checklist pra-LIVE terisi penuh sebelum LIVE publik pertama dan eksperimen A/B/C.
