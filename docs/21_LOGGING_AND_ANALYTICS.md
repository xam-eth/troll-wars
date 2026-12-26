# 21 — LOGGING AND ANALYTICS

> Acuan nilai: `CANONICAL-CONSTANTS.md`. Bridge Node.js 24 LTS; TikFinity `ws://127.0.0.1:21213/` COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; payload `{event, data}`, field di dalam `data` `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; bridge → Godot `ws://127.0.0.1:8765`, `protocol_version` `"1.0"`; queue maks 500 TTL 30 detik; pemain aktif maks 24; fase total 130 detik.

## 1. Dua aliran yang dipisah tegas

| Aspek | Log operasional | Analytics bisnis |
|---|---|---|
| Pertanyaan | "Sistem sehat atau rusak?" | "Game ini bekerja sebagai bisnis/hiburan?" |
| Isi | connect/disconnect, error, penolakan event, overflow, latency | join, gift, revenge, voting, hasil match, partisipasi |
| Konsumen | Sean/developer saat troubleshooting (26) | evaluasi antar-LIVE dan eksperimen (24) |
| Umur simpan | pendek (rotasi harian/sesi) | lebih panjang, diringkas per sesi |
| Boleh berisi username? | seminimal mungkin, tersanitasi | username tersanitasi bila perlu hitung unik/repeat |
| Gagal tulis | pertandingan tetap jalan | pertandingan tetap jalan; kehilangan data dicatat di log operasional |

Mencampur keduanya dilarang: log operasional yang penuh metrik bisnis tidak terbaca saat insiden; analytics yang penuh stack trace tidak bisa dihitung. Dua file, dua format tanggung jawab, satu penulis (bridge).

Nama file (ASUMSI pola, kunci saat implementasi): `logs/ops-<session_id>.jsonl` dan `logs/analytics-<session_id>.jsonl`, di folder ter-ignore (dokumen 19 §8). Ringkasan sesi: `logs/session-<session_id>-summary.json`.

## 2. Format: JSON lines

Satu baris = satu JSON utuh, append-only, UTF-8, newline `\n`. Alasan: tahan crash (kerusakan maksimal baris terakhir), mudah dihitung ulang dengan script, tidak butuh database (dokumen 20).

### 2.1 Contoh log operasional

```json
{"ts":"2026-12-26T11:31:57.120Z","level":"info","component":"tikfinity_connector","event":"connector_connected","detail":{"url":"ws://127.0.0.1:21213/"}}
{"ts":"2026-12-26T11:32:01.004Z","level":"warn","component":"event_queue","event":"queue_overflow_drop","detail":{"queue_size":500,"dropped_priority":"COSMETIC","ttl_seconds":30}}
{"ts":"2026-12-26T11:32:05.881Z","level":"error","component":"godot_server","event":"godot_client_disconnected","detail":{"port":8765,"state":"MATCH"}}
{"ts":"2026-12-26T11:32:06.010Z","level":"warn","component":"event_normalizer","event":"malformed_payload_rejected","detail":{"reason":"missing_event_field"}}
```

Field wajib: `ts` (ISO 8601 UTC), `level` (`debug|info|warn|error`), `component` (nama modul bridge), `event` (snake_case), `detail` (object kecil). Dilarang menaruh payload mentah utuh, isi chat utuh, atau username mentah di `detail` (sanitasi dokumen 22). Untuk debug payload, gunakan fixture lokal tersanitasi, bukan log produksi.

### 2.2 Contoh analytics event

```json
{"ts":"2026-12-26T11:31:58.000Z","session_id":"s_20261226_01","match_id":"m_20261226_003","event_type":"PLAYER_JOINED","player_id":"p_01JXYZ","team":"RED","data":{"status":"ACTIVE"}}
{"ts":"2026-12-26T11:32:39.500Z","session_id":"s_20261226_01","match_id":"m_20261226_003","event_type":"GIFT_RECEIVED","player_id":null,"team":null,"data":{"tier":1,"prank_id":"FUNNY_FACE","disposition":"APPLIED"}}
{"ts":"2026-12-26T11:33:20.000Z","session_id":"s_20261226_01","match_id":"m_20261226_003","event_type":"REVENGE_ATTEMPT","player_id":"p_01JXZA","team":"BLUE","data":{"success":true}}
{"ts":"2026-12-26T11:34:10.000Z","session_id":"s_20261226_01","match_id":"m_20261226_003","event_type":"MATCH_ENDED","player_id":null,"team":null,"data":{"winner_team":"RED","duration_seconds":130}}
```

Nama `event_type` di atas ASUMSI — kunci daftar final bersama model `AnalyticsEvent` dokumen 20 §5.8 sebelum implementasi, lalu jangan ganti nama di tengah jalan (perbandingan antar-LIVE rusak).

## 3. Metrik minimal per sesi

Dihitung dari analytics + log operasional; setiap metrik wajib punya definisi hitung yang sama di semua sesi.

| Metrik | Definisi hitung | Sumber |
|---|---|---|
| Session count & durasi | jumlah sesi, `ended_at - started_at` | analytics `SESSION_STARTED/ENDED` |
| Unique participants | pemain unik yang pernah JOIN (aktif atau antre) per sesi | `PLAYER_JOINED` unik per `player_id` |
| JOIN count | total perintah JOIN diterima (termasuk yang masuk antrean) | analytics |
| Comments count | total event chat yang diterima bridge | analytics agregat; isi chat tidak disimpan |
| Gifts count | total `GIFT_RECEIVED` (semua disposition dicatat terpisah) | analytics |
| Gift senders | pengirim gift unik per sesi | unik per identitas pengirim |
| Repeat gifters | pengirim dengan ≥2 gift dalam sesi (dan lintas sesi bila data ada) | analytics |
| Gift value | **hanya bila terverifikasi** dari sumber resmi; selain itu kosong/null, tidak ditebak | lihat §5 |
| Matches count | match yang mencapai RESULT; match batal dicatat terpisah | `MATCH_ENDED` |
| Durasi match rata-rata | rata-rata durasi match selesai (target desain 130 detik fase) | analytics |
| Pemain aktif rata-rata | rata-rata jumlah ACTIVE (maks 24) selama fase MATCH | snapshot berkala ASUMSI tiap 5 detik |
| Revenge attempts / success | percobaan REVENGE dan yang berhasil memicu efek | `REVENGE_ATTEMPT` |
| Voting | total VOTE diterima + pemilih unik | analytics |
| Queue overflow | jumlah event terbuang karena queue 500 penuh, per prioritas | log operasional |
| Rejection | event ditolak per alasan (cooldown, malformed, duplikat, unmapped, rate limit) | log operasional + analytics disposition |
| Connection failures | putus TikFinity dan putus Godot, jumlah + durasi putus | log operasional |

Snapshot pemain aktif: ASUMSI interval 5 detik selama match; cukup untuk rata-rata tanpa membanjiri file. Kunci interval di config.

## 4. Tujuh metrik evaluasi

Ini metrik keputusan (lanjut/ubah format), bukan sekadar hitungan:

1. **Gift senders per 100 unique participants** = `gift_senders / unique_participants * 100`. Mengukur seberapa banyak penonton berubah jadi pengirim, dinormalisasi ukuran penonton.
2. **Repeat gifter rate** = `repeat_gifters / gift_senders`. Mengukur apakah gift sekali coba atau kebiasaan.
3. **Revenue per jam LIVE** = pendapatan terverifikasi / jam LIVE. Hanya dihitung bila pendapatan benar-benar terverifikasi dari catatan resmi platform; bila tidak ada, metrik ini dinyatakan "tidak tersedia", bukan diisi dari gift count.
4. **Active/unique ratio** = pemain aktif rata-rata / unique participants. Mengukur kedalaman partisipasi vs penonton pasif yang JOIN sekali.
5. **Watch time** bila tersedia dari data platform yang sah diakses host. Ketersediaan dan cara ambilnya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; jangan mengarang angka dari komentar.
6. **Returning players** = pemain sesi ini yang pernah JOIN di sesi sebelumnya (dari analytics lintas sesi).
7. **Returning viewers** bila tersedia dari data platform; bila tidak tersedia, jangan diganti proksi diam-diam — nyatakan tidak tersedia dan pakai returning players sebagai metrik terpisah berlabel jelas.

Setiap laporan sesi wajib menampilkan ketujuh metrik ini atau menyatakan "tidak tersedia + alasan" untuk yang kosong. Angka tanpa definisi/penyebut dilarang tampil.

## 5. Gift count bukan pendapatan

- Gift count, gift senders, dan tier adalah metrik perilaku. Pendapatan bergantung harga gift, potongan platform, dan kebijakan pembayaran — semuanya di luar data yang terverifikasi saat ini. Field harga/nilai gift: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; jangan mengarang gift ID, harga, atau nilai koin.
- Dilarang kalimat laporan seperti "pendapatan naik karena gift naik 20%" tanpa data pendapatan terverifikasi. Yang boleh: "gift senders naik 20%; pendapatan belum terverifikasi".
- Bila kelak nilai gift terverifikasi, catat sumber dan tanggal verifikasinya di dokumen ini sebelum metrik revenue dipakai.

## 6. Keterbatasan data TikTok/TikFinity

- Alamat dan payload TikFinity berstatus community-verified, resmi `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Event bisa hilang, berubah bentuk, atau berhenti sesudah update aplikasi — analytics harus mencatat celah koneksi agar penurunan metrik tidak disalahartikan sebagai penurunan minat penonton.
- Identitas penonton yang stabil lintas sesi belum terverifikasi; unique/repeat/returning bisa meleset bila username berubah atau identitas pengirim tidak konsisten. Labeli metrik berbasis identitas dengan catatan ini.
- Penonton yang hanya menonton (tidak chat/JOIN/gift) mungkin tidak terlihat sama sekali oleh bridge. Unique participants ≠ total penonton. Jangan menyebutnya "penonton".
- Like: like meter 500 = Community Chaos (config, cooldown 60 detik). Jumlah like per pengguna dan ketepatan hitungan like dari sumber `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture aktual ada.
- Waktu event adalah waktu diterima bridge, bukan waktu kejadian di platform; latency platform tidak diketahui.

## 7. Aturan penulisan log

1. Tulis append per baris; flush berkala (ASUMSI tiap 1 detik atau 50 baris) — jangan tahan semua di memori sampai sesi selesai.
2. Kegagalan tulis (disk penuh, file terkunci) tidak menjatuhkan match: catat sekali ke stderr/log operasional bila bisa, lanjutkan game, tandai sesi "analytics tidak lengkap" di ringkasan.
3. Rotasi: satu file per sesi; sesi sangat panjang dipecah per jam (ASUMSI) agar file tidak raksasa.
4. `debug` mati secara default saat LIVE (volume + risiko data pribadi); dinyalakan hanya sesi uji.
5. Semua timestamp UTC ISO 8601; laporan untuk Sean boleh mengonversi ke WITA dengan label zona waktu eksplisit.
6. Ringkasan sesi dibuat sesudah sesi berakhir dari file analytics — bukan dari ingatan proses — agar bisa dihitung ulang dan diaudit.

## 8. Edge case

- **Crash di tengah baris:** baris terakhir rusak dibuang pembaca; pembaca wajib toleran baris tidak valid dan menghitungnya sebagai `corrupt_lines` di ringkasan.
- **Dua sesi bertabrakan** (bridge dijalankan dua kali): `session_id` unik per start proses; file tidak saling menimpa.
- **Jam sistem melompat:** urutan baris file adalah urutan kejadian; jangan mengurutkan ulang hanya dari `ts`.
- **Burst event:** analytics tidak boleh jadi bottleneck queue 500/TTL 30; agregat chat/like boleh dicatat sebagai hitungan berkala (ASUMSI) bila volume membuktikan perlu, dengan definisi yang dicatat.
- **Data pribadi bocor ke log:** temuan = insiden; hapus file terdampak, perbaiki sanitasi (22), catat di PROGRESS tanpa mengulang datanya.

## 9. Acceptance criteria

- [ ] Log operasional dan analytics terpisah file, format JSON lines valid per baris (kecuali kemungkinan baris terakhir saat crash).
- [ ] Semua metrik §3 dapat dihitung ulang dari file sesi contoh tanpa akses memori proses.
- [ ] Laporan sesi menampilkan 7 metrik evaluasi §4 atau "tidak tersedia + alasan".
- [ ] Tidak ada laporan yang menyamakan gift count dengan pendapatan.
- [ ] Tidak ada payload mentah/isi chat/username mentah di kedua file log.
- [ ] Kegagalan tulis log terbukti tidak menghentikan match (uji dokumen 24).
