# 26 — TROUBLESHOOTING

> Acuan nilai: `CANONICAL-CONSTANTS.md`. Godot 4.4 GDScript Compatibility; Node.js 24 LTS `ws`; TikFinity `ws://127.0.0.1:21213/` COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, payload `{event, data}` field `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; bridge → Godot `ws://127.0.0.1:8765` `protocol_version` `"1.0"`; fase 15/15/45/30/15/10, state kanonis (`MATCH` = `TROLL_BATTLE`); 24 pemain/12 efek maks; queue 500 TTL 30; cooldown kanonis; canvas 1080x1920.

## 1. Langkah diagnosis berurutan (selalu dari sini)

Jangan menebak dari gejala layar saja. Urutan tetap:

1. **Catat gejala persis:** apa yang terlihat, jam kejadian, fase/state saat itu, baru berubah apa (update aplikasi, config, build).
2. **Periksa proses hidup:** TikFinity, bridge (`node src/index.js`), Godot, OBS/LIVE Studio — mana yang mati/diam.
3. **Baca log operasional bridge** dari menit kejadian (dokumen 21): `connector_connected/disconnected`, `malformed_payload_rejected`, `queue_overflow_drop`, penolakan per alasan. Log adalah saksi pertama.
4. **Pisahkan jalur:** apakah event sampai bridge? (log) → apakah ternormalisasi? → apakah terkirim ke Godot? → apakah tampil? Gejala yang sama bisa putus di titik berbeda.
5. **Uji satu variabel:** kirim satu chat `JOIN` uji / satu fixture mock; amati satu jalur itu, bukan mengubah tiga hal sekaligus.
6. **Periksa config vs kanonis:** fase, cooldown, queue, pemetaan gift, batas 24/12 — config eksperimen yang tertinggal adalah penyebab klasik.
7. **Baru perbaiki**, lalu verifikasi dengan uji yang sama seperti langkah 5. Catat penyebab + perbaikan di PROGRESS dan jadikan test case (dokumen 24).

Aturan saat LIVE berjalan: utamakan siaran tetap hidup (scene cadangan, host mengisi) daripada memperbaiki sambil penonton menonton layar error. Perbaikan besar = sesudah sesi.

## 2. Tabel gejala

| # | Gejala | Penyebab mungkin | Pemeriksaan | Solusi |
|---|---|---|---|---|
| 1 | Event tidak masuk sama sekali (chat/gift tidak bereaksi) | TikFinity belum jalan/belum LIVE; bridge tidak terhubung `21213`; format payload berubah sesudah update | Log bridge: status connector; apakah ada baris event apa pun; versi TikFinity berubah? | Start TikFinity lalu bridge; bila payload berubah bentuk, rekam fixture baru dan perbarui normalizer + test (24 §7); status alamat tetap `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai terbukti lagi |
| 2 | TikFinity tidak connect | Aplikasi belum membuka Event API; port 21213 tidak mendengarkan; akun belum masuk | Log `connector` gagal berulang; coba urutan start TikFinity → bridge; periksa pengaturan event di aplikasi | Aktifkan fitur event sesuai langkah terbukti dokumen 25 tahap 7; restart TikFinity; jangan ganti alamat tebakan — alamat kanonis `ws://127.0.0.1:21213/` |
| 3 | WebSocket refused (Godot tidak terhubung bridge) | Bridge belum jalan; bridge crash config; port 8765 dipakai proses lama; bind salah | Log bridge hidup? Pesan error start? Proses lama memegang 8765? | Jalankan bridge lebih dulu; perbaiki config yang ditolak; hentikan proses lama; pastikan bind `127.0.0.1:8765` bukan alamat lain |
| 4 | JOIN gagal (pemain tidak masuk) | Di luar fase JOIN; cooldown join 5 dtk; arena penuh 24/12 per tim → antre; perintah tidak persis (`JOINNN`, teks tambahan); username ter-block | Fase saat perintah dikirim; log penolakan JOIN per alasan; jumlah ACTIVE/antrean | Jelaskan fase JOIN 15 detik ke penonton; tunggu cooldown; pemain antre naik saat slot bebas; host periksa block list bila orang tertentu selalu gagal |
| 5 | Gift tidak trigger prank | Gift belum terpetakan (`REJECTED_UNMAPPED`); cooldown tier/prank; efek aktif sudah 12; target tidak sah/tidak aktif; event gift tidak sampai | Log disposition gift; `gift_mapping.json`; hitungan efek aktif | Petakan hanya dari data terverifikasi; tunggu cooldown 5/10/20/45 dtk; prank antre/ditolak tercatat saat 12 efek penuh adalah perilaku benar; jangan menebak gift ID/harga |
| 6 | Gift dobel (satu gift, dua prank) | Event terkirim ulang sesudah reconnect; dedup gagal karena ID sumber tidak tersedia; bridge jalan dua proses | Log: dua `GIFT_RECEIVED` berdekatan, disposition; jumlah proses bridge | Satu proses bridge saja; perkuat dedup/idempotensi (22 §10) dan tambah test replay; catat keterbatasan ID sumber `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| 7 | Avatar/karakter tidak muncul | Pemain QUEUED bukan ACTIVE; aset scene gagal impor; label tampil tetapi sprite di luar area 1080x1920; batas 24 tercapai | Status pemain di log/registry; error impor Godot; posisi spawn | Pastikan ACTIVE; impor ulang aset di Godot 4.4; periksa koordinat arena portrait; 24 adalah batas desain, bukan bug |
| 8 | Username tidak terbaca | Terlalu panjang/terpotong; font tidak mendukung emoji/aksara; kontras rendah; tertutup UI siaran; sanitasi mengganti jadi samaran | Tangkapan layar 1080x1920; contoh username bermasalah; daftar kata terlarang | Perbesar/beri outline label; uji font di PC Sean; sesuaikan batas panjang config; pindahkan elemen dari area tertutup TikTok; samaran karena kata terlarang adalah perilaku benar |
| 9 | Match tidak berganti fase | State machine macet di RECONNECTING/ERROR; timer fase terganggu jam sistem; bridge/Godot putus di tengah fase; event MATCH_STATE terbuang (seharusnya tidak) | State + fase di log; durasi fase 15/15/45/30/15/10; status koneksi | Pulihkan koneksi; bila macet, host hentikan match dan mulai bersih dari IDLE; timer memakai jam monotonik (20 §7) — perbaiki bila terbukti memakai jam dinding |
| 10 | Revenge tidak aktif | Di luar fase REVENGE 30 dtk; sudah dipakai 1x/fase; rival tidak sah/tidak aktif; perintah tidak persis | Fase saat perintah; log penolakan revenge; pasangan rival pemain | Revenge hanya window fase REVENGE; jelaskan ke penonton; periksa pemasangan rival; jangan longgarkan aturan di tengah LIVE |
| 11 | UI tertutup (skor/username ketutup elemen TikTok/OBS) | Area aman portrait dilanggar; source OBS bergeser/terpotong; canvas bukan 1080x1920; stretch aspect salah | Bandingkan tangkapan OBS vs jendela Godot; pengaturan canvas + `canvas_items`/`keep` | Kunci source OBS; pindahkan HUD ke area aman; samakan canvas 1080x1920 di Godot, OBS, LIVE Studio |
| 12 | FPS turun / patah-patah | 24 karakter + 12 efek + particle berat; OBS/LIVE Studio + aplikasi lain membebani PC; degradasi belum bekerja | Overlay FPS Godot; Task Manager CPU/GPU/memory; log tingkat degradasi (23) | Biarkan degradasi bertahap bekerja; tutup aplikasi lain; turunkan particle permanen bila tingkat 4 sering; profiling ulang dokumen 23 |
| 13 | Audio mati / tidak terdengar di siaran | Source audio OBS salah; Godot mute; perangkat output Windows berubah; audio game tertangkap tetapi terlalu pelan | Dengarkan rekaman uji OBS; mixer OBS; output Godot/Windows | Pilih source/perangkat benar; seimbangkan game vs mikrofon host; uji rekaman 1 menit sebelum LIVE (25) |
| 14 | Queue menumpuk / event terasa telat | Burst chat/gift; konsumen Godot lambat; queue 500 penuh dan TTL 30 membuang event; chat non-perintah ikut antre (seharusnya tidak) | Log `queue_overflow_drop` per prioritas; queue latency; FPS Godot | Pastikan chat agregat tidak masuk queue game; prioritas membuang COSMETIC/COMMUNITY dulu; kurangi beban visual bila Godot penyebab; jangan menaikkan 500/TTL diam-diam — ubah kanonis + dokumen bila memang perlu |
| 15 | Skor berubah karena gift (seharusnya tidak) | Bug scoring; gift ikut komponen Activity | Test scoring 24 §2.6; log komponen skor per match | Ini bug serius: hentikan pemakaian build, perbaiki scoring (30/30/25/15, gift di luar skor), tambah test regresi |
| 16 | Bridge crash di tengah LIVE | Payload rusak memicu exception; config berubah saat jalan; memory registry membengkak sesi panjang | Baris terakhir log operasional + stack trace; memory bridge | Restart bridge → BOOT→CONNECTING→IDLE, match mulai ulang; jadikan payload pemicu fixture test; perbaiki validasi (22 §2) agar input rusak ditolak, bukan crash |
| 17 | Godot freeze, bridge sehat | Frame terbebani burst event; efek tertentu berat; `poll()`/pemrosesan per frame tak dibatasi | FPS/frame spike profiler; efek aktif saat freeze | Batasi event diproses per frame (23 §3); degradasi efek; uji prank pemicu satu-satu pada beban maks |
| 18 | Like meter tidak memicu Community Chaos / memicu beruntun | Hitungan like sumber tidak akurat; ambang config bukan 500; cooldown 60 dtk belum lewat; event like tidak sampai | Log hitungan like + trigger; config like meter | Samakan config 500/cooldown 60; ketepatan like sumber `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` — validasi dari fixture; beruntun dalam 60 dtk adalah bug cooldown |

## 3. Pemeriksaan cepat per lapisan

**TikFinity:** aplikasi jalan, akun benar, LIVE benar-benar mulai, fitur event aktif, tidak baru update tanpa validasi ulang.

**Bridge:** satu proses, config valid, log menunjukkan connector terhubung dan server `127.0.0.1:8765` mendengarkan, tidak ada penolakan massal satu alasan.

**Godot:** terhubung (CONNECTING → IDLE), 1080x1920, FPS sehat, 24/12 batas dihormati, audio keluar.

**Siaran:** canvas 1080x1920, source terkunci, area aman UI, audio host + game, scene cadangan siap.

## 4. Kapan berhenti dan mulai ulang bersih

Mulai ulang bersih (shutdown berurutan dokumen 25 §2, lalu start berurutan) bila: state tidak konsisten antara bridge dan Godot, match macet melewati dua fase, gift dobel berulang, atau skor terbukti salah. State match memang in-memory (dokumen 20); memulai ulang kehilangan match berjalan tetapi memulihkan kepercayaan penonton — itu pilihan yang benar daripada match rusak diteruskan.

## 5. Sesudah insiden

1. Simpan log operasional + analytics sesi apa adanya (jangan diedit).
2. Tulis ringkasan insiden: gejala, jam, fase, penyebab terbukti, perbaikan, yang belum diketahui.
3. Buat fixture/test case dari pemicu bila input terkait.
4. Perbarui tabel §2 bila gejala/penyebab baru; perbarui dokumen terkait (22/23/24/25) bila aturan berubah.
5. Jangan mengklaim "sudah diperbaiki" sebelum uji langkah 5 §1 lulus pada kondisi yang sama.

## 6. Acceptance criteria

- [ ] Tabel §2 mencakup minimal 14 gejala wajib dan tiap baris punya pemeriksaan yang dapat dilakukan dari log/layar, bukan tebakan.
- [ ] Diagnosis selalu mulai urutan §1; perbaikan diverifikasi uji yang sama.
- [ ] Insiden LIVE menghasilkan catatan + test case, bukan hanya restart dan lupa.
- [ ] Tidak ada solusi yang melanggar kanonis diam-diam (ganti port, naikkan queue, longgarkan cooldown, gift masuk skor).
