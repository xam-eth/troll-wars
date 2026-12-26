# 14 — Player and Session Management

> Dokumen ini adalah spesifikasi desain. Belum ada klaim bahwa perilaku di
> bawah sudah teruji di PC Sean, di TikTok LIVE nyata, atau di TikFinity
> nyata. Nilai kanonis mengikuti `CANONICAL-CONSTANTS.md`; bila ada konflik,
> file konstanta yang menang.

## 1. Purpose

Sistem Player and Session Management menjawab empat pertanyaan yang harus
selalu bisa dijawab game pada detik berapa pun:

1. Siapa penonton ini, secara stabil, selama satu sesi LIVE?
2. Apakah dia sedang menjadi peserta match yang sedang berjalan, atau hanya
   penonton terdaftar?
3. Di tim mana dia berada pada match ini — `RED` atau `BLUE` — dan apakah
   slot arenanya masih sah?
4. Apa yang terjadi bila dia bergabung dua kali, hilang, kembali, atau
   mengganti username di tengah match?

Tanpa sistem ini, setiap perintah chat (`JOIN`, `RED`, `BLUE`, `TROLL`,
`COUNTER`, `REVENGE`, `VOTE <username>`) akan ditafsirkan dari username
mentah. Itu rapuh: username bisa berubah, bisa mirip, bisa dipakai ulang,
dan tidak membedakan "orang yang sama di match berikutnya" dari "peserta
match yang sedang berjalan". Dokumen ini memisahkan tiga lapisan identitas
dan menetapkan lifecycle pemain yang deterministik.

Batas keras dari konstanta kanonis yang mengikat dokumen ini:

- Pemain aktif di arena maks **24**, yaitu **12 per tim** (`RED` 12,
  `BLUE` 12).
- Registry penonton **tak terbatas**; yang tampil di arena maks 24.
- Fase match: `CHALLENGE` 15 dtk, `JOIN` 15 dtk, `TROLL_BATTLE` 45 dtk,
  `REVENGE` 30 dtk, `FINAL_CHAOS` 15 dtk, `RESULT` 10 dtk. Total 130 dtk.
- Cooldown join **5 detik per pemain**.
- Perintah chat case-insensitive, tanpa prefix wajib; prefix `!` diterima.

## 2. Responsibilities

Sistem ini bertanggung jawab atas:

- Membuat dan memelihara **Player ID** internal yang stabil selama sesi.
- Memetakan identitas TikTok (sejauh yang benar-benar tersedia dari event)
  ke Player ID, tanpa mengarang field yang belum terverifikasi.
- Mengelola **Session ID** (satu sesi LIVE / satu kali aplikasi berjalan)
  dan **Match ID** (satu match 130 detik).
- Mengelola keanggotaan tim (`Team ID`: `RED` / `BLUE`) per match.
- Mengelola state pemain: terdaftar, antre, aktif, terputus, keluar, selesai.
- Menegakkan batas 24 aktif / 12 per tim dan aturan promosi dari antrean.
- Menangani duplicate join, rejoin, disconnect, dan perubahan username.
- Meminimalkan data pribadi dan menetapkan retensi.
- Menyediakan snapshot pemain yang konsisten untuk scoring (dokumen 15),
  queue (dokumen 16), dan tampilan arena.

Sistem ini **tidak** bertanggung jawab atas:

- Menghitung skor (dokumen 15).
- Mengurutkan/menahan event (dokumen 16).
- Memutuskan efek prank atau gift (dokumen sistem prank/gift).
- Autentikasi TikTok. Game tidak pernah meminta password, token, atau
  kredensial penonton.

## 3. Tiga lapisan identitas

Ini keputusan desain terpenting di dokumen ini. Tiga hal yang sering
dicampuradukkan harus dipisah secara eksplisit.

| Lapisan | Nama | Umur | Dibuat oleh | Contoh |
|---|---|---|---|---|
| 1 | TikTok Identity | Selama akun TikTok itu ada | TikTok / TikFinity | username yang terlihat di chat |
| 2 | Game Player Identity | Satu Session (satu LIVE) | Bridge / game | `player_id = "p_01J..."` |
| 3 | Match Participant | Satu Match (130 dtk) | Game saat fase `JOIN` | slot arena #7, tim `RED` |

### 3.1 TikTok Identity

Identitas yang datang dari luar. Yang **diketahui** dari konstanta kanonis:
payload TikFinity teramati komunitas berbentuk JSON `{event, data}`, dengan
contoh event `chat`, `gift`, `subscribe`. Nama field di dalam `data` adalah
`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture aktual
direkam di PC Sean.

Konsekuensi desain:

- Sistem **tidak boleh** berasumsi ada field ID pengguna yang stabil,
  field avatar, field nickname, atau field apa pun dengan nama tertentu,
  sampai fixture membuktikannya.
- Adapter di bridge (Node 24) adalah satu-satunya tempat yang menyentuh
  payload mentah TikFinity. Adapter menerjemahkan payload menjadi event
  internal game; sisa sistem hanya melihat event internal.
- Bila fixture kelak membuktikan ada identifier pengguna yang stabil dari
  TikFinity, identifier itu disimpan sebagai `tiktok_user_ref` (opaque,
  tidak ditampilkan). Bila tidak ada, sistem jatuh ke mode cadangan di
  §3.4.

> **Asumsi A-14.1:** Chat event dari TikFinity memuat setidaknya username
> pengirim dalam bentuk yang bisa dibaca adapter. Status:
> `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Tanpa username pun
> perintah chat tidak bisa diatribusikan, jadi ini prasyarat minimum yang
> harus dibuktikan fixture pertama.

### 3.2 Game Player Identity

Identitas internal yang dibuat game sendiri:

- `player_id`: string unik, tidak mengandung data pribadi, tidak bisa
  ditebak dari username. Format yang diusulkan: `p_` + ULID/UUID.
  **Asumsi A-14.2:** format persisnya bebas selama unik dalam sesi dan
  tidak memuat username; ULID dipilih karena terurut waktu sehingga log
  mudah dibaca. Ini pilihan implementasi, bukan fakta eksternal.
- Satu `player_id` per penonton per Session. Orang yang sama yang menonton
  LIVE besok mendapat `player_id` baru, kecuali lifetime statistics
  (dokumen 15) kelak membutuhkan kunci lintas sesi — dan itu pun harus
  memakai `tiktok_user_ref` bila terbukti stabil, bukan username.
- Semua sistem internal (skor, cooldown, queue, vote) memakai `player_id`,
  **tidak pernah** username, sebagai kunci.

### 3.3 Match Participant

Keikutsertaan seseorang dalam satu match tertentu:

- `match_id`: unik per match, format usulan `m_` + ULID.
- `team_id`: `RED` atau `BLUE`, hanya bermakna di dalam match itu.
- `slot_index`: 0–11 di dalam timnya; menentukan posisi tampil di arena.
- Skor match, counter yang berhasil, vote yang diberikan — semua melekat
  pada pasangan (`player_id`, `match_id`), bukan pada `player_id` saja.
  Ini yang membuat reset antar-match bersih (lihat dokumen 15).

Seseorang bisa punya Game Player Identity tanpa menjadi Match Participant
(penonton terdaftar yang tidak join, atau antre karena arena penuh), dan
Match Participant selalu punya Game Player Identity. Arah sebaliknya tidak
berlaku.

### 3.4 Kenapa username tidak boleh jadi identifier tunggal

Larangan eksplisit: **username tidak boleh menjadi identifier tunggal**
di sistem mana pun. Alasannya konkret:

1. **Username bisa berubah.** Penonton mengganti username di tengah LIVE;
   bila username adalah kunci, dia menjadi "orang baru": cooldown reset,
   vote bisa dobel, skor terbelah dua.
2. **Username tidak unik secara visual.** Karakter mirip, huruf besar/kecil,
   dan spasi membuat dua penonton berbeda terlihat sama di log dan di
   perintah `VOTE <username>`.
3. **Username adalah data pribadi.** Menjadikannya kunci berarti ia
   menyebar ke setiap log, file skor, dan snapshot. Minimisasi (§11)
   menuntut sebaliknya.
4. **Case-insensitivity perintah** berarti `JOIN` dari `Budi` dan `budi`
   harus diperlakukan konsisten; normalisasi untuk *pencocokan* boleh,
   menjadikan hasil normalisasi sebagai *identitas* tidak boleh.

Aturan turunannya:

- Username disimpan hanya sebagai `display_name` (untuk ditampilkan) dan
  `username_normalized` (untuk pencocokan perintah `VOTE <username>` dan
  deduplikasi cadangan), selalu sebagai atribut dari `player_id`.
- Mode cadangan bila TikFinity tidak menyediakan ID stabil
  (`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` apakah ia menyediakan):
  pencocokan penonton yang kembali dilakukan dengan
  `username_normalized`. Mode ini **diketahui lemah** — perubahan username
  akan membuat pemain baru — dan kelemahan itu harus dicatat di log startup
  sebagai peringatan, bukan disembunyikan. Begitu fixture membuktikan ID
  stabil, mode cadangan dimatikan.

## 4. Inputs

| Input | Sumber | Isi minimum | Catatan |
|---|---|---|---|
| Event chat ternormalisasi | Bridge (adapter TikFinity) | `event_id`, timestamp terima, username pengirim (bila ada), teks perintah | Field mentah TikFinity: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| Perintah `JOIN` | Chat penonton | pengirim | Membuka pendaftaran peserta |
| Perintah `RED` / `BLUE` | Chat penonton | pengirim, tim pilihan | Memilih/mengonfirmasi tim |
| Perintah lain (`TROLL`, `COUNTER`, `REVENGE`, `VOTE <username>`) | Chat penonton | pengirim, target bila ada | Sistem ini hanya memvalidasi pengirim & target; efeknya di sistem lain |
| Event gift ternormalisasi | Bridge | pengirim, tier hasil mapping | Gift tidak mengubah identitas/slot; lihat dokumen 15–16 |
| Transisi fase | Match state machine | fase baru, `match_id` | Memicu pembekuan roster, promosi, reset |
| Event koneksi | Bridge | TikFinity terhubung/terputus | Memengaruhi penandaan disconnect massal (§9.5) |
| Perintah operator | Host/Sean | kick, reset sesi, mode demo | **Asumsi A-14.3:** ada kontrol operator lokal; bentuk UI-nya di luar dokumen ini |

Semua input melewati queue (dokumen 16) sebelum sampai ke sistem ini,
kecuali transisi fase dan perintah operator yang berkategori `SYSTEM` /
`MATCH_STATE`. Sistem ini tidak membaca WebSocket secara langsung.

## 5. Outputs

| Output | Konsumen | Isi |
|---|---|---|
| `PlayerRegistered` | Log, UI penonton | `player_id`, `display_name`, timestamp |
| `ParticipantJoined` | Arena, scoring | `player_id`, `match_id`, `team_id`, `slot_index` |
| `ParticipantQueued` | UI antrean | `player_id`, posisi antre, alasan (arena penuh / tim penuh) |
| `ParticipantPromoted` | Arena | `player_id`, `team_id`, `slot_index` |
| `ParticipantDisconnected` / `ParticipantRejoined` | Arena, scoring | `player_id`, `match_id`, durasi hilang |
| `ParticipantLeft` | Arena, scoring | `player_id`, alasan (`VOLUNTARY`, `KICKED`, `MATCH_ENDED`, `SESSION_ENDED`) |
| `RosterSnapshot` | Arena, leaderboard, recovery | Daftar lengkap peserta aktif + antrean pada satu titik waktu |
| Penolakan perintah | UI/log | Kode alasan (§10.3), tanpa membocorkan data pemain lain |

Output bersifat event + snapshot. Konsumen tidak boleh mengubah state
pemain secara langsung; semua perubahan lewat fungsi sistem ini.

## 6. Internal state

### 6.1 Session

```
Session {
  session_id: string          // "s_" + ULID, dibuat saat aplikasi start
  started_at: timestamp       // waktu lokal mesin host
  state: BOOT | CONNECTING | IDLE | IN_MATCH | RECONNECTING | ERROR
  current_match_id: string | null
  match_counter: int          // jumlah match selesai dalam sesi ini
}
```

Session dimulai saat aplikasi Godot start dan berakhir saat aplikasi
ditutup. **Asumsi A-14.4:** satu proses Godot = satu Session. Restart
aplikasi = Session baru = semua `player_id` baru. Ini disengaja: memulihkan
identitas lintas restart membutuhkan penyimpanan persisten dan kunci stabil
yang belum terbukti ada.

### 6.2 Player Registry (tak terbatas)

```
PlayerRegistry {
  players_by_id: Map<player_id, Player>
  player_id_by_tiktok_ref: Map<tiktok_user_ref, player_id>   // bila tersedia
  player_id_by_username_norm: Map<username_normalized, player_id>  // mode cadangan + VOTE
}
```

Registry **tidak punya batas jumlah**. Sepuluh ribu penonton yang pernah
chat selama LIVE semuanya terdaftar; yang dibatasi hanya yang tampil di
arena (24). Alasan: penonton yang tidak tampil tetap boleh vote, tetap
kena cooldown, tetap tercatat di lifetime statistics sesi, dan bisa
dipromosikan masuk arena pada match berikutnya tanpa registrasi ulang.

**Asumsi A-14.5 (performa):** registry sebesar puluhan ribu entri di memori
itu ringan (tiap entri ratusan byte). Ini target awal yang wajib
diprofiling, sejalan dengan target kanonis 60 FPS dan event-to-screen
< 500 ms lokal. Bila profiling membuktikan sebaliknya, strategi eviction
untuk pemain lama yang tidak aktif adalah pekerjaan lanjutan — bukan
alasan membatasi registry sejak awal.

### 6.3 Player

```
Player {
  player_id: string
  session_id: string
  display_name: string              // username terakhir yang terlihat
  username_normalized: string       // lowercase, trim; untuk pencocokan
  tiktok_user_ref: string | null    // opaque; null bila UNVERIFIED/tidak ada
  state: PlayerState                // lihat §7
  first_seen_at: timestamp          // join timestamp pertama di sesi
  last_activity_at: timestamp       // event terakhir dari pemain ini
  current_match_id: string | null
  team_id: RED | BLUE | null        // hanya bermakna bila peserta match aktif
  slot_index: int | null            // 0..11 di dalam tim
  join_cooldown_until: timestamp    // cooldown join 5 dtk
  disconnect_count: int             // dalam sesi ini
  matches_played: int               // dalam sesi ini
}
```

Catatan field:

- `first_seen_at` adalah **join timestamp** ke sesi (pertama kali terlihat),
  bukan join ke match. Join ke match dicatat di Match Participant (§6.4).
  Dua timestamp ini tidak boleh dicampur: yang pertama untuk retensi dan
  statistik sesi, yang kedua untuk urutan antrean dan tie-breaker.
- `last_activity_at` diperbarui oleh event apa pun yang teratribusi ke
  pemain ini (chat, perintah, gift). Ia dasar penandaan idle/disconnect
  lunak (§9.4), bukan dasar penghapusan.
- Tidak ada field avatar, bio, follower count, atau data profil lain.
  Bila payload TikFinity kelak terbukti memuatnya, field itu **tidak**
  otomatis disimpan; penyimpanan baru butuh alasan fitur dan pembaruan
  dokumen ini (minimisasi, §11).

### 6.4 Match Participant

```
MatchParticipant {
  player_id: string
  match_id: string
  team_id: RED | BLUE
  slot_index: int | null        // null selama masih antre
  participant_state: QUEUED | ACTIVE | DISCONNECTED | LEFT | FINISHED
  joined_match_at: timestamp    // saat JOIN diterima untuk match ini
  promoted_at: timestamp | null // saat masuk arena
  last_activity_at: timestamp
  rejoin_count: int
}
```

### 6.5 Roster match berjalan

```
MatchRoster {
  match_id: string
  active_by_team: { RED: MatchParticipant[<=12], BLUE: MatchParticipant[<=12] }
  queue: MatchParticipant[]     // FIFO berdasarkan joined_match_at
  frozen: boolean               // true setelah fase JOIN berakhir
}
```

Invariant yang harus selalu benar dan layak dijadikan assertion di build
debug:

- `len(active RED) <= 12`, `len(active BLUE) <= 12`, total `<= 24`.
- Satu `player_id` muncul paling banyak satu kali di seluruh roster
  (aktif + antrean) untuk satu `match_id`.
- `slot_index` unik di dalam tim; tidak ada dua peserta aktif berbagi slot.
- Peserta `ACTIVE` selalu punya `team_id` dan `slot_index` non-null.

## 7. Player state dan lifecycle

### 7.1 State pemain (level sesi)

| State | Arti |
|---|---|
| `REGISTERED` | Dikenal registry, tidak ikut match berjalan |
| `QUEUED` | Minta ikut match berjalan, menunggu slot |
| `ACTIVE` | Tampil di arena match berjalan (maks 24) |
| `DISCONNECTED` | Peserta aktif yang kehilangan aktivitas/koneksi, slot ditahan sementara |
| `LEFT` | Keluar dari match berjalan (sukarela/kick), masih terdaftar di sesi |
| `FINISHED` | Match berakhir; transisi sesaat sebelum kembali `REGISTERED` |

### 7.2 Diagram lifecycle

```
                 event pertama dari penonton
   (tidak dikenal) ----------------------------> REGISTERED
                                                      |
                                        JOIN diterima | (fase JOIN,
                                                      |  cooldown lolos)
                              +-----------------------+-------------------+
                              | slot tim tersedia     | arena/tim penuh  |
                              v                       v
                           ACTIVE                   QUEUED
                              |                       |
                              |                       | slot kosong &
                              |                       | giliran terdepan
                              |                       +----------> ACTIVE
                              |
              +---------------+---------------+----------------+
              | hilang/putus  | keluar/kick   | match selesai  |
              v               v               v                |
         DISCONNECTED        LEFT          FINISHED            |
              |               |               |                |
     kembali  |    JOIN match|  berikutnya  |                |
     dlm match|    berikutnya|               v                |
              +----> ACTIVE   +----------> REGISTERED <--------+
              |
              | tidak kembali sampai match selesai
              v
           FINISHED ---> REGISTERED
```

Aturan transisi:

- `REGISTERED -> QUEUED/ACTIVE` hanya lewat `JOIN` yang diterima pada fase
  yang mengizinkan (§8.2).
- `ACTIVE -> DISCONNECTED` tidak membebaskan slot seketika (§9.4).
- `DISCONNECTED -> ACTIVE` adalah rejoin; `player_id`, tim, slot, dan skor
  match dipertahankan.
- `LEFT` dan `FINISHED` selalu berakhir di `REGISTERED`; tidak ada state
  terminal di level sesi selama LIVE berjalan. Pemain yang di-kick dari
  match tetap bisa ikut match berikutnya kecuali operator memblokirnya
  untuk sesi (**Asumsi A-14.6:** blokir sesi adalah fitur operator
  opsional; bila tidak dibangun, kick hanya berlaku satu match).

## 8. Flow

### 8.1 Registrasi penonton baru

1. Event ternormalisasi tiba dari queue dengan username pengirim.
2. Adapter/sistem mencari `tiktok_user_ref` (bila tersedia dan terbukti)
   lalu `username_normalized` di registry.
3. Ketemu: perbarui `last_activity_at`; bila `display_name` berubah,
   perbarui dan catat `UsernameChanged` (§9.3).
4. Tidak ketemu: buat `Player` baru, `state = REGISTERED`,
   `first_seen_at = last_activity_at = sekarang`, emit
   `PlayerRegistered`.

Registrasi terjadi untuk event apa pun (chat biasa pun), bukan hanya
`JOIN`. Alasannya: cooldown, anti-spam, dan vote membutuhkan identitas
stabil sejak interaksi pertama. Chat biasa tidak membuat seseorang jadi
peserta match; itu hanya `JOIN`.

### 8.2 Join ke match

Urutan validasi `JOIN` (dan `RED`/`BLUE` sebagai varian join berpilihan
tim) — gagal di langkah mana pun berarti penolakan dengan kode alasan,
tanpa perubahan state:

1. **Fase:** `JOIN` hanya diterima pada fase `JOIN` (15 dtk) dan — sebagai
   keputusan desain — fase `CHALLENGE` (15 dtk) sebagai pendaftaran awal.
   **Asumsi A-14.7:** pendaftaran dibuka sejak `CHALLENGE` agar 15 detik
   fase `JOIN` tidak menjadi satu-satunya jendela; roster dibekukan saat
   fase `JOIN` berakhir dan `TROLL_BATTLE` mulai. Bila Sean menginginkan
   jendela yang lebih ketat, yang berubah hanya daftar fase yang
   mengizinkan, bukan struktur sistem. `JOIN` di fase lain ditolak
   `WRONG_PHASE`, kecuali rejoin peserta yang sudah terdaftar di match
   ini (§9.4).
2. **Cooldown:** `now >= join_cooldown_until`, kalau tidak ditolak
   `COOLDOWN`. Cooldown join 5 detik per pemain dipasang setiap `JOIN`
   yang *diproses* (diterima atau ditolak karena penuh), bukan setiap
   chat, agar spam `JOIN` tidak mengunci pemain selamanya dan tidak
   membanjiri queue. **Asumsi A-14.8:** interpretasi cooldown ini; nilai
   5 detiknya kanonis, pemicunya keputusan desain.
3. **Duplikat:** bila pemain sudah `ACTIVE`/`QUEUED`/`DISCONNECTED` di
   match ini, `JOIN` berikutnya adalah duplicate join (§9.1) — bukan
   peserta kedua.
4. **Tim:** `RED`/`BLUE` memilih tim; `JOIN` polos masuk tim yang lebih
   sedikit isinya, seri diputus ke tim dengan antrean lebih pendek, seri
   lagi ke `RED`. **Asumsi A-14.9:** aturan auto-balance ini; yang
   kanonis hanya batas 12 per tim.
5. **Slot:** bila tim tujuan < 12 aktif, pemain menjadi `ACTIVE` dengan
   `slot_index` kosong terkecil. Bila tim tujuan penuh tetapi tim lain
   masih kosong dan pemain memakai `JOIN` polos, ia masuk tim lain. Bila
   pemain secara eksplisit memilih tim yang penuh (`RED` saat `RED` = 12),
   ia **antre untuk tim itu**, tidak dilempar ke tim lawan — pilihan tim
   adalah bagian dari rivalry, memindahkannya diam-diam merusak janji ke
   penonton. **Asumsi A-14.10.**
6. **Antrean:** bila tidak ada slot, pemain `QUEUED` di akhir antrean FIFO.
   Posisi antre ditampilkan agar penonton tahu ia tercatat.

### 8.3 Pembekuan roster dan promosi

- Saat fase `JOIN` berakhir: `roster.frozen = true`. Tidak ada peserta
  baru masuk arena untuk match ini.
- **Asumsi A-14.11:** selama `TROLL_BATTLE`/`REVENGE`/`FINAL_CHAOS`, slot
  yang kosong karena peserta `LEFT` **tidak** diisi dari antrean. Alasan:
  peserta pengganti masuk tanpa konteks challenge dan voting, dan skor
  match-nya tidak sebanding. Antrean yang tersisa menjadi prioritas
  pendaftaran match berikutnya (urutan FIFO dipertahankan sebagai urutan
  penawaran, tetap butuh `JOIN` baru agar tidak ada peserta hantu).
  Alternatif (promosi tengah match) ditolak untuk versi awal; keputusan
  ini harus ditinjau sesudah playtest pertama.
- Promosi karena itu hanya terjadi di dalam jendela pendaftaran: slot
  kosong (peserta antre/aktif keluar sebelum beku) diisi peserta antre
  terdepan yang timnya cocok, atau antrean `JOIN` polos terdepan bila
  slotnya bebas tim.

### 8.4 Akhir match

Saat fase `RESULT` (10 dtk) berakhir:

1. Semua peserta `ACTIVE`/`DISCONNECTED`/`QUEUED` menjadi `FINISHED`,
   lalu `REGISTERED`; `current_match_id`, `team_id`, `slot_index`
   dikosongkan.
2. `matches_played` bertambah hanya untuk yang pernah `ACTIVE` di match
   itu (antre yang tidak pernah tampil tidak dihitung bermain).
   **Asumsi A-14.12.**
3. Skor match diserahkan ke dokumen 15 untuk leaderboard/lifetime sebelum
   roster dibuang; sistem ini tidak menghapus data skor.
4. `match_id` baru dibuat untuk match berikutnya; tidak ada peserta yang
   terbawa otomatis. Ikut lagi = `JOIN` lagi. Ini menjaga arena segar dan
   memberi penonton baru kesempatan yang sama.

### 8.5 Keluar sukarela

**Asumsi A-14.13:** tidak ada perintah `LEAVE` dalam daftar perintah
kanonis (`JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE <username>`), jadi
keluar sukarela terjadi secara implisit: pemain berhenti beraktivitas
(§9.4) atau operator mengeluarkannya. Menambah perintah `LEAVE` adalah
keputusan produk untuk Sean, bukan asumsi yang boleh diselundupkan ke
daftar perintah. Bila kelak ditambah, transisinya `ACTIVE -> LEFT` dan
slot dibebaskan mengikuti aturan pembekuan §8.3.

## 9. Kasus khusus

### 9.1 Duplicate join

Penonton yang sama mengirim `JOIN` berkali-kali (sengaja, lag, atau chat
terkirim dobel):

- `JOIN` pertama diproses normal. Berikutnya, selama ia masih peserta
  match yang sama: ditolak diam-diam dengan kode `ALREADY_JOINED`, tanpa
  slot kedua, tanpa mengubah posisi antre, tanpa mereset skor.
- Duplicate join **tidak** memperpanjang cooldown melebihi aturan §8.2
  langkah 2 dan tidak dihitung sebagai aktivitas yang menunda disconnect.
  **Asumsi A-14.14:** tujuannya agar spam `JOIN` tidak bisa dipakai
  mempertahankan slot hantu.
- Event duplikat di level transport (event yang sama terkirim dua kali
  dari bridge) ditangani deduplikasi queue (dokumen 16) sebelum sampai ke
  sini; sistem ini menangani duplikat di level *maksud* penonton.

### 9.2 Pemain keluar-masuk antar-match

Normal dan diharapkan. `player_id` sama sepanjang sesi, `matches_played`
bertambah, lifetime statistics sesi (dokumen 15) terakumulasi, tetapi skor
match, tim, dan slot selalu mulai dari nol per match. Tidak ada keuntungan
mekanis bagi pemain lama di arena; keuntungannya hanya pengakuan di
leaderboard sesi.

### 9.3 Username berubah

- Bila `tiktok_user_ref` tersedia dan terbukti stabil: event dengan ref
  yang sama dan username berbeda memperbarui `display_name` dan
  `username_normalized`, emit `UsernameChanged`, semua state (slot, skor,
  cooldown, vote) utuh. Perintah `VOTE <username>` sesudahnya memakai nama
  baru; nama lama berhenti cocok — ini benar, karena penonton lain melihat
  nama baru di layar.
- Bila hanya mode cadangan username yang tersedia: username baru =
  `player_id` baru. Pemain lama menjadi `DISCONNECTED` lalu `FINISHED`
  di akhir match; pemain "baru" tidak bisa mengambil slotnya di match
  yang sama (roster beku). Keterbatasan ini harus ditampilkan jujur di
  log dan tidak boleh ditambal dengan tebakan kemiripan nama.
- Dua pemain tidak boleh berbagi `username_normalized` yang sama pada
  saat bersamaan. Bila event datang dengan username yang sedang dipakai
  `player_id` lain tetapi ref berbeda (nama dipakai ulang orang lain):
  ref menang, pemetaan username dipindah, pemain lama mempertahankan
  `display_name` terakhirnya untuk tampilan historis. **Asumsi A-14.15:**
  urutan prioritas ref di atas username ini.

### 9.4 Disconnect dan rejoin

Kita tidak punya sinyal "penonton menutup aplikasi TikTok" yang terverifikasi;
yang ada hanya berhentinya aktivitas. Maka disconnect didefinisikan secara
operasional, bukan metafisik:

- **Asumsi A-14.16:** peserta `ACTIVE` yang tidak beraktivitas selama
  ambang `disconnect_grace_seconds` (usulan awal 20 detik, dikonfigurasi
  di dokumen 18) ditandai `DISCONNECTED`. Karakternya di arena ditampilkan
  redup/berlabel terputus, **slot dan skor ditahan** sampai match berakhir.
  Ambang ini hipotesis awal untuk diuji: terlalu pendek menghukum penonton
  yang sekadar menonton; terlalu panjang menahan slot hantu. Karena match
  hanya 130 detik, menahan slot sampai akhir match adalah pilihan yang
  disengaja — promosi pengganti tengah match sudah ditolak di §8.3.
- Aktivitas apa pun dari pemain `DISCONNECTED` (chat/perintah/gift yang
  teratribusi) adalah rejoin: kembali `ACTIVE`, `rejoin_count` +1, slot
  dan skor yang sama. Tidak perlu `JOIN` ulang; `JOIN` dari peserta
  `DISCONNECTED` juga diperlakukan sebagai rejoin, bukan duplicate.
- Pemain `QUEUED` yang hilang sebelum promosi: tetap di antrean sampai
  match berakhir (antrean tidak menghalangi siapa pun sesudah roster
  beku), lalu `FINISHED -> REGISTERED` seperti biasa.
- Disconnect tidak pernah menghapus skor yang sudah diperoleh dan tidak
  pernah memberi skor tambahan. Ia murni penanda kehadiran.

### 9.5 TikFinity / bridge terputus

Bila koneksi TikFinity putus (deteksi dan reconnect di dokumen 17), semua
pemain berhenti beraktivitas sekaligus — itu bukan 24 disconnect
individual. Aturan:

- Selama status koneksi `RECONNECTING`, penandaan `DISCONNECTED` karena
  idle **dibekukan**; `last_activity_at` tidak dipakai melawan pemain.
- Match yang sedang berjalan mengikuti keputusan dokumen 17 (lanjut dengan
  state terakhir / jeda / batal), tetapi roster tidak dibubarkan hanya
  karena transport putus.
- Sesudah tersambung lagi, event yang masuk mencocokkan pemain yang sama
  lewat registry; tidak ada registrasi ulang massal.

### 9.6 Arena penuh dan keadilan antrean

- Registry tak terbatas, arena 24: penonton ke-25 dan seterusnya yang
  `JOIN` masuk antrean dengan posisi terlihat. Mereka tetap bisa vote dan
  berinteraksi sebagai komunitas (dokumen 15), jadi "tidak tampil" bukan
  "tidak ikut".
- Antrean FIFO murni berdasarkan `joined_match_at`; gift **tidak**
  membeli lompatan antrean. Ini konsisten dengan prinsip kanonis: gift
  membeli intervensi komedi, bukan kemenangan — dan slot arena adalah
  keunggulan kompetitif. **Keputusan desain, bukan asumsi:** mengubahnya
  berarti mengubah janji fairness game dan butuh keputusan Sean eksplisit.
- Penonton yang antre di match ini dan tidak kebagian slot mendapat
  prioritas penawaran di match berikutnya (§8.3), tetap FIFO antar
  mereka. **Asumsi A-14.17:** prioritas ini tidak menumpuk lebih dari satu
  match; yang melewatkan dua match berturut-turut kembali ke antrean
  biasa agar penonton baru tidak terkunci keluar selamanya.

## 10. Validation dan kode penolakan

### 10.1 Validasi event masuk

- Event tanpa username pengirim yang bisa diatribusikan: dibuang di
  adapter, dicatat sebagai payload tidak valid (dokumen 17), tidak membuat
  pemain anonim. Pemain anonim tidak boleh ada: tanpa atribusi, cooldown
  dan anti-spam tidak bermakna.
- Teks perintah dinormalisasi (trim, case-insensitive, prefix `!` opsional
  dibuang) sebelum pencocokan dengan daftar perintah kanonis. Teks di luar
  daftar adalah chat biasa: memperbarui aktivitas, bukan error.
- `VOTE <username>`: target dicocokkan lewat `username_normalized` ke
  peserta match berjalan. Target tidak ketemu / bukan peserta / diri
  sendiri ditangani aturan voting dokumen 15; sistem ini hanya
  menyediakan resolusi nama -> `player_id`.

### 10.2 Invariant yang divalidasi setiap mutasi

- Batas 12/12/24 tidak pernah dilanggar, termasuk saat promosi dan rejoin.
- Satu `player_id` satu peran per match.
- Transisi state hanya mengikuti diagram §7.2; transisi ilegal dicatat
  sebagai bug internal (dokumen 17), bukan ditelan diam-diam.

### 10.3 Kode penolakan

| Kode | Arti | Ditampilkan ke penonton? |
|---|---|---|
| `WRONG_PHASE` | `JOIN` di luar jendela pendaftaran | Ya, singkat ("join dibuka match berikutnya") |
| `COOLDOWN` | Cooldown join 5 dtk belum lewat | Tidak; diam saja agar tidak memicu spam balasan |
| `ALREADY_JOINED` | Duplicate join | Tidak |
| `TEAM_FULL_QUEUED` | Tim pilihan penuh, masuk antrean tim | Ya, dengan posisi antre |
| `ARENA_FULL_QUEUED` | Arena 24 penuh, masuk antrean | Ya, dengan posisi antre |
| `NOT_PARTICIPANT` | Perintah peserta dari bukan peserta | Tergantung perintah; lihat dokumen 15 |
| `BLOCKED_SESSION` | Diblokir operator untuk sesi ini | Tidak dirinci alasannya di layar |

Pesan penolakan tidak boleh membocorkan data pemain lain (mis. siapa yang
mengambil slot terakhir).

## 11. Minimisasi data pribadi dan retensi

Prinsip: game party tidak membutuhkan data pribadi untuk berfungsi, jadi
game tidak mengumpulkannya.

- **Yang disimpan:** `player_id` acak, `display_name` (username yang
  memang publik di chat LIVE), `username_normalized`,
  `tiktok_user_ref` opaque bila terbukti tersedia, timestamp aktivitas,
  statistik permainan sesi.
- **Yang tidak disimpan:** nama asli, email, nomor telepon, lokasi,
  daftar follower/following, isi chat di luar perintah yang dikenali,
  riwayat gift per orang di luar yang dibutuhkan mapping tier dan
  cooldown. Isi chat biasa tidak diarsipkan; ia hanya memperbarui
  `last_activity_at` lalu dibuang.
- **Log:** log memakai `player_id` sebagai kunci utama. `display_name`
  boleh muncul di log debug lokal karena host perlu mencocokkan layar,
  tetapi log tidak diunggah ke mana pun secara default. **Asumsi A-14.18:**
  tidak ada telemetri eksternal di versi awal.
- **Retensi dalam sesi:** registry hidup selama Session. Match participant
  dan skor match hidup sampai leaderboard/lifetime sesi diperbarui, lalu
  roster match dibuang.
- **Retensi antar-sesi:** secara default **tidak ada**. Aplikasi ditutup,
  registry hilang. Lifetime statistics lintas LIVE (dokumen 15) hanya
  boleh dibangun bila (a) ada kunci stabil yang terbukti
  (`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` saat ini), dan
  (b) Sean memutuskan penyimpanan lokalnya secara eksplisit, termasuk
  cara menghapusnya. Tanpa dua syarat itu, "lifetime" berarti lifetime
  sesi.
- **Penghapusan atas permintaan:** karena data hanya di memori sesi dan
  username bersifat publik di chat, mekanisme penghapusan praktisnya
  adalah operator mengeluarkan pemain dan, bila perlu, memulai ulang
  sesi. Bila penyimpanan persisten kelak ditambahkan, dokumen ini wajib
  diperbarui dengan prosedur hapus sebelum fitur itu dirilis.

## 12. Failure modes (ringkas; matriks penuh dokumen 17)

| Kegagalan | Perilaku sistem ini |
|---|---|
| Payload tanpa username | Dibuang di adapter, tidak ada pemain anonim, dicatat |
| Username berubah (mode cadangan) | Pemain baru; pemain lama disconnect; keterbatasan dicatat jujur |
| TikFinity putus | Penandaan idle dibekukan; roster dipertahankan (§9.5) |
| Bridge restart di tengah match | Registry di Godot tetap; event sesudah reconnect mencocokkan pemain lama |
| Godot crash | Session berakhir; restart = Session baru, registry kosong (dokumen 17 §state recovery) |
| Dua event `JOIN` bersamaan untuk slot terakhir | Diproses serial lewat queue; yang pertama menang, yang kedua antre; tidak ada slot dobel |
| Registry membesar tak wajar (spam akun) | Tidak dibatasi jumlahnya, tetapi rate limiting dokumen 16 membatasi laju registrasi efektif; pemantauan memori di dokumen 18 |

## 13. Edge cases

- **Match dengan peserta < 24, bahkan 1 lawan 0:** match tetap berjalan;
  scoring dan voting menyesuaikan (dokumen 15). Sistem ini tidak
  membatalkan match karena sepi — host yang memutuskan lewat kontrol
  operator.
- **`RED` lalu `BLUE` sebelum roster beku:** perintah tim terakhir yang
  lolos cooldown menang selama slot tim tujuan tersedia; bila penuh,
  pemain tetap di tim asal dan diberi tahu. **Asumsi A-14.19.** Sesudah
  roster beku, ganti tim ditolak `WRONG_PHASE`.
- **`JOIN` tepat di detik roster dibekukan:** urutan queue menentukan;
  event yang diproses sebelum transisi fase diterima, sesudahnya ditolak.
  Tidak ada "hampir masuk".
- **Penonton yang sama di dua perangkat:** satu akun TikTok = satu
  `player_id`; perangkat tidak dibedakan. Multi-akun adalah keterbatasan
  yang diakui jujur di dokumen 15, bukan dipecahkan di sini.
- **Username sangat panjang / karakter aneh:** `display_name` dipotong
  untuk tampilan (usulan 24 karakter, **Asumsi A-14.20**) tanpa mengubah
  `username_normalized` untuk pencocokan; karakter kontrol dibuang dari
  tampilan agar tidak merusak UI/log.
- **Jam sistem berubah di tengah sesi:** semua durasi (cooldown, grace)
  memakai jam monotonik proses, bukan jam dinding; timestamp tampil saja
  yang memakai jam dinding. **Asumsi A-14.21** (praktik standar, dicatat
  agar tidak dilanggar implementasi).

## 14. Acceptance criteria

Sistem ini dianggap memenuhi spesifikasi bila, dalam pengujian dengan
event simulasi (bukan klaim pengujian LIVE):

1. 30 penonton `JOIN` pada jendela pendaftaran menghasilkan tepat 24
   `ACTIVE` (12 `RED`, 12 `BLUE`) dan 6 `QUEUED` berurutan FIFO.
2. `JOIN` berulang dari pemain yang sama tidak pernah menghasilkan slot
   atau entri antre kedua, dalam urutan event apa pun.
3. Cooldown join 5 detik ditegakkan per `player_id`, dan spam `JOIN`
   tidak memperpanjangnya tanpa batas.
4. Pemain `ACTIVE` yang diam melewati ambang grace menjadi
   `DISCONNECTED` dengan slot+skor utuh, dan aktivitas berikutnya
   mengembalikannya ke `ACTIVE` yang sama.
5. Putusnya TikFinity tidak menandai satu pun pemain `DISCONNECTED`.
6. Perubahan username dengan `tiktok_user_ref` stabil mempertahankan
   `player_id`, slot, dan skor; tanpa ref, perilaku mode cadangan terjadi
   persis seperti §9.3 dan tercatat di log.
7. Sesudah `RESULT`, semua peserta kembali `REGISTERED`, roster kosong,
   dan match berikutnya mulai tanpa peserta terbawa.
8. Tidak ada jalur kode yang memakai username sebagai kunci map selain
   pemetaan pencocokan eksplisit di §6.2.
9. Registry menerima > 1.000 penonton terdaftar sementara arena tetap 24,
   tanpa melanggar target frame yang diprofiling (target awal, wajib
   profiling).
10. Restart aplikasi menghasilkan `session_id` baru dan registry kosong;
    tidak ada data pemain sesi lama yang muncul kembali.

## 15. Pertanyaan terbuka untuk Sean

1. Jendela pendaftaran dibuka sejak `CHALLENGE` (Asumsi A-14.7) atau hanya
   fase `JOIN` 15 detik?
2. Promosi pengganti tengah match tetap dilarang (Asumsi A-14.11), atau
   slot kosong boleh diisi antrean?
3. Perintah `LEAVE` ditambahkan ke daftar perintah, atau keluar cukup
   implisit (Asumsi A-14.13)?
4. Lifetime statistics cukup per sesi, atau lintas LIVE dengan penyimpanan
   lokal (§11)?
