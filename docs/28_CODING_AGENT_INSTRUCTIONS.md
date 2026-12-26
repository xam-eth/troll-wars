# 28 — CODING AGENT INSTRUCTIONS — TROLL WARS

Dokumen ini mengikat setiap coding agent (manusia atau AI) yang mengerjakan TROLL WARS. Melanggar aturan di sini = pekerjaan ditolak, sebagus apa pun kodenya.

Nilai kanonis: `CANONICAL-CONSTANTS.md`. Bahasa dokumen: Indonesia. Identifier/class/file/API: Inggris. Label hal belum terverifikasi: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

## 1. Urutan baca dokumen (wajib, sebelum menulis kode)

Baca berurutan; jangan melompat ke dokumen sistem sebelum fondasinya:

1. `README.md` — ringkasan, status, first task.
2. `docs/CANONICAL-CONSTANTS.md` — nilai yang tidak boleh dilanggar.
3. `docs/PROGRESS.md` — status tiap dokumen/pekerjaan.
4. `docs/00_PROJECT_OVERVIEW.md` — tujuan dan batas proyek.
5. `docs/01_GAME_DESIGN_DOCUMENT.md` — desain game utuh.
6. `docs/27_IMPLEMENTATION_ROADMAP.md` — fase saat ini dan gerbangnya.
7. `docs/29_ACCEPTANCE_CRITERIA.md` — definisi lulus MVP dan per fase.
8. `docs/30_DECISION_LOG.md` — keputusan yang sudah diambil dan alasannya.
9. Dokumen sistem yang relevan dengan tugas: 02 gameplay, 03 state machine, 04 ekonomi, 05 UI/UX, 06 visual/audio, 07 arsitektur, 08 Godot, 09 bridge, 10 TikFinity, 11 protocol, 12 normalisasi, 13 gift mapping, 14 pemain/sesi, 15 skor, 16 queue/rate limiting, 17 error/recovery, 18 config, 19 struktur folder, 20 data model, 21 logging, 22 keamanan, 23 performa, 24 testing, 25 build, 26 troubleshooting.
10. `docs/31_GLOSSARY.md` bila ada istilah yang belum jelas — jangan menebak arti istilah proyek.

Bila dua dokumen bertentangan: `CANONICAL-CONSTANTS.md` menang atas semuanya; sesudah itu dokumen sistem yang lebih spesifik menang atas yang umum; konflik yang tidak bisa diputuskan sendiri wajib dilaporkan, bukan dipilih diam-diam.

## 2. Lima belas aturan mengikat

### Aturan 1 — Baca README, arsitektur, dan dokumen sistem sebelum bekerja
Tidak ada tugas yang dimulai dari ingatan. Buka `README.md`, dokumen 07 (arsitektur), dan dokumen sistem tugasmu. Sebutkan di laporan awal dokumen apa saja yang sudah dibaca.

### Aturan 2 — Jangan mengubah desain tanpa decision log
Perubahan desain (gameplay, fase, skor, protocol, arsitektur, teknologi) wajib entri baru di `docs/30_DECISION_LOG.md` **sebelum atau bersamaan** dengan perubahan kode, lengkap dengan konteks, opsi, alasan, dan trade-off. Kode yang mengubah desain tanpa decision log ditolak.

### Aturan 3 — Jangan mengasumsikan API
Terutama TikFinity: endpoint `ws://127.0.0.1:21213/` berstatus community-verified, officially `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; nama field payload hanya boleh dipakai bila ada di fixture raw hasil Phase 0. Jangan mengarang field, gift ID, atau harga gift. API Godot/Node yang belum pasti: periksa dokumentasi resmi versi terkunci (Godot 4.4, Node.js 24 LTS), bukan ingatan versi lain.

### Aturan 4 — Jangan satu file untuk semua logika
Ikuti struktur folder dokumen 19 dan pemisahan tanggung jawab dokumen 07/08/09. Bridge tidak berisi logika gameplay; Godot tidak berisi parsing payload mentah TikFinity; scoring tidak dicampur rendering. File yang membengkak melewati satu tanggung jawab wajib dipecah.

### Aturan 5 — Jangan placeholder mengaku selesai
Stub, mock, TODO, dan efek placeholder harus dilabeli jelas di kode dan laporan. Fitur disebut selesai hanya bila memenuhi definisi selesai (bagian 4). "Sudah ada tombolnya" bukan "fitur selesai".

### Aturan 6 — Jangan melewati testing
Setiap perubahan perilaku disertai tes yang bisa diulang (bridge: `node:test`; game: tes logika/scene sesuai dokumen 24) atau prosedur verifikasi manual tertulis bila otomatis tidak mungkin. Tes yang gagal tidak boleh dihapus/dilemahkan agar hijau; perbaiki kode atau laporkan konfliknya.

### Aturan 7 — Ubah protocol/schema wajib update docs + validator
Mengubah pesan bridge↔Godot (port 8765, JSON, `protocol_version: "1.0"`), skema config, atau bentuk event internal wajib dalam perubahan yang sama: dokumen 11/12/18 diperbarui, validator/parser kedua sisi diperbarui, fixture dan tes diperbarui. Kenaikan `protocol_version` wajib decision log.

### Aturan 8 — Tiap fitur punya acceptance
Sebelum menulis fitur, tulis acceptance-nya (mengacu dokumen 29 dan fase roadmap). Sesudah menulis, buktikan satu per satu. Fitur tanpa acceptance tidak dimulai.

### Aturan 9 — Ringkasan file berubah di setiap laporan
Laporan penyelesaian wajib memuat daftar file dibuat/diubah/dihapus beserta alasan singkat tiap file. Tidak ada perubahan diam-diam di luar daftar itu.

### Aturan 10 — Reproduksi bug dulu sebelum memperbaiki
Bug dilaporkan → buat reproduksi terkecil (fixture replay, tes gagal, langkah manual persis) → baru perbaiki → buktikan reproduksi yang sama kini lulus → tambahkan tes regresi. Perbaikan tanpa reproduksi dianggap tebakan.

### Aturan 11 — Nilai kanonis tidak di-hardcode menyebar
Durasi fase (15/15/45/30/15/10), batas pemain 24 (12/tim), bobot skor 30/30/25/15, queue 500/TTL 30, cooldown, like meter 500/60, target performa: semua dari `config/*.json` yang mencerminkan `CANONICAL-CONSTANTS.md`. Mengubah nilai = ubah config + dokumen kanonis + decision log, bukan angka ajaib di kode.

### Aturan 12 — Gift tidak pernah membeli kemenangan
Gift tier 1–4 hanya memicu intervensi komedi. Kode apa pun yang membuat gift menambah skor kemenangan, membuka slot pemain berbayar, atau memberi keunggulan skor adalah pelanggaran desain (dokumen 04, decision log). Tes wajib membuktikan ini.

### Aturan 13 — Kegagalan eksternal tidak boleh menjatuhkan game
TikFinity mati, bridge mati, payload rusak, banjir event: game harus graceful degradation (dokumen 17) — match lanjut atau berhenti terkendali, status jujur di layar, reconnect otomatis. Crash tak tertangani karena input eksternal adalah bug prioritas tertinggi.

### Aturan 14 — Jangan mengklaim teruji yang belum diuji
Laporan membedakan tegas: terbukti (tes/fixture/log terlampir), teramati sekali, dan `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Angka performa (60 FPS, < 500 ms) adalah target sampai profiling membuktikannya.

### Aturan 15 — Kerjakan fase saat ini, hormati gerbang
Jangan melompat fase roadmap (dokumen 27) atau membangun fitur luar MVP (database, akun, multi-room) tanpa decision log. Pekerjaan di luar ruang lingkup tugas dilaporkan sebagai usulan, bukan dikerjakan diam-diam.

## 3. Format TASK (wajib untuk setiap tugas)

Setiap tugas yang diberikan ke coding agent — dan setiap tugas yang agent buat untuk dirinya — memakai format ini persis:

```markdown
TASK ID: TW-<fase>-<nomor>            (contoh: TW-1-002)
TITLE: <judul singkat>
PHASE: <0-7 sesuai roadmap>
OBJECTIVE: <hasil yang harus ada sesudah tugas, satu-dua kalimat>
CONTEXT: <latar, dokumen yang relevan, keputusan terkait>
IN SCOPE: <yang dikerjakan>
OUT OF SCOPE: <yang sengaja tidak dikerjakan>
PREREQUISITES: <fase/tugas/fixture yang harus sudah ada>
FILES TO CREATE: <daftar path>
FILES TO MODIFY: <daftar path>
DEPENDENCIES: <library, layanan, keputusan>
IMPLEMENTATION NOTES: <batasan kanonis, pola yang wajib diikuti>
TEST CASES: <daftar TC dengan langkah + hasil diharapkan>
ACCEPTANCE CRITERIA: <daftar periksa yang bisa dicentang dengan bukti>
RISKS / UNVERIFIED: <hal berlabel UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION>
COMPLETION REPORT: <diisi sesudah selesai, lihat di bawah>
```

### COMPLETION REPORT (diisi agent sesudah tugas selesai)

```markdown
COMPLETION REPORT — TASK ID: TW-<fase>-<nomor>
STATUS: COMPLETED | PARTIAL | BLOCKED
FILES CREATED: <path + alasan singkat>
FILES MODIFIED: <path + perubahan singkat>
FILES DELETED: <path + alasan>
TESTS RUN: <perintah/prosedur + hasil persis, termasuk yang gagal>
ACCEPTANCE: <tiap kriteria: LULUS/GAGAL + bukti>
DECISION LOG: <entri baru bila ada, atau "tidak ada perubahan desain">
DOCS UPDATED: <dokumen yang diperbarui, atau alasan tidak perlu>
UNVERIFIED REMAINING: <yang masih UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION>
KNOWN ISSUES: <cacat yang diketahui, jangan disembunyikan>
NEXT SUGGESTED TASK: <satu usulan konkret berikutnya>
```

## 4. Definisi selesai (definition of done)

Sebuah tugas/fitur **selesai** hanya bila kelimanya benar:

1. **Jalan** — bisa dijalankan dari keadaan bersih mengikuti instruksi tertulis (bukan hanya di mesin/keadaan penulisnya).
2. **Tes lulus** — tes otomatis terkait hijau dan prosedur verifikasi acceptance terbukti; kegagalan yang tersisa tercatat apa adanya.
3. **Integrasi utuh** — terhubung ke sistem sekitarnya (protocol, config, state machine, logging) tanpa jalur pintas sementara yang tidak dilabeli.
4. **Docs update** — dokumen terdampak, `PROGRESS.md`, dan decision log (bila desain berubah) diperbarui dalam perubahan yang sama.
5. **Acceptance terpenuhi** — setiap kriteria acceptance tugas dicentang dengan bukti yang bisa diperiksa ulang orang lain.

Kurang satu saja = status PARTIAL, dan laporan menyebut persis yang kurang.

## 5. Kebiasaan kerja

- **Perubahan kecil, sering dibuktikan.** Satu tugas satu hasil yang bisa dites; jangan menumpuk seminggu kode tanpa menjalankan apa pun.
- **Event simulasi adalah teman.** Gameplay dikembangkan dan dites dengan fixture/simulasi; LIVE nyata hanya untuk validasi integrasi.
- **Log adalah bukti.** Fitur event/scoring/cooldown wajib meninggalkan log yang cukup untuk merekonstruksi kejadian.
- **Nama Inggris, komentar seperlunya.** Identifier Inggris; komentar menjelaskan *mengapa*, bukan mengulang *apa*; label `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` ditulis persis bila berlaku.
- **Jangan menyentuh file di luar tugas** (termasuk merapikan format file lain) tanpa menyebutnya di laporan.
- **Ragu = berhenti dan tanya/ catat.** Konflik dokumen, API tak jelas, acceptance mustahil: laporkan dengan opsi, jangan pilih diam-diam.

## 6. Larangan ringkas (cek cepat sebelum submit)

- [ ] Tidak ada field TikFinity / gift ID / harga karangan.
- [ ] Tidak ada nilai kanonis yang diubah tanpa config + decision log.
- [ ] Tidak ada gift yang menambah skor kemenangan.
- [ ] Tidak ada placeholder yang diklaim selesai.
- [ ] Tidak ada tes yang dihapus/dilemahkan agar hijau.
- [ ] Tidak ada perubahan protocol/schema tanpa docs + validator.
- [ ] Tidak ada klaim performa/teruji tanpa angka/bukti.
- [ ] Laporan memuat file berubah, tes yang dijalankan, dan sisa UNVERIFIED.
