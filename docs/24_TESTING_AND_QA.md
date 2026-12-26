# 24 — TESTING AND QA

> Acuan nilai: `CANONICAL-CONSTANTS.md`. Godot 4.4 GDScript Compatibility; Node.js 24 LTS, `ws`, test runner `node:test`; TikFinity `ws://127.0.0.1:21213/` COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, payload `{event, data}` field `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; bridge → Godot `ws://127.0.0.1:8765` `protocol_version` `"1.0"`; fase 15/15/45/30/15/10 = 130 detik; state kanonis (`MATCH` = `TROLL_BATTLE`); 24 pemain maks (12/tim); skor 30/30/25/15 gift tidak menambah skor; queue 500 TTL 30 prioritas kanonis; cooldown kanonis; like 500 = Community Chaos cooldown 60 detik; target 60 FPS event-to-screen <500 ms maks 12 efek — target awal wajib profiling (23).

## 1. Prinsip

1. Test membuktikan perilaku, bukan niat. Klaim "sudah teruji" hanya untuk yang benar-benar dijalankan; dokumen ini adalah rencana dan kriteria, bukan laporan hasil.
2. Fixture dari payload aktual adalah fondasi: selama field TikFinity `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, test normalizer berbasis tebakan hanya menguji tebakan.
3. Setiap bug LIVE yang ditemukan wajib jadi test case baru sebelum dianggap selesai.
4. Jam dalam test dapat dikendalikan (fake clock/injeksi waktu) agar cooldown/TTL/fase diuji tanpa menunggu sungguhan.

## 2. Unit test (`tests/unit/`, `node --test`)

Modul wajib: command parser, event normalizer, gift mapper, cooldown registry, event queue, scoring, player registry, match state machine. Contoh test case konkret (input → expected); nama event internal ASUMSI mengikuti dokumen 20/21:

### 2.1 Command parser

| Input chat | Expected |
|---|---|
| `JOIN` | perintah JOIN |
| `join` / `Join` / `!JOIN` | perintah JOIN (case-insensitive, prefix `!` diterima) |
| `  JOIN  ` | JOIN (trim) |
| `JOINNN` | bukan perintah |
| `halo semua` | bukan perintah, dihitung chat agregat |
| `RED` / `blue` | pilih tim RED/BLUE |
| `VOTE user_alpha` | VOTE target `user_alpha` |
| `VOTE` tanpa argumen | ditolak tercatat |
| `VOTE a b c` | ditolak (argumen harus satu token) |
| `JOIN\u0000` / teks berkarakter bidi | karakter kontrol dibuang dulu, lalu dinilai; tidak crash |
| string 10.000 karakter | ditolak batas panjang, tidak crash |

### 2.2 Event normalizer

| Input | Expected |
|---|---|
| fixture chat aktual tersanitasi | event ternormalisasi `protocol_version:"1.0"` sesuai pasangan `fixtures/normalized/` |
| `{}` / `{"event":123}` / bukan JSON / array | ditolak `malformed`, tidak diteruskan |
| `{"event":"tidak_dikenal","data":{}}` | diabaikan tercatat, bukan error fatal |
| payload > batas ukuran config | ditolak sebelum parse penuh |
| field tak dikenal di `data` | diabaikan, tidak bocor ke output/log |

### 2.3 Gift mapper

| Input | Expected |
|---|---|
| gift yang sudah terpetakan terverifikasi tier 1 | prank tier 1 (Small Prank) |
| gift belum terpetakan | tier null, `REJECTED_UNMAPPED`, tidak menebak prank/harga |
| gift tier 4 saat cooldown tier 45 dtk berjalan | `REJECTED_COOLDOWN` |
| gift sama dikirim dua kali (duplikat) | kedua `DUPLICATE`, prank hanya sekali |

Catatan: entri pemetaan nyata hanya dari data terverifikasi; test memakai pemetaan fixture, bukan gift ID/harga karangan.

### 2.4 Cooldown registry (fake clock)

| Skenario | Expected |
|---|---|
| JOIN, JOIN lagi +2 dtk | kedua diabaikan (cooldown join 5 dtk) |
| JOIN lagi +5 dtk | diterima |
| prank pengirim sama +7 dtk / +8 dtk | ditolak / diterima (prank 8 dtk) |
| gift tier 1/2/3/4 berurutan | cooldown masing-masing 5/10/20/45 dtk ditegakkan |
| revenge kedua dalam fase sama | ditolak (1x/fase/pemain); fase berikut diterima |
| counter di luar window 5 dtk | tidak dihitung sebagai counter sah |

### 2.5 Event queue

| Skenario | Expected |
|---|---|
| 500 event masuk, event ke-501 prioritas COSMETIC | COSMETIC terbuang, overflow tercatat |
| queue penuh COSMETIC, masuk SYSTEM | COSMETIC terendah terbuang, SYSTEM masuk |
| event menunggu >30 dtk | kedaluwarsa TTL, tidak dieksekusi |
| urutan keluar campuran prioritas | SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC; sesama prioritas FIFO |

### 2.6 Scoring

| Skenario | Expected |
|---|---|
| komponen Challenge/Voting/Counter/Activity diketahui | total sesuai bobot 30/30/25/15 |
| gift tier 4 masuk | skor kemenangan kedua tim tidak berubah |
| voting seri / komponen kosong | hasil seri ditangani eksplisit, bukan NaN |
| nilai negatif/NaN dari input | ditolak/dijepit, total tetap angka berhingga |

### 2.7 Player registry

| Skenario | Expected |
|---|---|
| 24 JOIN diterima (12 RED, 12 BLUE) | semua ACTIVE |
| JOIN ke-25 | QUEUED, tidak tampil di arena |
| tim RED penuh, JOIN pilih RED | antre; tidak meluber 13 |
| pemain ACTIVE keluar/diam melewati ambang | slot bebas, antrean terdepan naik (ASUMSI aturan promosi dikunci gameplay) |
| JOIN ulang pemain sama | tidak menggandakan entri |

### 2.8 Match state machine

| Skenario | Expected |
|---|---|
| urutan normal | BOOT→CONNECTING→IDLE→CHALLENGE(15)→JOIN(15)→MATCH/TROLL_BATTLE(45)→REVENGE(30)→FINAL_CHAOS(15)→RESULT(10)→IDLE |
| perintah JOIN saat RESULT | tidak masuk match yang selesai; antre match berikut atau ditolak tercatat sesuai aturan gameplay |
| REVENGE saat fase MATCH | ditolak (di luar window) |
| koneksi putus di tengah MATCH | RECONNECTING, lalu pulih atau ERROR sesuai aturan; tidak lompat fase diam-diam |
| like mencapai 500 | Community Chaos sekali, meter reset, cooldown 60 dtk mencegah pemicu ulang |

## 3. Integration test (`tests/integration/`)

| Uji | Cara | Expected |
|---|---|---|
| Connector mock TikFinity | server WebSocket lokal meniru `ws://127.0.0.1:21213/` mengirim fixture | bridge menerima, menormalisasi, tidak crash pada fixture rusak |
| WebSocket bridge→Godot | klien uji terhubung `127.0.0.1:8765` (port uji terpisah saat CI lokal ASUMSI) | menerima event `protocol_version:"1.0"` valid skema dokumen 20 |
| Godot client | Godot headless/manual di PC Sean terhubung bridge uji | event tampil; `poll()` per `_process`; putus terdeteksi |
| Gift-to-prank pipeline | fixture gift → mapper → queue → event prank ke klien uji | satu prank benar, tier benar, cooldown tercatat |
| Join pipeline | chat JOIN fixture → registry → event pemain aktif | pemain muncul tim benar, maks 24 ditegakkan |
| Reconnect | matikan mock TikFinity, hidupkan lagi | bridge RECONNECTING lalu pulih tanpa restart; event lama tidak ter-replay jadi prank ganda |
| Log tidak menjatuhkan game | arahkan log ke path tidak bisa ditulis | match tetap jalan, kegagalan tercatat (21) |

Godot belum terpasang di VM Kit; uji Godot client dijalankan di PC Windows Sean dan hasilnya dicatat, bukan diklaim dari VM.

## 4. Load test (`tests/load/`)

Angka skenario ASUMSI awal — sesuaikan sesudah data LIVE nyata; yang wajib adalah perilakunya, bukan angkanya sakral:

| Skenario | Beban | Expected |
|---|---|---|
| Burst chat | 1.000 pesan chat/10 detik, 10% perintah sah | perintah sah tetap diproses; chat non-perintah hanya agregat |
| JOIN massal | 500 JOIN unik dalam 15 detik fase JOIN | 24 ACTIVE (12/tim), sisanya QUEUED, tidak crash |
| Gift massal | 200 gift/30 detik dari 50 pengirim | cooldown + maks 12 efek ditegakkan; penolakan tercatat per alasan |
| Overflow | paksa >500 event antre | buang prioritas terendah dulu; SYSTEM/MATCH_STATE tidak terbuang; overflow tercatat |
| TTL | tahan konsumen, isi queue, tunggu >30 dtk (fake clock) | event kedaluwarsa tidak dieksekusi |
| Reconnect badai | putus-sambung mock 10x/menit | tidak ada prank ganda, state konsisten, log jelas |
| Sesi panjang | simulasi event 2 jam | memory bridge/Godot tidak tumbuh monoton (23) |

Ukur selama load: event-to-screen median/p95 (<500 ms target), FPS Godot (60 target), queue latency per prioritas. Load test yang hanya memeriksa "tidak crash" belum cukup.

## 5. Game testing (manual terstruktur)

Checklist per build yang akan LIVE, di PC Sean, canvas 1080x1920:

- [ ] 24 karakter tampil, label username terbaca, tim RED/BLUE langsung dibedakan.
- [ ] Ke-12 prank (`GIANT_HEAD` … `REVERSE_CONTROL`) masing-masing tampil benar, berakhir bersih, tidak meninggalkan sisa visual.
- [ ] Banner fase CHALLENGE/JOIN/TROLL_BATTLE/REVENGE/FINAL_CHAOS/RESULT berganti tepat waktu (15/15/45/30/15/10).
- [ ] Skor berubah hanya dari Challenge/Voting/Counter/Activity; gift tidak mengubah skor.
- [ ] UI tidak tertutup elemen siaran (area aman portrait) — lihat juga troubleshooting 26.
- [ ] Audio prank/backsound tidak menenggelamkan suara host; mute bekerja.
- [ ] Username panjang/emoji/karakter aneh tampil aman (22).
- [ ] Degradasi performa 23 bekerja saat dipaksa beban maks.

## 6. LIVE testing: tiga eksperimen

Tujuan: membuktikan elemen mana yang menggerakkan partisipasi/gift, bukan menebak. Satu variabel berubah per eksperimen; variabel lain (jam LIVE, durasi, host, format match 130 detik) dijaga semirip mungkin. Metrik dari dokumen 21 (7 metrik evaluasi + metrik minimal).

### Eksperimen A — Prank effect

- **Variabel:** intensitas/kejelasan efek prank gift (mis. efek standar vs efek diperbesar/diperjelas label pengirim→target). ASUMSI bentuk persis diputuskan Sean sebelum jalan.
- **Durasi:** minimal 3 sesi LIVE per kondisi (ASUMSI), bergantian hari agar tidak bias satu malam.
- **Metrik utama:** gift senders/100 unique, repeat gifter rate, gifts per match.
- **Pembanding:** kondisi standar sebagai baseline; catat config_snapshot tiap sesi (20).

### Eksperimen B — Rivalry/revenge

- **Variabel:** penonjolan personal rivalry + revenge (mis. banner rival dan pengingat revenge diperjelas vs standar).
- **Durasi:** minimal 3 sesi per kondisi (ASUMSI).
- **Metrik utama:** revenge attempts/success per match, repeat gifters, active/unique ratio, returning players.

### Eksperimen C — Team rivalry

- **Variabel:** penonjolan RED vs BLUE (mis. skor tim dan voting tim diperjelas vs standar; personal rivalry tetap utama sesuai kanonis).
- **Durasi:** minimal 3 sesi per kondisi (ASUMSI).
- **Metrik utama:** voting per match, JOIN per sesi, active/unique, gift senders/100 unique.

Aturan simpulan:

1. **Jangan menyimpulkan dari 1 LIVE.** Satu sesi bisa digerakkan jam, topik, penonton tamu, atau gangguan koneksi.
2. Laporkan penyebutnya (unique participants, durasi, jumlah match) di samping setiap rate.
3. Celah koneksi/overflow/rejection sesi itu wajib dilaporkan; sesi dengan gangguan besar tidak dibandingkan mentah.
4. Gift count bukan pendapatan (21 §5); eksperimen tidak mengklaim revenue tanpa data terverifikasi.
5. Keputusan adopsi perubahan: Sean, berdasarkan laporan perbandingan — bukan otomatis dari satu metrik naik.

## 7. Fixture-based test dari payload aktual

1. Rekam payload aktual di PC Sean saat TikFinity berjalan (chat, gift, like, subscribe, connect/disconnect) ke `bridge/fixtures/raw/*.local.json`.
2. Sanitasi (19 §8): username samaran, hapus ID/URL avatar/isi tak relevan; simpan versi ter-commit di `chat/ gift/ like/ connection/` dan pasangan expected di `normalized/`.
3. Setiap fixture punya test normalizer: input fixture → output normalized persis.
4. Field yang baru teramati dicatat: nama field, contoh nilai tersanitasi, tanggal, versi aplikasi bila diketahui. Status field berubah dari `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` hanya sesudah fixture aktual membuktikannya, dan perubahan itu dicatat di CANONICAL-CONSTANTS bila menyentuh nilai kanonis.
5. Fixture lama tidak dihapus saat format berubah; tambah fixture baru agar regresi format lama ketahuan.

## 8. Kriteria lulus

Build boleh LIVE bila:

- [ ] Seluruh unit test §2 lulus (`node --test`), termasuk kasus tepi parser/queue/cooldown.
- [ ] Integration §3 lulus; gift-to-prank dan join pipeline terbukti ujung-ke-ujung.
- [ ] Load §4 lulus tanpa membuang SYSTEM/MATCH_STATE dan tanpa prank ganda sesudah reconnect.
- [ ] Checklist game testing §5 lulus di PC Sean pada 1080x1920 bersama aplikasi siaran.
- [ ] Target performa 23 terukur (bukan diasumsikan) atau degradasi terbukti menjaga keterbacaan.
- [ ] Fixture aktual minimal chat + gift + like + connection tersanitasi dan teruji, atau LIVE pertama dinyatakan eksplisit sebagai sesi perekaman fixture dengan risiko format `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- [ ] Tidak ada test yang di-skip diam-diam; skip wajib alasan tertulis.
