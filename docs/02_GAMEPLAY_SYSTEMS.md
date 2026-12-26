# 02 — GAMEPLAY SYSTEMS — TROLL WARS

> Nilai kanonis bersumber dari `CANONICAL-CONSTANTS.md`. Konflik berarti
> dokumen ini yang salah. Parameter yang bukan kanonis dilabeli **Asumsi**
> atau **Config/Tuning** dan wajib diuji. Hal belum terverifikasi ditulis:
> `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

Dokumen ini menspesifikasikan tujuh sistem gameplay:

1. Player Join System (§2)
2. Rival Matching System (§3)
3. Prank System + katalog 12 prank (§4–§5)
4. Counterattack System (§6)
5. Revenge System (§7)
6. Team Support System (§8)
7. Community Event System (§9)

Setiap sistem ditulis dengan pola yang sama: purpose, responsibilities,
inputs, outputs, internal state, data structure, processing flow,
validation, failure cases, edge cases, acceptance criteria.

---

## 1. Konvensi bersama semua sistem

### 1.1 Perintah chat kanonis

`JOIN`, `RED`, `BLUE`, `TROLL`, `COUNTER`, `REVENGE`, `VOTE <username>`.
Case-insensitive. Prefix `!` diterima, tidak wajib. Spasi di awal/akhir
diabaikan. `VOTE` wajib diikuti username target; username pada `VOTE`
dinormalisasi sama seperti identitas pemain (lihat §2.5).

### 1.2 Fase dan state

Fase: CHALLENGE 15, JOIN 15, TROLL_BATTLE 45, REVENGE 30, FINAL_CHAOS 15,
RESULT 10 detik; total 130 detik baseline uji. State mesin: `BOOT`,
`CONNECTING`, `IDLE`, `CHALLENGE`, `JOIN`, `MATCH` (= TROLL_BATTLE),
`REVENGE`, `FINAL_CHAOS`, `RESULT`, `RECONNECTING`, `ERROR`.
Detail state machine di `03_GAME_FLOW_AND_STATE_MACHINE.md`.

### 1.3 Batas kanonis

| Parameter | Nilai |
|---|---|
| Pemain aktif | Maks 24 (12 RED + 12 BLUE) |
| Registry/antrean | Tak terbatas; tampil di arena maks 24 |
| Cooldown join | 5 detik/pemain |
| Cooldown prank | 8 detik/pengirim |
| Window counter | 5 detik |
| Revenge | 1x/fase/pemain |
| Cooldown gift tier 1/2/3/4 | 5/10/20/45 detik |
| Like meter | 500 like = Community Chaos (config), reset, cooldown 60 detik |
| Queue | Maks 500 event, TTL 30 detik |
| Prioritas queue | SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC |
| Efek aktif bersamaan | Maks 12 (target performa awal) |
| Skor | Challenge 30%, Voting 30%, Counter 25%, Activity 15%; gift 0% |

### 1.4 Identitas pemain (ringkas)

Identitas sesi pemain adalah `player_id` ter-normalisasi yang dihasilkan
bridge dari identitas pengirim event. Field mentah TikFinity yang menjadi
sumber `player_id` adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`
sampai fixture aktual direkam. Username tampilan (`display_username`)
dipakai untuk label avatar dan target `VOTE <username>`, tetapi tidak
boleh menjadi satu-satunya kunci identitas bila ID yang lebih stabil
tersedia dari event ter-normalisasi.

### 1.5 Prinsip kegagalan yang aman

1. Event tidak valid tidak menghentikan event lain.
2. Perintah yang ditolak menghasilkan alasan yang dapat ditampilkan
   (cooldown, fase salah, arena penuh) atau dicatat di log bila menampilkan
   semua penolakan akan membanjiri UI.
3. Tidak ada efek ganda dari event duplikat: `event_id` yang sama hanya
   diproses sekali (detail dedupe di dokumen bridge/normalisasi).
4. Korban prank selalu mendapat jalur jawaban (counter/revenge) kecuali
   prank global komunitas yang mengenai semua pihak secara adil.
5. Sistem tidak pernah menargetkan identitas dunia nyata; target selalu
   avatar pemain di arena.

---

## 2. Player Join System

### 2.1 Purpose

Mengubah penonton menjadi pemain aktif secara gratis, cepat, dan adil:
satu perintah `JOIN` (atau `RED`/`BLUE`) menghasilkan avatar berlabel
username di arena, atau posisi antrean yang jelas bila arena penuh.

### 2.2 Responsibilities

- Mem-parsing perintah `JOIN`, `RED`, `BLUE` dari event chat ter-normalisasi.
- Mendaftarkan pemain ke registry sesi dan, bila slot tersedia, ke arena.
- Menetapkan identitas sesi, username tampilan, tim, dan avatar awal.
- Menolak duplikat, join terlalu cepat (cooldown 5 detik/pemain), dan join
  pada fase yang tidak menerima pemain aktif baru (masuk antrean ronde
  berikutnya, bukan hilang).
- Mengelola kapasitas 24 aktif / 12 per tim dan promosi dari antrean.
- Menangani reconnect pemain yang sama tanpa menggandakan avatar/skor.

Bukan tanggung jawab sistem ini: memasangkan lawan (Rival Matching),
menghitung skor akhir (Scoring), mem-parsing payload mentah TikFinity
(bridge).

### 2.3 Inputs

| Input | Sumber | Isi minimum |
|---|---|---|
| `chat_command` JOIN/RED/BLUE | Bridge (event ter-normalisasi) | `event_id`, `player_id`, `display_username`, perintah, timestamp |
| Perubahan fase | State machine | Fase saat ini; apakah join aktif diterima |
| Pemain keluar | Session management | `player_id` yang terkonfirmasi keluar |
| Perintah host | Host control | Keluarkan pemain, buka/tutup join, reset ronde |

### 2.4 Outputs

| Output | Penerima | Isi |
|---|---|---|
| `player_joined` | Godot arena/UI, Rival Matching, Team Support | `player_id`, username, tim, slot arena |
| `player_queued` | UI | `player_id`, posisi antrean |
| `join_rejected` | UI/log | `player_id`, alasan (`COOLDOWN`, `ALREADY_ACTIVE`, `TEAM_FULL`, `PHASE_CLOSED`) |
| `player_promoted` | Arena/UI/Rival Matching | Pemain antrean naik menjadi aktif |
| `player_left` | Semua sistem gameplay | `player_id`, alasan keluar |

### 2.5 Internal state dan data structure

```text
PlayerRecord {
  player_id: String            # kunci identitas sesi ter-normalisasi
  display_username: String     # label avatar; untuk VOTE <username>
  normalized_username: String  # lowercase, tanpa "@" di depan, untuk pencocokan VOTE
  team: RED | BLUE | NONE
  status: SPECTATOR | QUEUED | ACTIVE | AFFECTED | COUNTER_WINDOW |
          REVENGE_READY | FINISHED | LEFT
  arena_slot: int | null       # 0..23 bila ACTIVE
  queue_position: int | null
  avatar_variant: String       # varian avatar yang ditetapkan saat join
  joined_at_ms: int
  last_join_attempt_ms: int    # untuk cooldown 5 detik
  last_seen_ms: int            # aktivitas sah terakhir
  rival_player_id: String|null # diisi Rival Matching
  score_components: {challenge, voting, counter, activity}
  prank_history: [...]         # ringkas: prank diterima/dikirim ronde ini
}
JoinRegistry {
  players_by_id: Map<player_id, PlayerRecord>
  active_ids: Set<player_id>          # maks 24
  queue_ids: OrderedList<player_id>   # FIFO
  team_counts: {RED: int, BLUE: int}  # masing-masing maks 12
}
```

### 2.6 Processing flow

1. Terima `chat_command`; validasi `event_id` belum pernah diproses.
2. Normalisasi perintah: trim, buang prefix `!` bila ada, uppercase.
   Hanya `JOIN`, `RED`, `BLUE` yang masuk sistem ini.
3. Cari `player_id` di registry:
   - Sudah `ACTIVE` → tolak `ALREADY_ACTIVE`; perbarui `last_seen_ms`.
     Tidak membuat avatar kedua.
   - Sudah `QUEUED` → tolak duplikat antrean; tampilkan posisi antrean
     yang sama.
   - Pernah `LEFT` pada sesi yang sama → jalur reconnect (§2.10).
   - Baru → buat `PlayerRecord` status `SPECTATOR`.
4. Periksa cooldown join 5 detik sejak `last_join_attempt_ms` pemain itu.
   Terlalu cepat → tolak `COOLDOWN` beserta sisa waktu untuk prompt.
5. Periksa fase:
   - CHALLENGE/JOIN → join aktif boleh diproses.
   - Fase lain → masuk antrean ronde berikutnya (`QUEUED`), kecuali host
     membuka join susulan dan slot kosong (**Asumsi** opsi host; baseline:
     tidak menyela pertarungan).
6. Tentukan tim: `RED`/`BLUE` eksplisit dihormati bila slot tim tersedia;
   `JOIN` masuk tim dengan anggota aktif lebih sedikit (seri → RED lebih
   dulu, deterministik; **Config/Tuning** bila data menunjukkan bias).
7. Periksa kapasitas: total aktif < 24 dan tim tujuan < 12 → `ACTIVE`,
   tetapkan `arena_slot` dan `avatar_variant`, pancarkan `player_joined`.
   Penuh → `QUEUED` FIFO, pancarkan `player_queued`.
8. Saat slot bebas (pemain keluar sebelum pertarungan dimulai atau ronde
   baru), promosikan antrean terdepan yang timnya sesuai slot; bila
   terdepan meminta tim penuh sedangkan slot tim lain bebas, tawarkan
   promosi tim lain hanya bila pemain itu join dengan `JOIN` umum;
   peminta tim eksplisit tetap menunggu timnya. (**Asumsi** keadilan
   antrean; wajib terlihat di UI agar tidak terasa diserobot.)

### 2.7 Avatar assignment

- Avatar ditetapkan saat pertama kali `ACTIVE` dan dipertahankan selama
  sesi/ronde agar pemain mengenali dirinya.
- Varian avatar dibedakan warna tim (aksen RED/BLUE), bentuk/aksesori
  kosmetik acak ter-seed dari `player_id` agar reconnect menghasilkan
  avatar yang sama.
- Username tampilan selalu menyertai avatar; avatar tanpa label tidak
  boleh tampil sebagai pemain aktif.
- **Asumsi:** foto profil penonton tidak diasumsikan tersedia/boleh
  dipakai; avatar adalah karakter stylized generik. Ketersediaan URL
  avatar dari event adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

### 2.8 Validation

| Validasi | Aturan | Bila gagal |
|---|---|---|
| `event_id` unik | Belum pernah diproses | Buang diam-diam sebagai duplikat, catat log |
| `player_id` ada | Tidak kosong sesudah normalisasi | Tolak event, catat log; event lain tetap jalan |
| Username tampil | Tidak kosong; dipotong ke panjang maksimum config untuk UI | Pakai fallback label aman (mis. potongan `player_id`); jangan tampilkan string tak terbatas |
| Perintah | Tepat `JOIN`/`RED`/`BLUE` sesudah normalisasi | Bukan urusan sistem ini; komentar biasa |
| Cooldown | ≥5 detik sejak percobaan join terakhir pemain | Tolak `COOLDOWN` |
| Kapasitas | Aktif <24, tim <12 | Antrean atau tolak tim penuh dengan tawaran tim lain |
| Fase | Join aktif hanya CHALLENGE/JOIN (baseline) | Antrean ronde berikutnya |

### 2.9 Failure cases

- **Event join tanpa identitas:** ditolak dan dicatat; tidak membuat
  pemain hantu.
- **Banjir join saat LIVE ramai:** queue prioritas menampung; pemain yang
  melebihi TTL queue 30 detik tidak diproses sebagai join basi — mereka
  dapat mengetik `JOIN` lagi. UI penghitung pemain tidak boleh berbohong
  menampilkan pemain yang belum benar-benar aktif.
- **Bridge disconnect saat JOIN:** state `RECONNECTING`; timer fase
  mengikuti aturan `03` (jeda/batal), pemain yang sudah aktif tidak
  dihapus hanya karena koneksi event terputus sesaat.
- **Username mengandung karakter bermasalah untuk UI:** disanitasi untuk
  tampilan (panjang, karakter kontrol) tanpa mengubah `player_id`.

### 2.10 Edge cases

- **Reconnect:** `player_id` sama kembali sesudah `LEFT`. Bila ronde yang
  sama masih berjalan dan slotnya belum diambil, pemain kembali `ACTIVE`
  dengan skor dan avatar yang sama. Bila slot sudah terisi, ia masuk
  antrean tetapi skor ronde yang sudah diperoleh tetap tercatat atas
  namanya. Identitas lintas sesi LIVE berbeda adalah
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- **Dua username tampilan sama, `player_id` berbeda:** keduanya pemain
  berbeda; label UI membedakan dengan penanda tambahan (mis. nomor slot)
  dan `VOTE <username>` yang ambigu ditolak/diminta diperjelas, tidak
  menebak. (**Asumsi** penanganan ambiguitas.)
- **Pemain join tepat saat transisi JOIN → MATCH:** timestamp menentukan
  fase; bila sesudah transisi, ia antrean ronde berikut dan diberi tahu.
- **Tim eksplisit penuh, tim lain kosong:** peminta `RED` tidak dipaksa
  masuk BLUE diam-diam; prompt menawarkan `BLUE`/`JOIN`.
- **Pemain aktif mengetik `RED` untuk pindah tim:** baseline ditolak
  selama ronde berjalan (lihat Team Support §8 switching); pindah tim
  hanya antar-ronde.

### 2.11 Acceptance criteria

- [ ] `JOIN`, `join`, `!JOIN` dari penonton baru menghasilkan tepat satu
      avatar berlabel username di tim yang benar.
- [ ] Join duplikat tidak membuat avatar/skor kedua.
- [ ] Pemain ke-25 masuk antrean dengan posisi terlihat; promosi FIFO
      terjadi saat slot bebas sebelum pertarungan.
- [ ] Percobaan join <5 detik dari percobaan sebelumnya ditolak cooldown.
- [ ] `RED` saat RED berisi 12 tidak memasukkan pemain ke RED dan tidak
      memaksanya ke BLUE diam-diam.
- [ ] Reconnect `player_id` sama memulihkan identitas tanpa duplikasi.

---

## 3. Rival Matching System

### 3.1 Purpose

Memastikan setiap pemain aktif mempunyai lawan pribadi yang jelas,
seimbang, dan terlihat, sehingga prank selalu punya target bernama dan
rivalitas dapat berlanjut antar-ronde.

### 3.2 Responsibilities

- Memasangkan pemain RED dengan pemain BLUE sebagai rival pribadi.
- Menjaga pasangan tetap stabil selama ronde kecuali pemain keluar/masuk.
- Memasangkan ulang secara adil saat lawan keluar.
- Menyediakan target default untuk `TROLL` dan target revenge.
- Mencatat riwayat rivalitas sesi (menang/kalah/prank) untuk reputasi dan
  prompt kembali ("masih unggul 2–1").

### 3.3 Inputs

`player_joined`, `player_left`, perubahan fase, riwayat hasil ronde,
tantangan bernama bila fitur host tersedia (**Asumsi** lanjutan).

### 3.4 Outputs

`rival_assigned {player_id, rival_player_id}`, `rival_unassigned`,
pembaruan Rivalry Indicator, target default prank/revenge.

### 3.5 Internal state dan data structure

```text
RivalPair {
  pair_id: String
  red_player_id: String
  blue_player_id: String
  created_at_ms: int
  pranks_red_to_blue: int
  pranks_blue_to_red: int
  counters_red: int
  counters_blue: int
}
RivalryHistory {   # per pasangan player_id, selama sesi
  wins_a: int, wins_b: int, last_meet_round: int
}
MatchingState {
  pairs: Map<pair_id, RivalPair>
  unpaired_active: Set<player_id>
}
```

### 3.6 Processing flow

1. Saat pemain menjadi `ACTIVE`, masukkan ke daftar belum berpasangan.
2. Pasangkan pemain belum berpasangan dari RED dan BLUE. Prioritas
   pemasangan (**Asumsi** urutan baseline):
   a. Rival lama dari ronde sebelumnya yang sama-sama aktif kembali
      (melanjutkan rivalitas belum selesai).
   b. Pemain yang paling lama menunggu pasangan.
   c. Selisih skor/reputasi sesi terkecil, agar pertandingan terasa adil.
3. Bila jumlah tim tidak seimbang, pemain tanpa pasangan berstatus
   `UNPAIRED`: tetap tampil, dapat voting/activity, prank `TROLL`-nya
   diarahkan ke target tim lawan yang sah menurut aturan anti target
   berulang, atau ditahan dengan prompt "menunggu lawan" bila tidak ada
   target sah.
4. Pasangan dikunci selama TROLL_BATTLE/REVENGE/FINAL_CHAOS. Pemain baru
   tidak menyela pasangan yang sedang bertarung.
5. Bila seorang pemain keluar, pasangannya menjadi belum berpasangan dan
   dipasangkan ulang dengan pemain tim lawan yang belum berpasangan bila
   ada; bila tidak ada, status `UNPAIRED` sampai ronde berikut.
6. Di akhir ronde, hasil pasangan masuk `RivalryHistory` untuk prompt
   CHALLENGE ronde berikut.

### 3.7 Validation

- Rival harus pemain aktif tim lawan; tidak pernah diri sendiri, tidak
  pernah satu tim (baseline).
- Satu pemain maksimum satu rival pribadi pada satu waktu.
- Pasangan tidak berubah hanya karena skor berubah di tengah ronde.

### 3.8 Failure dan edge cases

- **Tim sangat timpang (mis. 12 RED vs 2 BLUE):** hanya 2 pasangan penuh;
  pemain RED tak berpasangan tidak boleh mengeroyok 2 BLUE tanpa batas —
  anti target berulang (§4.6) dan cooldown prank membatasi; UI jujur
  menampilkan status menunggu lawan. **Asumsi tuning:** host dapat
  menyeimbangkan dengan memindahkan pemain sukarela antar-ronde.
- **Lawan keluar tepat saat prank meluncur:** prank yang sudah sah
  diselesaikan visualnya atau dibatalkan tanpa menghukum pengirim;
  cooldown pengirim tidak digandakan.
- **Kedua rival keluar bersamaan:** pasangan dibubarkan, slot diisi dari
  antrean hanya pada fase yang mengizinkan.
- **Pemain kembali (reconnect) dan rival lamanya masih aktif:** pasangan
  lama dipulihkan bila keduanya belum berpasangan dengan orang lain.

### 3.9 Acceptance criteria

- [ ] Dengan ≥1 RED dan ≥1 BLUE aktif, pemasangan menghasilkan pasangan
      lintas tim yang ditampilkan Rivalry Indicator.
- [ ] `TROLL` tanpa target eksplisit mengenai rival pribadi pengirim.
- [ ] Lawan keluar memicu pemasangan ulang atau status `UNPAIRED` yang
      terlihat, bukan target hantu.
- [ ] Pasangan stabil selama satu ronde tanpa pemain keluar/masuk.

---

## 4. Prank System (kerangka umum)

### 4.1 Purpose

Menjalankan 12 prank kanonis sebagai intervensi komedi yang terlihat,
terbatas waktu, dapat dilawan (counter/revenge), dan aman secara humor:
efek mengubah avatar/situasi, bukan menyerang identitas pemain.

### 4.2 Responsibilities

- Menerima permintaan prank dari chat `TROLL`, gift tier, revenge, dan
  Community Chaos.
- Memilih/memvalidasi target, memeriksa cooldown, konflik, stacking, dan
  batas 12 efek aktif bersamaan.
- Menjalankan efek visual/audio/animasi di Godot dan mengakhirinya tepat
  waktu (expiration) tanpa sisa parameter.
- Membuka window counter 5 detik bagi korban yang berhak.
- Mencatat prank ke riwayat pemain/pasangan untuk revenge dan skor.

### 4.3 Inputs

| Input | Isi minimum |
|---|---|
| `prank_request` dari chat | pengirim, `TROLL`, timestamp, `event_id` |
| `prank_request` dari gift | pengirim gift, tier, prank terpetakan, target_mode, `event_id` |
| `prank_request` dari revenge | pemain berhak, target penyerang, `event_id` |
| `prank_request` komunitas | jenis chaos global, pemicu like meter |
| `counter_command` | korban, timestamp (diproses §6) |
| Perubahan fase | pembersihan/penyelesaian efek saat transisi |

### 4.4 Outputs

`prank_applied`, `prank_rejected {reason}`, `prank_expired`,
`counter_window_opened`, notifikasi UI (pengirim → target → akibat),
catatan riwayat untuk Revenge/Scoring.

### 4.5 Internal state dan data structure

```text
PrankDefinition {          # katalog §5, dari config
  prank_id, display_name, category, default_duration_ms,
  sender_cooldown_ms, target_cooldown_ms, priority,
  stack_policy, conflict_group, gift_tier_min, counterable
}
ActivePrank {
  instance_id, prank_id, source_player_id|null, target_player_id|null,
  target_scope: SINGLE | TEAM | GLOBAL | AREA,
  started_at_ms, expires_at_ms, priority,
  counter_window_until_ms|null, state: ACTIVE | COUNTERED | EXPIRED
}
PrankState {
  active: List<ActivePrank>          # maks 12 efek visual aktif
  last_prank_by_sender: Map<player_id, int>   # cooldown 8 detik
  recent_targets: Map<player_id, List<int>>   # anti target berulang
}
```

### 4.6 Processing flow dan validation

1. Validasi `event_id` unik, fase mengizinkan prank, pengirim sah
   (pemain aktif untuk `TROLL`; pengirim gift boleh penonton non-pemain).
2. Tentukan target: rival pribadi pengirim (chat), target_mode gift
   (`04`), penyerang tercatat (revenge), atau global (komunitas).
3. Periksa cooldown pengirim 8 detik untuk prank chat; cooldown gift tier
   5/10/20/45 detik untuk prank gift; revenge 1x/fase.
4. Periksa anti target berulang: target yang baru menerima prank beruntun
   mendapat perlindungan singkat. **Asumsi/Tuning awal:** maksimum 2 prank
   terarah mengenai pemain yang sama dalam jendela 10 detik; berikutnya
   dialihkan ke target sah lain atau ditolak `TARGET_PROTECTED` dengan
   prompt perisai. Nilai ini bukan kanonis dan wajib diuji.
5. Periksa stacking/conflict katalog §5 dan batas 12 efek aktif. Efek
   prioritas lebih tinggi dapat menggantikan efek kosmetik prioritas
   rendah; efek tidak ditumpuk tanpa batas pada satu avatar.
6. Terapkan efek di Godot, tampilkan notifikasi, buka counter window
   5 detik bila prank `counterable` dan target pemain tunggal.
7. Pada `expires_at_ms`, kembalikan semua parameter avatar/arena ke nilai
   dasar (expiration wajib idempoten: memanggil dua kali tidak merusak).
8. Catat hasil: mengenai/countered/expired, untuk skor dan revenge.

### 4.7 Failure dan edge cases

- **Target keluar sebelum efek mulai:** batalkan tanpa menghukum pengirim;
  tawarkan target sah lain hanya bila permintaan masih segar (TTL queue).
- **Efek aktif penuh (12):** permintaan prioritas rendah ditolak/antre
  singkat dengan notifikasi; gift prioritas tinggi mengikuti aturan queue
  `04`, tidak memaksa efek ke-13 yang merusak performa.
- **Fase berganti saat efek aktif:** efek diselesaikan dipercepat atau
  dibersihkan saat masuk RESULT; tidak ada avatar berkepala raksasa pada
  layar pemenang kecuali perayaan yang disengaja.
- **Prank global mengenai pemain yang sedang counter window:** window
  counter prank terarah sebelumnya tetap berlaku sampai habis; prank
  global sendiri tidak membuka counter individu (adil untuk semua).
- **Dua prank konflik pada avatar sama:** aturan conflict katalog
  menentukan menang/ganti/tolak; parameter tidak boleh tertinggal setengah.

### 4.8 Acceptance criteria kerangka

- [ ] Setiap prank katalog dapat dipicu, terlihat, berakhir tepat waktu,
      dan mengembalikan avatar ke keadaan dasar.
- [ ] Cooldown pengirim 8 detik dan batas 12 efek aktif ditegakkan.
- [ ] Korban prank terarah menerima counter window 5 detik yang terlihat.
- [ ] Target berulang dilindungi dan penolakan/pengalihan terlihat di UI.
- [ ] Tidak ada prank yang mengubah skor kemenangan secara langsung.

---

## 5. Katalog 12 prank kanonis

Konvensi katalog:

- **Durasi** adalah **Asumsi/Tuning awal** per prank (config), bukan nilai
  kanonis. Cooldown pengirim chat tetap kanonis 8 detik; cooldown gift
  mengikuti tier 5/10/20/45 detik. "Cooldown target" adalah jeda minimum
  sebelum prank yang sama mengenai target yang sama lagi (tuning).
- **Gift requirement** adalah pemetaan tier minimum yang diusulkan
  (config); gift aktual yang mengisi tier adalah
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` (lihat `04`).
- **Priority** skala 10 (kosmetik rendah) sampai 90 (chaos tertinggi);
  dipakai saat efek aktif mendekati batas 12.
- **Counter** berarti korban mendapat window `COUNTER` 5 detik kecuali
  dinyatakan global/tidak counterable.
- Semua prank berakhir dengan expiration yang mengembalikan parameter ke
  dasar; tidak ada efek permanen dalam satu ronde.

### 5.1 `GIANT_HEAD` — Kepala Raksasa

| Field | Spesifikasi |
|---|---|
| ID / nama | `GIANT_HEAD` / Kepala Raksasa |
| Deskripsi | Kepala avatar membesar tidak proporsional; tubuh tetap, ekspresi terkejut |
| Trigger | `TROLL` chat, gift tier ≥1, revenge |
| Target | Pemain tunggal (rival/target gift) |
| Durasi | 6 detik (tuning) |
| Cooldown | Pengirim 8 dtk; target sama 12 dtk (tuning); gift ikut cooldown tier |
| Visual | Kepala skala membesar bertahap, label username tetap terbaca di atas kepala |
| Animasi | Kepala bergoyang berat, avatar sempoyongan menjaga keseimbangan |
| Audio | Bunyi "pop"/mengembang kartun + reaksi penonton singkat |
| Gameplay impact | Kosmetik + membuka counter; tidak mengubah skor langsung |
| Counter | Ya, window 5 detik; berhasil = kepala kempes dan poin Counter |
| Gift requirement | Tier 1 Small Prank ke atas |
| Priority | 30 |
| Stack | Tidak stack dengan dirinya; pengulangan memperbarui durasi maksimum sekali |
| Conflict | Konflik skala dengan `TINY_BODY` (lihat §5.2); yang terakhir menang menggantikan |
| Expiration | Skala kepala kembali 1.0 dengan animasi kempes 0,4 detik |
| Implementasi Godot | Node `Head` (Node3D) di rig avatar; `AnimationPlayer` track `giant_head`; parameter `head_scale` 1.0→2.2 (tuning), tween masuk/keluar; label username di `Label3D`/UI overlay tidak ikut skala |

### 5.2 `TINY_BODY` — Tubuh Mungil

| Field | Spesifikasi |
|---|---|
| ID / nama | `TINY_BODY` / Tubuh Mungil |
| Deskripsi | Tubuh avatar mengecil, kepala relatif besar, suara/gerakan jadi imut konyol |
| Trigger | `TROLL` chat, gift tier ≥1, revenge |
| Target | Pemain tunggal |
| Durasi | 6 detik (tuning) |
| Cooldown | Pengirim 8 dtk; target sama 12 dtk (tuning) |
| Visual | Skala tubuh mengecil, bayangan/penanda tim tetap terlihat |
| Animasi | Langkah kecil cepat, melompat-lompat berusaha terlihat |
| Audio | Bunyi menyusut kartun, langkah kecil berdecit |
| Gameplay impact | Kosmetik + counter; avatar tetap dapat ditarget prank lain |
| Counter | Ya, window 5 detik |
| Gift requirement | Tier 1 ke atas |
| Priority | 30 |
| Stack | Tidak stack; perbarui durasi maksimum sekali |
| Conflict | Kelompok `SCALE` bersama `GIANT_HEAD`: hanya satu efek skala aktif; prank skala baru menggantikan yang lama dan menutup counter window lama |
| Expiration | Skala tubuh kembali 1.0 |
| Implementasi Godot | Node akar avatar `BodyRoot`; parameter `body_scale` 1.0→0.45 (tuning); `AnimationPlayer` `tiny_walk`; penanda tim dan label tidak ikut mengecil agar tetap terbaca |

### 5.3 `CLOWN_TRANSFORM` — Jadi Badut

| Field | Spesifikasi |
|---|---|
| ID / nama | `CLOWN_TRANSFORM` / Jadi Badut |
| Deskripsi | Avatar memakai kostum badut lengkap: hidung merah, rambut pelangi, sepatu besar |
| Trigger | Gift tier ≥2, revenge khusus; bukan prank chat dasar (baseline) |
| Target | Pemain tunggal |
| Durasi | 10 detik (tuning) |
| Cooldown | Gift tier 2 = 10 dtk; target sama 20 dtk (tuning) |
| Visual | Kostum badut menimpa warna tim sebagian; aksen tim tetap terlihat di syal/lencana |
| Animasi | Klakson hidung, sepatu berdecit, gerakan sirkus |
| Audio | Klakson badut + musik sirkus singkat |
| Gameplay impact | Transformasi menonjol; membuka counter; reputasi komedi tercatat |
| Counter | Ya, window 5 detik; berhasil = kostum lepas beterbangan |
| Gift requirement | Tier 2 Transformation ke atas |
| Priority | 50 |
| Stack | Tidak stack kostum; gift ulang memperbarui durasi terbatas |
| Conflict | Kelompok `COSTUME`; dapat berdampingan dengan efek skala dan wajah |
| Expiration | Kostum hilang dengan ledakan konfeti kecil |
| Implementasi Godot | Node `CostumeClown` (MeshInstance3D terpisah) `visible` true/false; `AnimationPlayer` `clown_idle`; parameter `costume_id`; aset kostum harus dibuat/dilisensi (lihat `06`) |

### 5.4 `SLIPPERY_FLOOR` — Lantai Licin

| Field | Spesifikasi |
|---|---|
| ID / nama | `SLIPPERY_FLOOR` / Lantai Licin |
| Deskripsi | Area lantai di bawah target/tim menjadi licin; avatar terpeleset berulang |
| Trigger | `TROLL` chat, gift tier ≥1, Community Chaos varian area |
| Target | Pemain tunggal atau area tim (gift tier ≥3 / komunitas) |
| Durasi | 7 detik (tuning) |
| Cooldown | Pengirim 8 dtk; area sama 15 dtk (tuning) |
| Visual | Lantai mengkilap basah, percikan, tanda "licin" kartun |
| Animasi | Kaki selip, tangan berputar menjaga keseimbangan, jatuh duduk lalu bangun |
| Audio | Bunyi selip kartun, gedebuk lembut |
| Gameplay impact | Avatar sibuk terpeleset; membuka counter bagi target tunggal |
| Counter | Target tunggal: ya 5 detik. Area/global: tidak counter individu |
| Gift requirement | Tier 1 tunggal; tier 3 untuk area tim |
| Priority | 40 |
| Stack | Area licin tidak ditumpuk; durasi area diperbarui maksimum sekali |
| Conflict | Berdampingan dengan transformasi; konflik animasi jatuh dengan `SILLY_DANCE` (jatuh menang sesaat) |
| Expiration | Kilap lantai memudar, avatar berdiri normal |
| Implementasi Godot | Node `FloorEffect` (decal/mesh datar transparan) di posisi target/area; parameter `slippery_until_ms`; `AnimationPlayer` avatar `slip_loop`; tanpa physics ragdoll wajib (animasi terpandu agar deterministik) |

### 5.5 `TOMATO_RAIN` — Hujan Tomat

| Field | Spesifikasi |
|---|---|
| ID / nama | `TOMATO_RAIN` / Hujan Tomat |
| Deskripsi | Tomat berjatuhan mengenai target atau seluruh arena |
| Trigger | Gift tier ≥2 tunggal; Community Chaos global; gift tier 4 global |
| Target | Pemain tunggal, tim, atau global |
| Durasi | 6 detik (tuning) |
| Cooldown | Gift tier terkait; global minimum mengikuti cooldown Community Chaos 60 dtk bila dari like meter |
| Visual | Partikel tomat jatuh, cipratan merah di avatar/lantai, label tetap terbaca |
| Animasi | Avatar menunduk, menangkis, mengibas tomat |
| Audio | Bunyi "splat" berurutan, sorakan penonton |
| Gameplay impact | Kekacauan visual; counter hanya untuk varian target tunggal |
| Counter | Tunggal: ya 5 detik. Tim/global: tidak |
| Gift requirement | Tier 2 tunggal; tier 4 atau Community Chaos untuk global |
| Priority | 60 (global 80) |
| Stack | Satu hujan aktif per scope; hujan global menggantikan hujan tunggal |
| Conflict | Partikel dibatasi anggaran VFX; mengalah pada efek prioritas lebih tinggi bila batas 12 tercapai |
| Expiration | Partikel berhenti, cipratan memudar ≤2 detik |
| Implementasi Godot | `GPUParticles3D`/`CPUParticles3D` node `TomatoRain` dengan `amount` dibatasi config; parameter `rain_scope`, `rain_intensity`; cipratan memakai decal/tekstur sementara, bukan mengubah material permanen |

### 5.6 `FOAM_EXPLOSION` — Ledakan Busa

| Field | Spesifikasi |
|---|---|
| ID / nama | `FOAM_EXPLOSION` / Ledakan Busa |
| Deskripsi | Busa meledak menutupi target/area lalu menyusut, menyisakan busa di kepala |
| Trigger | Gift tier ≥3, revenge, FINAL_CHAOS |
| Target | Pemain tunggal atau area kecil |
| Durasi | 7 detik (tuning) |
| Cooldown | Gift tier 3 = 20 dtk; target sama 20 dtk (tuning) |
| Visual | Gumpalan busa putih membesar lalu menyusut; wajah muncul kembali konyol |
| Animasi | Avatar terkejut, mengibas busa, bersin gelembung |
| Audio | Ledakan busa lembut + gelembung |
| Gameplay impact | Menutupi avatar sesaat (maksimum singkat agar label/identitas tidak hilang lama); membuka counter |
| Counter | Ya untuk target tunggal, window 5 detik |
| Gift requirement | Tier 3 Major Sabotage ke atas |
| Priority | 60 |
| Stack | Tidak stack pada target sama; area berdekatan digabung visualnya |
| Conflict | Menutupi `FUNNY_FACE` selama busa penuh; wajah tampil lagi sesudah busa menyusut |
| Expiration | Busa menyusut habis; tidak ada sisa material |
| Implementasi Godot | Node `FoamBurst` berisi beberapa `MeshInstance3D` bola busa + partikel gelembung; parameter `foam_scale` tween naik-turun; label username digambar di lapisan UI di atas busa |

### 5.7 `STICKY_NET` — Jaring Lengket

| Field | Spesifikasi |
|---|---|
| ID / nama | `STICKY_NET` / Jaring Lengket |
| Deskripsi | Jaring lengket menjerat avatar; ia berusaha lepas dengan gerakan konyol |
| Trigger | `TROLL` chat, gift tier ≥2, revenge |
| Target | Pemain tunggal |
| Durasi | 6 detik (tuning) |
| Cooldown | Pengirim 8 dtk; target sama 15 dtk (tuning) |
| Visual | Jaring transparan lengket menempel, benang elastis saat avatar bergerak |
| Animasi | Meronta, jaring melar, akhirnya lepas/putus |
| Audio | Bunyi lengket elastis kartun |
| Gameplay impact | Avatar terjerat (tidak dapat tampil menyerang selama terjerat secara visual); membuka counter |
| Counter | Ya 5 detik; berhasil = jaring mental balik ke pengirim secara visual |
| Gift requirement | Tier 2 ke atas; chat dasar boleh memicu versi singkat (**Config**) |
| Priority | 45 |
| Stack | Satu jaring per avatar |
| Conflict | Konflik animasi gerak dengan `SILLY_DANCE` dan `WIND_BLAST` (terjerat menang) |
| Expiration | Jaring putus dan hilang |
| Implementasi Godot | Node `StickyNet` mesh jaring mengikuti `BodyRoot`; parameter `net_tension`; `AnimationPlayer` `struggle_loop`; counter berhasil memutar animasi `net_rebound` ke arah pengirim |

### 5.8 `WIND_BLAST` — Hembusan Angin

| Field | Spesifikasi |
|---|---|
| ID / nama | `WIND_BLAST` / Hembusan Angin |
| Deskripsi | Angin kencang mendorong avatar/arena; rambut dan kostum berkibar, avatar miring |
| Trigger | `TROLL` chat, gift tier ≥2, Community Chaos |
| Target | Pemain tunggal, tim, atau global |
| Durasi | 5 detik (tuning) |
| Cooldown | Pengirim 8 dtk; global mengikuti pemicunya |
| Visual | Garis angin, daun/kertas beterbangan, avatar miring melawan angin |
| Animasi | Berjalan di tempat melawan angin, topi/aksesori hampir lepas |
| Audio | Desau angin kartun naik-turun |
| Gameplay impact | Menggeser posisi visual sesaat lalu kembali; counter untuk target tunggal |
| Counter | Tunggal: ya 5 detik. Global: tidak |
| Gift requirement | Tier 2 tunggal; tier 3+ untuk tim/global |
| Priority | 45 (global 70) |
| Stack | Arah angin tunggal per arena; hembusan baru menggantikan arah lama |
| Conflict | Konflik gerak dengan `STICKY_NET` (terjerat menang) dan `GRAVITY_FLIP` (gravitasi menang) |
| Expiration | Angin reda, avatar kembali ke slot posisi semula |
| Implementasi Godot | Node `WindEffect` partikel garis + parameter `wind_direction`, `wind_strength`; offset posisi avatar di-tween dan wajib kembali ke `arena_slot` asal; kamera tidak ikut bergeser |

### 5.9 `GRAVITY_FLIP` — Gravitasi Aneh

| Field | Spesifikasi |
|---|---|
| ID / nama | `GRAVITY_FLIP` / Gravitasi Aneh |
| Deskripsi | Gravitasi target/arena berbalik atau melemah; avatar melayang/terbalik sesaat |
| Trigger | Gift tier ≥3, FINAL_CHAOS, revenge khusus |
| Target | Pemain tunggal atau global (tier 4) |
| Durasi | 6 detik (tuning) |
| Cooldown | Gift tier 3 = 20 dtk / tier 4 = 45 dtk; target sama 25 dtk (tuning) |
| Visual | Avatar melayang/berputar perlahan, benda arena ikut melayang; label tetap tegak terbaca |
| Animasi | Berenang di udara, kaki mengayuh, mendarat konyol |
| Audio | Bunyi melayang naik, "boing" saat mendarat |
| Gameplay impact | Sabotase besar visual; membuka counter target tunggal |
| Counter | Tunggal: ya 5 detik. Global: tidak |
| Gift requirement | Tier 3 tunggal; tier 4 global |
| Priority | 70 (global 85) |
| Stack | Satu mode gravitasi arena pada satu waktu |
| Conflict | Kelompok `PHYSICS` bersama `WIND_BLAST`/`REVERSE_CONTROL`: prioritas tertinggi menang, yang lain ditolak/diantre |
| Expiration | Gravitasi normal, avatar mendarat di slot asal |
| Implementasi Godot | Parameter `gravity_mode` pada pengendali avatar; tween posisi Y dan rotasi `BodyRoot`; label username memakai UI overlay yang tidak ikut berputar; tanpa mengubah physics world global agar pemain lain tidak ikut rusak pada varian tunggal |

### 5.10 `FUNNY_FACE` — Wajah Konyol

| Field | Spesifikasi |
|---|---|
| ID / nama | `FUNNY_FACE` / Wajah Konyol |
| Deskripsi | Wajah avatar berubah konyol: mata juling, lidah keluar, alis naik-turun |
| Trigger | `TROLL` chat, gift tier ≥1, revenge |
| Target | Pemain tunggal |
| Durasi | 5 detik (tuning) |
| Cooldown | Pengirim 8 dtk; target sama 10 dtk (tuning) |
| Visual | Ekspresi wajah berlebihan, tetap ramah dan tidak menghina |
| Animasi | Wajah berganti-ganti ekspresi mengikuti irama bunyi |
| Audio | Bunyi pegas/klakson kecil tiap pergantian wajah |
| Gameplay impact | Kosmetik ringan; membuka counter |
| Counter | Ya 5 detik |
| Gift requirement | Tier 1 ke atas |
| Priority | 20 |
| Stack | Satu wajah konyol aktif; prank ulang mengganti varian wajah |
| Conflict | Tertutup sementara oleh `FOAM_EXPLOSION`; berdampingan dengan kostum/skala |
| Expiration | Wajah kembali ekspresi dasar |
| Implementasi Godot | Blend shape wajah atau pergantian tekstur/mesh wajah node `Face`; parameter `face_variant`; `AnimationPlayer` `funny_face_cycle`; aset ekspresi harus dibuat untuk rig avatar (`06`) |

### 5.11 `SILLY_DANCE` — Tarian Konyol

| Field | Spesifikasi |
|---|---|
| ID / nama | `SILLY_DANCE` / Tarian Konyol |
| Deskripsi | Avatar menari konyol tanpa bisa berhenti selama efek |
| Trigger | `TROLL` chat, gift tier ≥1, Community Chaos varian semua menari |
| Target | Pemain tunggal atau global |
| Durasi | 7 detik (tuning) |
| Cooldown | Pengirim 8 dtk; target sama 15 dtk (tuning) |
| Visual | Gerakan tari berlebihan, lampu panggung kecil menyorot target |
| Animasi | Loop tari konyol sinkron musik singkat |
| Audio | Musik tari konyol pendek; prioritas audio di bawah notifikasi penting |
| Gameplay impact | Avatar sibuk menari; membuka counter target tunggal |
| Counter | Tunggal: ya 5 detik. Global: tidak |
| Gift requirement | Tier 1 tunggal; Community Chaos/tier 4 untuk global |
| Priority | 35 (global 75) |
| Stack | Satu loop tari per avatar; global menggantikan tari tunggal |
| Conflict | Kalah dari `STICKY_NET` (terjerat), `SLIPPERY_FLOOR` (jatuh), `GRAVITY_FLIP` (melayang) |
| Expiration | Tari berhenti dengan pose akhir konyol lalu normal |
| Implementasi Godot | `AnimationPlayer`/`AnimationTree` state `silly_dance`; parameter `dance_variant`; lampu sorot `SpotLight3D` dibatasi jumlahnya demi performa; musik lewat bus audio prank (`06`) |

### 5.12 `REVERSE_CONTROL` — Kontrol Terbalik

| Field | Spesifikasi |
|---|---|
| ID / nama | `REVERSE_CONTROL` / Kontrol Terbalik |
| Deskripsi | Gerakan avatar terbalik: mau maju malah mundur, mau ke kiri malah ke kanan |
| Trigger | Gift tier ≥3, revenge khusus, FINAL_CHAOS |
| Target | Pemain tunggal |
| Durasi | 7 detik (tuning) |
| Cooldown | Gift tier 3 = 20 dtk; target sama 25 dtk (tuning) |
| Visual | Panah arah terbalik di atas avatar, avatar berjalan mundur konyol |
| Animasi | Langkah terbalik, berputar kebingungan, menabrak busa lembut |
| Audio | Bunyi mundur kendaraan kartun "beep-beep" pelan |
| Gameplay impact | Sabotase gerak; prank `TROLL` korban selama efek berisiko salah arah secara visual (**Asumsi:** tidak membatalkan perintah sah pemain secara skor; hanya visual/animasi agar tidak terasa curang) |
| Counter | Ya 5 detik |
| Gift requirement | Tier 3 Major Sabotage ke atas |
| Priority | 65 |
| Stack | Satu per avatar; tidak memperpanjang berulang tanpa jeda target |
| Conflict | Kelompok `PHYSICS`/`MOVEMENT`; kalah dari `GRAVITY_FLIP`, menang atas `SILLY_DANCE` |
| Expiration | Arah gerak normal, panah hilang |
| Implementasi Godot | Parameter `control_reversed` pada pengendali animasi avatar; `AnimationPlayer` `walk_reversed`; ikon panah UI overlay; tidak mengubah pemetaan perintah chat pemain |

### 5.13 Ringkasan konflik dan stacking

| Kelompok konflik | Anggota | Aturan |
|---|---|---|
| `SCALE` | `GIANT_HEAD`, `TINY_BODY` | Satu aktif; baru menggantikan lama |
| `COSTUME` | `CLOWN_TRANSFORM` | Satu kostum; berdampingan kelompok lain |
| `FACE` | `FUNNY_FACE` | Satu wajah; tertutup busa sementara |
| `MOVEMENT` | `STICKY_NET`, `SILLY_DANCE`, `REVERSE_CONTROL`, `SLIPPERY_FLOOR` | Animasi gerak satu pemenang menurut prioritas prank |
| `PHYSICS` | `WIND_BLAST`, `GRAVITY_FLIP`, `REVERSE_CONTROL` | Prioritas tertinggi menang |
| `AREA/GLOBAL` | `TOMATO_RAIN`, `FOAM_EXPLOSION`, `SLIPPERY_FLOOR` area | Satu per scope; global menggantikan tunggal sejenis |

Batas 12 efek aktif bersamaan selalu menang atas keinginan stacking.
Efek yang digantikan ditutup rapi (parameter dikembalikan) dan dicatat
sebagai `REPLACED`, bukan `EXPIRED` biasa, agar analitik jujur.

### 5.14 Acceptance criteria katalog

- [ ] Ke-12 prank kanonis ada dengan seluruh field §5.1–§5.12 terisi.
- [ ] Setiap prank punya jalan counter atau alasan eksplisit tidak
      counterable (global/area).
- [ ] Konflik `SCALE`/`MOVEMENT`/`PHYSICS` tidak meninggalkan parameter
      avatar setengah berubah.
- [ ] Expiration setiap prank mengembalikan avatar/arena ke dasar dan
      dapat dipanggil ulang tanpa error.
- [ ] Gift requirement hanya menyebut tier, tidak mengarang gift ID/harga.

---

## 6. Counterattack System

### 6.1 Purpose

Memberi korban prank kesempatan membalas seketika, sehingga prank
membuka interaksi dua arah dan pemain terampil/aktif dapat mengalahkan
serangan gift sekalipun.

### 6.2 Responsibilities

- Membuka window counter 5 detik saat prank terarah yang counterable
  mengenai pemain.
- Memvalidasi perintah `COUNTER` dari korban yang benar dalam window.
- Menentukan berhasil/gagal, menjalankan animasi pembalikan, dan memberi
  skor Counter.
- Menutup window tepat waktu dan mencegah counter ganda untuk satu prank.

### 6.3 Jenis counter

| Jenis | Pemicu | Hasil visual | Syarat |
|---|---|---|---|
| Reflect | `COUNTER` sangat cepat di awal window (**Asumsi/Tuning:** ambang reaksi, mis. ≤2 detik) | Efek mental balik ke pengirim | Prank terarah counterable, pengirim masih aktif |
| Escape | `COUNTER` dalam window 5 detik | Efek lepas/netral, korban bebas | Prank terarah counterable |
| Team Rescue | Rekan tim mengetik `COUNTER` membantu korban (**Asumsi** fitur baseline opsional; config dapat mematikan) | Rekan menarik korban lepas | Rekan satu tim, korban dalam window, cooldown penyelamat berlaku |

Baseline yang wajib adalah Reflect/Escape oleh korban sendiri. Team
Rescue dilabeli asumsi agar tidak dianggap kanonis sebelum diuji apakah
membantu atau justru membingungkan.

### 6.4 Inputs, outputs, internal state

Inputs: `prank_applied` (korban, pengirim, prank, timestamp),
`chat_command COUNTER`, perubahan fase, pemain keluar.

Outputs: `counter_window_opened`, `counter_succeeded {kind}`,
`counter_failed {reason}`, skor Counter, notifikasi UI, catatan riwayat.

```text
CounterWindow {
  prank_instance_id, victim_player_id, attacker_player_id|null,
  opened_at_ms, closes_at_ms,   # opened + 5000 ms kanonis
  state: OPEN | SUCCEEDED | FAILED | EXPIRED | CANCELLED
}
```

### 6.5 Processing flow

1. Prank terarah counterable mengenai korban → buat `CounterWindow`,
   tampilkan prompt "COUNTER!" + hitung mundur 5 detik pada kartu korban.
2. Perintah `COUNTER` tiba: normalisasi (case-insensitive, `!` diterima),
   validasi pengirim adalah korban (atau rekan tim bila Team Rescue aktif),
   window masih `OPEN`, `event_id` belum diproses.
3. Berhasil: tutup window `SUCCEEDED`; hentikan/perbalik efek prank;
   beri skor Counter kepada korban (komponen 25%); catat untuk reputasi;
   pengirim prank tidak dihukum skor, hanya menanggung efek balik visual
   pada Reflect.
4. Gagal karena terlambat/salah pemain/fase berubah: window `FAILED` atau
   `EXPIRED`; efek prank berjalan sampai expiration normal; korban tetap
   berhak revenge di fase REVENGE.
5. Satu prank hanya dapat di-counter sekali. `COUNTER` tanpa window aktif
   ditolak `NO_COUNTER_WINDOW` dan tidak memberi Activity spam.

### 6.6 Biaya, interaksi, skor

- Biaya: gratis. Counter tidak memerlukan gift. Inilah penyeimbang utama
  gift. Biaya tidak langsungnya adalah perhatian dan kecepatan reaksi.
- Interaksi gift: prank dari gift tier berapa pun yang terarah dan
  counterable tetap dapat di-counter; tier besar lebih sulit secara
  visual/animasi, bukan mustahil secara aturan. **Asumsi tuning:** window
  tetap 5 detik untuk semua tier agar aturan mudah dipahami.
- Skor: keberhasilan menambah komponen Counter korban; Reflect memberi
  nilai lebih besar dari Escape (**Config/Tuning** nilai poin; bobot
  komponen total tetap 25%).
- Kegagalan tidak mengurangi skor; hukuman gagal adalah efek prank berjalan
  penuh. Mengurangi skor karena gagal counter akan menghukum korban dua kali.

### 6.7 Validation, failure, edge cases

- `COUNTER` dari penyerang sendiri ditolak.
- `COUNTER` berulang dalam window yang sama: pertama yang sah menentukan
  hasil; sisanya duplikat/ditolak.
- Korban keluar saat window terbuka: window `CANCELLED`, tidak ada skor.
- Fase berganti saat window terbuka: window yang dibuka di akhir
  TROLL_BATTLE boleh diselesaikan di awal REVENGE bila sisa waktunya masih
  ada (**Asumsi** keadilan); window tidak dibuka baru di RESULT.
- Latensi event: keputusan memakai timestamp event ter-normalisasi dan
  waktu terima bridge secara konsisten; selisih kecil di batas 5 detik
  dicatat untuk tuning, bukan diputuskan diam-diam berbeda tiap ronde.
  Ketepatan timestamp sumber adalah
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

### 6.8 Acceptance criteria

- [ ] Korban prank terarah melihat prompt counter dengan hitung mundur 5 detik.
- [ ] `COUNTER` sah dalam window menghentikan/membalik efek dan menambah
      skor Counter tepat sekali.
- [ ] `COUNTER` terlambat, dari pemain salah, atau tanpa window tidak
      memberi skor dan tidak menghentikan efek.
- [ ] Prank gift terarah tetap dapat di-counter tanpa gift balasan.

---

## 7. Revenge System

### 7.1 Purpose

Mengubah rasa "saya dijahili" menjadi tujuan berikutnya yang jelas:
korban berhak membalas penyerangnya pada fase REVENGE, dan rivalitas
berlanjut bila balas dendam gagal atau belum tuntas.

### 7.2 Responsibilities

- Mencatat hak revenge dari prank yang diterima pemain.
- Membuka penggunaan hak pada fase REVENGE (30 detik), 1x per fase per pemain.
- Menentukan target revenge dan pilihan prank revenge.
- Menangani target keluar, revenge berulang, dan keberhasilan/gagal.

### 7.3 Hak dan waktu

- Hak diperoleh pemain aktif yang menerima prank terarah sah selama
  TROLL_BATTLE (dan FINAL_CHAOS untuk ronde berikut bila dicatat sebagai
  utang rivalitas; **Asumsi** pencatatan lintas ronde).
- Hak digunakan dengan perintah `REVENGE` hanya pada fase REVENGE.
- Batas kanonis: 1x per fase per pemain, berapa pun banyaknya prank yang
  diterima. Banyak prank memperkuat alasan dan dapat menaikkan kekuatan
  visual revenge (**Config/Tuning**), bukan jumlah hak.
- Hak yang tidak dipakai sampai fase REVENGE berakhir hangus untuk ronde
  itu; riwayat rivalitas tetap tercatat untuk prompt ronde berikut.

### 7.4 Target dan pilihan

Urutan penentuan target:

1. Penyerang terakhir yang prank-nya mengenai pemain dan masih aktif.
2. Penyerang dengan prank terbanyak ke pemain itu ronde ini, bila masih aktif.
3. Rival pribadi saat ini.
4. Bila tidak ada target sah (semua keluar): revenge menjadi prank area
   kecil ke tim lawan atau dikonversi poin Activity kecil, dengan
   penjelasan UI. Pilihan konversi adalah **Config/Tuning**, bukan diam-diam hangus.

Pilihan prank revenge: sistem memilih prank revenge yang menonjol dari
katalog (mis. `CLOWN_TRANSFORM`, `STICKY_NET`, `GIANT_HEAD`) secara
bergiliran/acak ter-seed agar tidak monoton. **Asumsi lanjutan:** pemain
dapat memilih lewat perintah tambahan di masa depan; baseline satu perintah
`REVENGE` agar sederhana.

### 7.5 Inputs, outputs, internal state

Inputs: riwayat `prank_applied`, `chat_command REVENGE`, perubahan fase,
pemain keluar, hasil counter.

Outputs: `revenge_ready`, `revenge_executed`, `revenge_rejected`,
notifikasi "BALAS DENDAM A → B", skor Counter/revenge, pembaruan riwayat rivalitas.

```text
RevengeRight {
  player_id, round_id, earned_from: List<prank_instance_id>,
  primary_attacker_id|null, state: EARNED | READY | USED | EXPIRED,
  used_at_ms|null
}
```

### 7.6 Processing flow

1. Prank terarah mengenai pemain → catat/Perbarui `RevengeRight` ronde ini.
2. Masuk fase REVENGE → hak `EARNED` menjadi `READY`; UI menyorot pemain
   berhak dan prompt `REVENGE` + Revenge Countdown fase.
3. Pemain mengetik `REVENGE` → validasi fase, hak `READY`, belum dipakai
   fase ini, cooldown/queue, target sah menurut §7.4.
4. Eksekusi prank revenge ke target; target mendapat counter window 5
   detik seperti prank terarah lain — revenge pun dapat digagalkan,
   sehingga drama berlanjut.
5. Sukses (prank mengenai dan tidak di-counter penuh): skor Counter/
   revenge untuk penuntut, riwayat rivalitas diperbarui, notifikasi besar.
   Di-counter target: penuntut tetap mendapat pengakuan usaha/Activity
   kecil (**Tuning**), target mendapat skor Counter.
6. Hak menjadi `USED`. `REVENGE` kedua pada fase sama ditolak.

### 7.7 Cooldown, berulang, target keluar

- Cooldown kanonis: 1x/fase/pemain. Tidak ada cooldown detik tambahan
  baseline selain batas fase.
- Revenge berulang antar-ronde diizinkan dan justru diinginkan: rivalitas
  panjang adalah retensi. Sistem menampilkan skor rivalitas sesi.
- Target keluar sebelum revenge dieksekusi: ikuti urutan §7.4; pemain
  tidak kehilangan hak hanya karena penyerangnya kabur.
- Penuntut keluar: hak hangus; tidak dialihkan ke pemain lain.
- Dua pemain saling revenge bersamaan: keduanya sah; queue prioritas dan
  counter window masing-masing berjalan; animasi tidak boleh saling
  membatalkan tanpa catatan hasil.

### 7.8 Validation, failure, edge cases

- `REVENGE` di luar fase REVENGE ditolak `WRONG_PHASE` dengan prompt fase
  yang benar, bukan dieksekusi diam-diam nanti.
- Pemain tanpa hak mengetik `REVENGE`: ditolak `NO_REVENGE_RIGHT`.
- Gift tidak membeli hak revenge tambahan dan tidak menghapus hak orang
  lain. Gifter yang bukan pemain aktif tidak menuntut revenge atas nama
  pemain.
- Revenge tidak boleh menarget pemain satu tim pada baseline.

### 7.9 Acceptance criteria

- [ ] Korban prank terarah mendapat hak revenge yang terlihat di fase REVENGE.
- [ ] `REVENGE` sah mengeksekusi tepat satu prank revenge ke target yang benar.
- [ ] `REVENGE` kedua dalam fase sama dan `REVENGE` tanpa hak ditolak.
- [ ] Target revenge keluar tidak menghapus hak penuntut.
- [ ] Target revenge mendapat counter window 5 detik.

---

## 8. Team Support System

### 8.1 Purpose

Memberi konteks sosial RED vs BLUE yang mendukung — bukan menenggelamkan —
Personal Rivalry: penonton yang belum punya lawan pribadi tetap punya
pihak untuk didukung.

### 8.2 Responsibilities

- Assignment tim RED/BLUE dan penyeimbangan jumlah.
- Menghitung kontribusi dan skor tim dari anggota aktif.
- Menjalankan team meter dan event tim (dukungan, sorakan, prank area tim).
- Menentukan kemenangan tim dan leaderboard tim.
- Mengatur switching tim yang adil.

### 8.3 Assignment dan balance

- `RED`/`BLUE` eksplisit dihormati bila slot tim <12; `JOIN` umum masuk
  tim lebih sedikit (seri → RED, deterministik).
- Keseimbangan jumlah dijaga saat join; keseimbangan kekuatan (skor sesi)
  adalah **Asumsi/Tuning** lanjutan dan tidak boleh memindahkan pemain
  diam-diam di tengah ronde.
- Contoh: RED 10, BLUE 7. Tiga `JOIN` umum berikutnya masuk BLUE, BLUE,
  lalu tim lebih sedikit berikutnya, sampai selisih mengecil.

### 8.4 Contribution dan score

- Skor tim adalah agregasi skor pribadi anggota aktif ronde itu.
  **Asumsi baseline:** rata-rata skor anggota aktif, bukan total mentah,
  agar tim berisi lebih banyak pemain tidak otomatis menang. Metode
  agregasi final wajib konsisten dengan dokumen scoring/leaderboard.
- Kontribusi individu ditampilkan pada kartu pemain (prank, counter,
  voting diterima, activity) agar anggota tim kecil tetap terlihat.
- Gift ke anggota tim tidak menambah skor tim secara langsung; gift hanya
  memicu intervensi. Dukungan tim lewat gift diakui notifikasi dan team
  meter kosmetik/chaos, bukan poin kemenangan.

### 8.5 Team meter dan event tim

- Team meter naik dari aktivitas sah anggota dan dukungan penonton
  (vote untuk anggota tim, like saat sorotan tim, gift intervensi untuk
  tim). Parameter kenaikan adalah **Config/Tuning**.
- Meter penuh memicu event tim komedi (mis. sorakan visual, `SILLY_DANCE`
  tim singkat, hujan konfeti warna tim) yang tidak menambah skor langsung.
- Meter reset sesudah trigger dan punya cooldown agar tidak spam;
  nilai ambang/cooldown adalah tuning, berbeda dari like meter kanonis
  500/60 detik yang khusus Community Chaos.

### 8.6 Victory dan leaderboard

- Kemenangan tim diumumkan di RESULT bersama pemenang pribadi; sorotan
  utama tetap pemenang pribadi.
- Leaderboard menampilkan: peringkat pribadi ronde, peringkat tim,
  rivalitas terpanas (pasangan dengan prank/counter terbanyak), dan
  pendukung teratas sesi bila data tersedia.
- Seri tim mengikuti pemecah seri agregat anggota (counter total, voting
  total) lalu dinyatakan seri bersama; tidak ada pemenang acak.

### 8.7 Switching

- Pindah tim dilarang di tengah ronde (mencegah kabur ke tim menang).
- Antar-ronde, pemain dapat memilih tim lain lewat `RED`/`BLUE` saat
  JOIN berikutnya bila slot tersedia; riwayat rivalitas pribadi tetap
  tercatat, pasangan rival dihitung ulang lintas tim baru.
- Host dapat memindahkan pemain antar-ronde untuk menyeimbangkan jumlah,
  dengan pemberitahuan UI.

### 8.8 Inputs, outputs, internal state

Inputs: `player_joined/left`, skor komponen anggota, vote, gift
intervensi, like, perubahan fase.
Outputs: skor tim, team meter, event tim, kemenangan tim, leaderboard.

```text
TeamState {
  team: RED | BLUE, member_ids: Set<player_id>,
  aggregate_score: float, meter: float, meter_cooldown_until_ms: int,
  wins_session: int
}
```

### 8.9 Validation, failure, edge cases

- Tim kosong: tim lain tidak dinyatakan menang atas ketiadaan lawan;
  jalur tanpa pemain `01` §8.12 berlaku.
- Anggota keluar di tengah ronde: skor yang sudah diperoleh tetap masuk
  agregasi ronde menurut aturan scoring; rata-rata tidak melonjak hanya
  karena anggota skor rendah keluar (**Asumsi** anti-manipulasi: penyebut
  memakai jumlah anggota maksimum ronde atau aturan setara di dokumen scoring).
- Semua anggota satu tim keluar: kemenangan tim dibatalkan/dinyatakan
  tidak ada pemenang tim; pemenang pribadi tetap dapat diumumkan dari
  pemain aktif tersisa bila pertandingan sah sudah berjalan.

### 8.10 Acceptance criteria

- [ ] Join umum menyeimbangkan RED/BLUE; join eksplisit dihormati selama slot ada.
- [ ] Skor tim tidak bertambah langsung oleh gift.
- [ ] Switching di tengah ronde ditolak; antar-ronde diizinkan bila slot ada.
- [ ] RESULT mengumumkan pemenang pribadi dan tim (atau seri/kosong secara jujur).

---

## 9. Community Event System

### 9.1 Purpose

Memberi penonton pasif kuasa kolektif yang terlihat: like, voting massal,
dan dukungan bersama memicu kekacauan komedi global yang adil bagi semua
pemain.

### 9.2 Responsibilities

- Menghitung like meter menuju ambang Community Chaos.
- Mengelola chaos meter dan team meter komunitas.
- Memicu global prank saat ambang tercapai, dengan reset dan cooldown.
- Mencegah spam like/event menggandakan trigger.

### 9.3 Like meter dan Community Chaos (kanonis)

- Ambang: **500 like** (config) memicu **Community Chaos**.
- Sesudah trigger: meter reset ke 0 dan cooldown **60 detik** sebelum
  trigger berikutnya dapat terjadi. Like selama cooldown tetap dihitung
  untuk tampilan/analitik tetapi tidak memicu chaos kedua sebelum cooldown
  selesai; apakah like cooldown mengisi meter berikutnya adalah
  **Config/Tuning** yang harus dipilih satu dan konsisten di UI.
  Baseline dokumen ini: meter tetap 0 selama cooldown, lalu mulai mengisi
  lagi, agar janji UI "500 lagi" selalu benar.
- Community Chaos memilih prank global dari katalog yang aman global:
  `TOMATO_RAIN` global, `SILLY_DANCE` global, `WIND_BLAST` global, atau
  varian area `SLIPPERY_FLOOR`. Pilihan bergiliran agar bervariasi.
- Chaos global mengenai kedua tim secara adil, tidak membuka counter
  individu, dan tidak menambah/mengurangi skor kemenangan langsung.

### 9.4 Chaos meter dan team meter

- **Chaos meter** adalah tampilan gabungan ketegangan arena: naik oleh
  prank, counter, revenge, dan gift intervensi; turun perlahan. Ia adalah
  indikator dramatis dan dapat memicu varian chaos kecil pada ambang
  config. Ia tidak menggantikan like meter kanonis.
- **Team meter** dijelaskan di §8.5; komunitas mendukung tim lewat vote/
  like/gift intervensi.
- Ketiga meter harus dibedakan visual dan labelnya di UI agar penonton
  tahu meter mana yang hampir penuh dan apa akibatnya (`05`).

### 9.5 Threshold dan anti-spam

- Like dihitung dari event like ter-normalisasi; duplikat `event_id`
  tidak dihitung dua kali. Cara TikFinity melaporkan like (per tap atau
  agregat) adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`;
  bridge menormalisasi menjadi `like_count_delta` dan game hanya percaya
  delta ter-normalisasi yang lolos validasi kewajaran config.
- Lonjakan like tidak wajar dibatasi rate limit config agar satu sumber
  spam tidak memicu chaos terus-menerus; cooldown 60 detik adalah pagar utama.
- Trigger chaos masuk queue prioritas COMMUNITY; bila arena sedang penuh
  efek (12), chaos global prioritas tinggi menggantikan efek kosmetik
  rendah atau menunggu singkat dalam TTL, tidak hilang tanpa notifikasi.

### 9.6 Inputs, outputs, internal state

Inputs: event like ter-normalisasi, vote, gift intervensi, prank/counter/
revenge (chaos meter), perubahan fase.
Outputs: nilai meter untuk UI, `community_chaos_triggered`, global prank
request, notifikasi.

```text
CommunityState {
  like_meter: int, like_threshold: 500,
  chaos_cooldown_until_ms: int,
  chaos_meter: float, last_chaos_prank_id: String|null
}
```

### 9.7 Processing flow

1. Event like sah menambah `like_meter` sebesar delta ter-normalisasi.
2. Bila meter ≥500, cooldown selesai, dan fase mengizinkan chaos
   (TROLL_BATTLE/REVENGE/FINAL_CHAOS baseline): picu Community Chaos,
   reset meter 0, mulai cooldown 60 detik.
3. Bila ambang tercapai di CHALLENGE/JOIN/RESULT: chaos ditahan sampai
   fase pertarungan berikutnya atau dikonversi perayaan kosmetik RESULT,
   sesuai config; UI tidak menjanjikan chaos yang tidak terjadi.
4. Global prank dieksekusi lewat Prank System dengan scope GLOBAL dan
   prioritas katalog; notifikasi menyebut komunitas sebagai pemicu.

### 9.8 Failure dan edge cases

- Like meter mencapai ambang berkali-kali karena event duplikat: dedupe
  dan cooldown mencegah chaos beruntun.
- Tidak ada pemain aktif saat chaos terpicu: chaos menjadi demo arena
  kosmetik atau ditahan; tidak ada korban palsu.
- Chaos global bersamaan gift tier 4: keduanya diakui; eksekusi diatur
  priority queue dan batas 12 efek; yang menunggu diberi notifikasi antrean.
- Meter UI dan meter internal tidak boleh berbeda: satu sumber kebenaran
  di state komunitas, UI hanya menampilkan.

### 9.9 Acceptance criteria

- [ ] 500 like sah memicu tepat satu Community Chaos, meter reset,
      cooldown 60 detik ditegakkan.
- [ ] Like duplikat/spam tidak menggandakan trigger.
- [ ] Chaos global mengenai kedua tim, tanpa counter individu dan tanpa
      perubahan skor langsung.
- [ ] UI meter menunjukkan kemajuan dan cooldown secara jujur.

---

## 10. Interaksi antar-sistem (ringkasan alur)

```text
JOIN ─► Player Join ─► Rival Matching ─► target TROLL
TROLL/gift ─► Prank System ─► korban ─► Counterattack (5 dtk)
                                   └─► hak Revenge ─► fase REVENGE
Vote/like/gift ─► Team Support + Community Event ─► meter/chaos
Semua hasil ─► Scoring (30/30/25/15) ─► RESULT + Leaderboard
```

Tidak ada sistem yang boleh melewati validasi sistem lain: gift tidak
melewati anti target berulang, revenge tidak melewati counter target,
community chaos tidak melewati batas efek aktif.
