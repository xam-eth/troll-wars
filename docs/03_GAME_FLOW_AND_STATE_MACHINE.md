# 03 — GAME FLOW AND STATE MACHINE — TROLL WARS

> Nilai kanonis bersumber dari `CANONICAL-CONSTANTS.md`. Konflik berarti
> dokumen ini yang salah. Hal belum terverifikasi ditulis:
> `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

## 1. Purpose

Dokumen ini mendefinisikan alur permainan sebagai satu state machine
otoritatif. Tujuannya: pada setiap detik, semua komponen (Godot, bridge,
UI, host) sepakat game sedang berada di state apa, event apa yang sah,
dan transisi apa yang berikutnya. Tidak ada komponen yang menebak fase
dari timernya sendiri.

## 2. State kanonis

| State | Arti | Durasi |
|---|---|---:|
| `BOOT` | Aplikasi Godot mulai, memuat config/aset, menyiapkan arena | Sampai siap |
| `CONNECTING` | Menghubungi bridge di `ws://127.0.0.1:8765` dan menunggu status sumber event | Sampai terhubung/gagal |
| `IDLE` | Siap tetapi siklus ronde belum berjalan; layar pemanggil/host standby | Sampai host memulai |
| `CHALLENGE` | Fase tantangan ronde | 15 detik |
| `JOIN` | Fase penonton bergabung | 15 detik |
| `MATCH` | Fase TROLL_BATTLE, pertarungan prank utama | 45 detik |
| `REVENGE` | Fase balas dendam | 30 detik |
| `FINAL_CHAOS` | Fase kekacauan penutup | 15 detik |
| `RESULT` | Hasil ronde, skor dibekukan | 10 detik |
| `RECONNECTING` | Koneksi bridge/sumber event terputus, pemulihan berjalan | Sampai pulih/gagal |
| `ERROR` | Kesalahan yang memerlukan tindakan host | Sampai host memulihkan |

`MATCH` adalah nama state untuk fase gameplay **TROLL_BATTLE**. Dokumen
desain memakai nama fase; kode dan protokol memakai nama state. Keduanya
sama, bukan dua fase berbeda.

Total siklus ronde: 15 + 15 + 45 + 30 + 15 + 10 = **130 detik** baseline
uji, bukan durasi optimal terbukti.

## 3. Diagram state machine

```mermaid
stateDiagram-v2
    [*] --> BOOT
    BOOT --> CONNECTING: config & aset siap
    BOOT --> ERROR: config/aset gagal dimuat
    CONNECTING --> IDLE: bridge terhubung
    CONNECTING --> RECONNECTING: koneksi belum tersedia / putus
    CONNECTING --> ERROR: kegagalan konfigurasi fatal
    IDLE --> CHALLENGE: host memulai siklus
    CHALLENGE --> JOIN: timer 15 dtk habis
    JOIN --> MATCH: timer 15 dtk habis & pemain >= 2
    JOIN --> CHALLENGE: pemain < 2 (panggil lawan lagi)
    JOIN --> IDLE: host menghentikan / tanpa pemain berkepanjangan
    MATCH --> REVENGE: timer 45 dtk habis
    REVENGE --> FINAL_CHAOS: timer 30 dtk habis
    FINAL_CHAOS --> RESULT: timer 15 dtk habis, skor dibekukan
    RESULT --> CHALLENGE: timer 10 dtk habis & siklus berlanjut
    RESULT --> IDLE: host berhenti
    CHALLENGE --> RECONNECTING: koneksi putus
    JOIN --> RECONNECTING: koneksi putus
    MATCH --> RECONNECTING: koneksi putus
    REVENGE --> RECONNECTING: koneksi putus
    FINAL_CHAOS --> RECONNECTING: koneksi putus
    RESULT --> RECONNECTING: koneksi putus
    IDLE --> RECONNECTING: koneksi putus
    RECONNECTING --> IDLE: pulih di luar ronde
    RECONNECTING --> CHALLENGE: pulih, ronde dibatalkan aman
    RECONNECTING --> ERROR: pemulihan gagal / host memilih berhenti
    ERROR --> BOOT: host restart
    ERROR --> IDLE: host memulihkan manual & koneksi sehat
```

Catatan pemulihan dari `RECONNECTING` di tengah ronde dirinci di §8:
baseline aman adalah membatalkan ronde yang terputus lama dan kembali ke
CHALLENGE, bukan melanjutkan skor setengah jalan yang tidak dapat
diverifikasi. Pemulihan cepat dengan jeda timer adalah opsi config yang
harus diuji; ia tidak boleh mengorbankan keadilan skor.

## 4. Timer tunggal (satu sumber kebenaran)

### 4.1 Purpose dan responsibilities

Satu `MatchClock` otoritatif di Godot memiliki: state saat ini, waktu
masuk state, sisa waktu fase, nomor ronde, dan jadwal transisi berikutnya.
Semua UI, sistem gameplay, dan notifikasi membaca dari `MatchClock`.
Dilarang: timer per script yang menghitung fase sendiri-sendiri
(mis. UI menghitung JOIN 15 detik sendiri sementara prank system
menghitung MATCH sendiri). Timer lokal hanya boleh untuk animasi visual
yang tidak menentukan aturan.

### 4.2 Data structure

```text
MatchClock {
  round_id: int
  state: BOOT|CONNECTING|IDLE|CHALLENGE|JOIN|MATCH|REVENGE|
         FINAL_CHAOS|RESULT|RECONNECTING|ERROR
  state_entered_at_ms: int      # jam monotonik lokal
  phase_duration_ms: int|null   # null untuk state tanpa durasi tetap
  phase_deadline_ms: int|null
  paused: bool
  paused_remaining_ms: int|null
  previous_state: State|null    # untuk RECONNECTING/ERROR
}
```

### 4.3 Processing flow

1. Masuk state berdurasi → tetapkan `phase_deadline_ms = now + durasi`.
2. Setiap frame/tick, `MatchClock` memeriksa deadline; UI menampilkan
   `max(0, deadline - now)`.
3. Deadline tercapai → validasi transisi (§5) → keluar state lama
   (bersihkan efek sesuai aturan) → masuk state baru → pancarkan
   `state_changed {from, to, round_id}` prioritas MATCH_STATE.
4. Jeda host/koneksi: simpan `paused_remaining_ms`; lanjutkan dengan
   deadline baru `now + paused_remaining_ms`. Jeda tidak boleh membuat
   fase berjalan diam-diam di latar.

### 4.4 Validation

- Durasi fase hanya dari config kanonis 15/15/45/30/15/10; perubahan
  tuning harus mengubah config dan dicatat sebagai keputusan, bukan
  konstanta tersembunyi di script.
- Transisi hanya mengikuti tabel §5; lompatan state lain ditolak dan
  dicatat sebagai bug, bukan diterima diam-diam.
- Jam yang dipakai monotonik; perubahan jam dinding sistem tidak mengubah
  sisa fase.

## 5. Tabel transisi

| Dari | Ke | Pemicu | Validasi / syarat | Efek samping |
|---|---|---|---|---|
| BOOT | CONNECTING | Inisialisasi selesai | Config valid, arena siap | Mulai koneksi `ws://127.0.0.1:8765` |
| BOOT | ERROR | Config/aset gagal | — | Tampilkan pesan host, jangan mulai siklus |
| CONNECTING | IDLE | Bridge terhubung, handshake `protocol_version "1.0"` cocok | Versi protokol kompatibel | UI status koneksi hijau, layar pemanggil |
| CONNECTING | RECONNECTING | Bridge belum tersedia/putus | Bukan kesalahan config fatal | Jadwalkan percobaan ulang backoff (detail dokumen bridge) |
| CONNECTING | ERROR | Versi protokol tidak cocok / config fatal | — | Pesan host spesifik |
| IDLE | CHALLENGE | Host memulai siklus | Koneksi sehat atau mode demo host eksplisit | `round_id` baru, reset skor ronde |
| CHALLENGE | JOIN | Timer 15 dtk habis | — | Prompt beralih ke JOIN |
| JOIN | MATCH | Timer 15 dtk habis | Pemain aktif ≥2 dan kedua tim terwakili atau aturan timpang `02` berlaku | Kunci daftar pemain aktif ronde, pasangkan rival |
| JOIN | CHALLENGE | Timer habis, pemain <2 | — | Ulangi pemanggilan; pemain yang sudah join dipertahankan |
| JOIN | IDLE | Host berhenti / tanpa pemain berkepanjangan (**Config** jumlah pengulangan) | — | Layar pemanggil standby |
| MATCH | REVENGE | Timer 45 dtk habis | — | Hak revenge menjadi READY; efek aktif mengikuti expiration |
| REVENGE | FINAL_CHAOS | Timer 30 dtk habis | — | Hak revenge tak terpakai hangus |
| FINAL_CHAOS | RESULT | Timer 15 dtk habis | Skor dibekukan saat masuk RESULT | Bersihkan semua efek prank; hitung pemenang |
| RESULT | CHALLENGE | Timer 10 dtk habis | Siklus otomatis berlanjut, koneksi sehat | Reset ronde, pertahankan registry/reputasi sesi |
| RESULT | IDLE | Host berhenti | — | Tampilkan hasil terakhir/standby |
| State ronde/IDLE | RECONNECTING | Koneksi bridge/sumber putus | Simpan `previous_state` dan sisa timer | Jeda timer; UI status koneksi jelas |
| RECONNECTING | IDLE | Pulih, sebelumnya di luar ronde | Handshake ulang sah | Lanjut standby |
| RECONNECTING | CHALLENGE | Pulih sesudah putus lama di tengah ronde | Ronde lama dibatalkan aman | Skor ronde batal tidak diumumkan sebagai hasil |
| RECONNECTING | MATCH/REVENGE/dst. | Pulih cepat dalam batas jeda config | Sisa timer dan state pemain terverifikasi utuh | Lanjutkan fase yang sama; opsi ini wajib diuji sebelum dipakai LIVE |
| RECONNECTING | ERROR | Pemulihan gagal melewati batas/host memilih | — | Pesan host, siklus berhenti aman |
| ERROR | BOOT | Host restart | — | Inisialisasi ulang |
| ERROR | IDLE | Host memulihkan manual | Koneksi dan config sehat | Standby |

## 6. Tabel event per state

Legenda: **Terima** = diproses sesuai aturan sistemnya; **Antre** =
diterima untuk ronde/fase berikut dalam batas queue/TTL; **Tolak** =
ditolak dengan alasan; **Abaikan tercatat** = tidak berdampak, dicatat log
bila perlu. Gift yang ditolak fasenya tidak boleh hilang tanpa catatan:
ia diantrekan bila masih relevan atau diakui notifikasi sesuai `04`.

| Event | BOOT/CONNECTING | IDLE | CHALLENGE | JOIN | MATCH | REVENGE | FINAL_CHAOS | RESULT | RECONNECTING | ERROR |
|---|---|---|---|---|---|---|---|---|---|---|
| `JOIN`/`RED`/`BLUE` | Tolak | Antre/panggil | Terima | Terima | Antre ronde berikut | Antre | Antre | Antre ronde berikut | Antre terbatas/TTL | Tolak |
| `TROLL` | Tolak | Tolak | Tolak | Tolak | Terima | Terima terbatas* | Terima | Tolak | Tolak/expire | Tolak |
| `COUNTER` | Tolak | Tolak | Tolak | Tolak | Terima bila window | Terima bila window | Terima bila window | Tolak | Tolak | Tolak |
| `REVENGE` | Tolak | Tolak | Tolak | Tolak | Tolak | Terima bila berhak | Tolak hak baru | Tolak | Tolak | Tolak |
| `VOTE <username>` | Tolak | Tolak | Terima awal** | Terima | Terima | Terima | Terima sampai skor beku | Tolak (skor beku) | Antre terbatas | Tolak |
| Gift tier 1–4 | Catat/tolak aman | Antre/notifikasi | Antre | Antre | Terima | Terima | Terima prioritas chaos | Notifikasi/antre ronde berikut | Antre TTL, dedupe | Catat, jangan eksekusi |
| Like | Abaikan tercatat | Meter kosmetik | Meter | Meter | Meter/chaos | Meter/chaos | Meter/chaos | Meter kosmetik | Antre agregat terbatas | Abaikan |
| Perintah host | Terbatas | Terima | Terima | Terima | Terima (jeda/henti darurat) | Terima | Terima | Terima | Terima | Terima pemulihan |
| Event sistem koneksi | Terima | Terima | Terima | Terima | Terima | Terima | Terima | Terima | Terima | Terima |

\* `TROLL` di REVENGE: prank biasa tetap boleh agar arena hidup, tetapi
sorotan dan prioritas UI adalah revenge; cooldown dan anti target
berulang tetap berlaku. (**Asumsi** baseline; config dapat membatasi.)
\** Voting awal CHALLENGE hanya untuk pemain yang sudah terdaftar dari
ronde sebelumnya; target belum aktif ditolak.

Prioritas queue tetap: SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND >
COMMUNITY > COSMETIC, maks 500 event, TTL 30 detik.

## 7. Persistence dan reset

### 7.1 Yang dipertahankan antar-ronde (sesi LIVE)

- Registry pemain sesi: `player_id`, username, avatar variant, reputasi,
  riwayat rivalitas, kemenangan sesi.
- Leaderboard sesi dan skor tim sesi.
- Konfigurasi dan status koneksi.

### 7.2 Yang direset tiap ronde

- Skor komponen ronde (Challenge/Voting/Counter/Activity).
- Daftar pemain aktif ronde dan pasangan rival (dihitung ulang, dengan
  preferensi rival lama).
- Hak revenge, counter window, efek prank aktif, cooldown per ronde yang
  memang berbasis fase.
- Like meter tidak direset paksa tiap ronde kecuali sesudah trigger chaos;
  cooldown chaos 60 detik melintasi batas ronde agar tidak dapat
  dieksploitasi dengan menunggu ronde baru. (**Asumsi** keadilan.)

### 7.3 Yang direset saat restart/ERROR recovery

- Efek visual, queue event basi (TTL), counter/revenge window.
- Skor ronde yang sedang berjalan dibatalkan, bukan diumumkan.
- Registry sesi dipertahankan hanya bila pemulihan dapat memverifikasi
  identitas; bila ragu, mulai sesi bersih dan beri tahu host. Ketahanan
  identitas lintas restart adalah
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

Persistence jangka panjang (database, reputasi lintas LIVE) adalah
spesifikasi dokumen data model; state machine tidak mengasumsikannya ada.

## 8. Edge cases

### 8.1 Tanpa pemain

- JOIN berakhir dengan 0 pemain: kembali CHALLENGE sebagai layar
  pemanggil; sesudah pengulangan config tanpa pemain, turun ke IDLE agar
  host dapat mengubah pendekatan. Tidak ada RESULT dan tidak ada pemenang.
- 1 pemain: pemain dipertahankan, UI "menunggu lawan", siklus
  CHALLENGE/JOIN berulang sampai lawan datang atau host berhenti.
  Pemain tunggal tidak dinyatakan menang.

### 8.2 Semua pemain keluar di tengah ronde

- MATCH/REVENGE/FINAL_CHAOS dengan pemain aktif turun ke 0–1:
  ronde diakhiri aman ke RESULT batal/IDLE dengan penjelasan UI
  ("arena kosong, ronde dibatalkan"), bukan pemenang dari ketiadaan.
- Bila tersisa ≥2 pemain dan kedua tim terwakili, ronde berlanjut;
  pemasangan rival diperbaiki menurut `02`.

### 8.3 Disconnect di tengah ronde

1. Koneksi putus → masuk `RECONNECTING`, simpan `previous_state` dan
   sisa timer, jeda `MatchClock`, tampilkan status koneksi tanpa
   menutupi seluruh arena.
2. Event yang tiba selama putus tidak dapat dipercaya urutannya; queue
   bridge menerapkan TTL 30 detik dan dedupe `event_id` saat pulih.
3. Pulih cepat (batas config) dan state terverifikasi → lanjutkan fase
   yang sama dengan sisa timer.
4. Putus lama/melewati batas → ronde dibatalkan aman, kembali CHALLENGE
   sesudah pulih. Gift yang sudah terlanjur dieksekusi sebelum putus
   tetap diakui; gift yang belum dieksekusi mengikuti aturan antre/
   notifikasi `04`, tidak dieksekusi dua kali.
5. Gagal pulih → `ERROR`, host memutuskan restart.

Ambang "cepat vs lama" adalah **Config/Tuning** yang wajib diuji dengan
simulasi putus koneksi; dokumen ini tidak mengklaim nilai teruji.

### 8.4 Gift saat transisi

- Gift tiba tepat sebelum transisi tetapi dieksekusi sesudahnya:
  validasi ulang terhadap state tujuan. Gift prank yang sah di MATCH
  tetapi tiba antreannya di RESULT tidak dieksekusi ke layar hasil;
  ia diakui notifikasi dan diantrekan sebagai intervensi ronde berikut
  bila config mengizinkan, atau dicatat sebagai gift pendukung tanpa efek
  pertarungan. Pengirim tidak boleh merasa gift hilang diam-diam.
- Gift yang sama tidak pernah dieksekusi dua kali karena transisi,
  reconnect, atau retry: `event_id` dedupe adalah pagar wajib.
- Urutan gift terhadap `state_changed`: event MATCH_STATE berprioritas
  di atas GIFT dalam queue, sehingga tidak ada gift yang menyalip
  perubahan fase yang mendahuluinya.

### 8.5 Pemain keluar/masuk saat transisi

- Join tepat sesudah JOIN berakhir masuk antrean ronde berikut dan
  diberi tahu posisinya.
- Pemain keluar tepat sebelum RESULT: skor yang sudah diperoleh tetap
  tercatat; ia tidak dapat menambah skor sesudah keluar.

### 8.6 Host menjeda/menghentikan

- Jeda membekukan `MatchClock` dan efek prank yang bergantung waktu;
  UI menunjukkan status jeda agar penonton tidak mengira game macet.
- Henti darurat masuk IDLE/ERROR aman: efek dibersihkan, ronde dibatalkan
  atau diselesaikan menurut pilihan host yang tercatat.

### 8.7 Timer dan performa

- Frame rate rendah tidak memperpanjang fase diam-diam: deadline berbasis
  jam monotonik, bukan jumlah frame.
- Beban efek maksimum 12 aktif dan 24 karakter adalah target performa
  awal; state machine tidak menambah efek untuk mengejar ketertinggalan.

## 9. Inputs, outputs, internal state (sistem state machine)

- **Inputs:** timer `MatchClock`, perintah host, status koneksi bridge,
  jumlah pemain aktif, kesalahan fatal.
- **Outputs:** `state_changed`, sisa waktu fase untuk UI, izin event per
  state, perintah pembersihan efek/skor beku.
- **Internal state:** `MatchClock` (§4.2) + riwayat transisi ronde ini
  untuk log/debug.
- **Validation:** tabel transisi §5, syarat pemain §5, versi protokol.
- **Failure cases:** transisi ilegal ditolak dan dicatat; koneksi putus
  masuk RECONNECTING; config fatal masuk ERROR.
- **Acceptance criteria:** lihat §10.

## 10. Acceptance criteria

- [ ] Kesebelas state kanonis ada; `MATCH` dinyatakan sama dengan
      TROLL_BATTLE.
- [ ] Siklus normal berjalan CHALLENGE 15 → JOIN 15 → MATCH 45 →
      REVENGE 30 → FINAL_CHAOS 15 → RESULT 10 → CHALLENGE, total 130.
- [ ] Hanya satu `MatchClock` menentukan fase; UI dan sistem membaca
      sisa waktu yang sama.
- [ ] Event per state mengikuti tabel §6, termasuk gift saat transisi
      tanpa eksekusi ganda.
- [ ] Tanpa pemain, semua keluar, dan disconnect tengah ronde berakhir
      aman tanpa pemenang palsu.
- [ ] Skor dibekukan saat masuk RESULT dan tidak berubah oleh event
      berikutnya.
