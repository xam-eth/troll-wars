# 15 — Scoring and Leaderboard

> Dokumen ini adalah spesifikasi desain. Bobot skor di bawah adalah
> **hipotesis awal untuk diuji**, bukan hasil pengukuran. Belum ada klaim
> bahwa formula ini sudah teruji adil, seru, atau seimbang di LIVE nyata.
> Nilai kanonis mengikuti `CANONICAL-CONSTANTS.md`; bila ada konflik, file
> konstanta yang menang.

## 1. Purpose dan prinsip yang tidak bisa ditawar

Sistem scoring menentukan siapa menang — pemain dan tim — dan menampilkan
leaderboard yang membuat penonton peduli. Satu prinsip mengikat seluruh
dokumen ini, dari konstanta kanonis:

> **Gift TIDAK menambah skor kemenangan.** Gift membeli intervensi komedi,
> bukan kemenangan.

Konsekuensi langsungnya:

- Skor hanya berasal dari empat komponen perilaku bermain: **Challenge
  30%**, **Voting 30%**, **Counter 25%**, **Activity 15%**.
- Penonton yang tidak pernah mengirim gift harus bisa menang melawan
  penonton yang mengirim gift tier tertinggi. Bila playtest menunjukkan
  sebaliknya terjadi secara tidak langsung (mis. prank gift terlalu sering
  menggagalkan counter lawan), yang diperbaiki adalah kekuatan/cooldown
  prank, bukan dengan memberi gift nilai skor.
- Setiap usulan fitur yang secara efektif menukar uang dengan poin —
  termasuk bentuk terselubung seperti "gift membuka vote kedua" atau
  "gift melompati antrean arena" — ditolak di level desain. Dokumen 14
  §9.6 sudah menerapkan ini ke antrean slot; dokumen ini menerapkannya ke
  skor dan vote.

Tujuan sekunder: skor harus **bisa dijelaskan ke penonton dalam satu
kalimat per komponen** ("menang challenge, dipilih penonton, berhasil
counter, aktif terus"). Formula yang tidak bisa dijelaskan tidak akan
dipercaya, dan leaderboard yang tidak dipercaya tidak menahan penonton.

## 2. Responsibilities

- Menghitung skor match per pemain dari empat komponen, dengan formula
  eksplisit dan batas yang jelas.
- Menegakkan aturan voting (`VOTE <username>`, anti self-vote, 1 vote per
  pemain per match).
- Menentukan pemenang pemain dan pemenang tim, termasuk tie breaker
  berurutan yang deterministik.
- Memelihara player leaderboard (match + sesi), team leaderboard, dan
  lifetime statistics (per sesi secara default; lihat §11).
- Mereset skor antar-match tanpa menghapus statistik sesi.
- Menolak manipulasi yang bisa ditolak (spam, vote dobel) dan mengakui
  jujur yang tidak bisa (multi-akun).

Bukan tanggung jawab dokumen ini: identitas pemain (dokumen 14), urutan
dan penahanan event (dokumen 16), efek visual prank/gift (dokumen sistem
prank/gift), dan mapping gift ke tier (dokumen 18; gift ID dan harga tidak
dikarang di mana pun).

## 3. Inputs

| Input | Sumber | Dipakai untuk |
|---|---|---|
| Hasil challenge per pemain | Sistem challenge, fase `CHALLENGE` 15 dtk | Komponen Challenge |
| Perintah `VOTE <username>` | Chat, lewat queue | Komponen Voting |
| Perintah `COUNTER` yang berhasil | Sistem prank/counter; counter window 5 dtk | Komponen Counter |
| Perintah `TROLL` / `REVENGE` yang sah | Chat, lewat queue; revenge 1x per fase per pemain | Komponen Activity (dan pemicu prank di sistem lain) |
| Aktivitas sah lain (join tepat waktu, chat perintah valid) | Sistem pemain (dokumen 14) | Komponen Activity |
| Roster + tim | Dokumen 14 | Batas peserta, skor tim |
| Transisi fase | Match state machine | Membuka/menutup jendela komponen |
| Event gift | Bridge, lewat queue | **Bukan** input skor. Hanya intervensi/visual (§9) |

Semua input skor harus sudah melewati validasi queue dan cooldown
(dokumen 16). Scoring tidak menghitung event mentah; ia menghitung
**peristiwa permainan yang sah** yang dinyatakan sistem lain. Pemisahan
ini penting: spam yang ditolak queue tidak pernah mencapai scoring,
sehingga scoring tidak perlu menebak mana aktivitas yang asli.

## 4. Outputs

| Output | Konsumen | Isi |
|---|---|---|
| `ScoreUpdated` | HUD arena | `player_id`, skor total sementara, rincian 4 komponen |
| `VoteAccepted` / `VoteRejected` | UI, log | pemilih, target, kode alasan bila ditolak |
| `MatchResult` | Layar `RESULT` 10 dtk | peringkat pemain, pemenang pemain, skor tim, pemenang tim |
| `LeaderboardSnapshot` | Layar antar-match | peringkat sesi pemain + tim |
| `LifetimeStatsUpdated` | Layar profil/statistik | statistik kumulatif sesi per pemain |

Skor sementara boleh ditampilkan selama match (membangun ketegangan),
tetapi komponen Voting hanya final sesudah jendela vote ditutup (§7);
tampilan harus membedakan "sementara" dari "final" agar penonton tidak
merasa hasil berubah diam-diam.

## 5. Formula skor

### 5.1 Bentuk umum

Setiap komponen dinormalisasi ke skala **0–100**, lalu digabung dengan
bobot kanonis:

```
score_total = 0.30 * score_challenge
            + 0.30 * score_voting
            + 0.25 * score_counter
            + 0.15 * score_activity
```

- `score_total` berada di rentang **0–100** secara konstruksi; tidak ada
  jalur untuk melewati 100 atau turun di bawah 0 (§6).
- Bobot 30/30/25/15 adalah **hipotesis awal**: challenge dan voting
  dianggap sama penting (kemampuan + popularitas), counter sedikit di
  bawahnya (reaksi), activity pendukung. Hipotesis ini wajib diuji di
  playtest dan diubah lewat konfigurasi (dokumen 18), bukan dengan
  mengedit kode diam-diam. Perubahan bobot harus tercatat versinya agar
  leaderboard antar-sesi tidak dibandingkan secara menyesatkan.
- Skor disimpan sebagai bilangan desimal presisi penuh selama match dan
  **dibulatkan hanya untuk tampilan** (usulan: 1 angka desimal).
  **Asumsi A-15.1.** Peringkat dan tie breaker memakai nilai belum
  dibulatkan, supaya dua pemain yang tampil "72,5" tidak dinyatakan seri
  padahal nilainya berbeda.

### 5.2 Komponen Challenge (30%)

Fase `CHALLENGE` berlangsung 15 detik. Bentuk finalnya (26 Des 2026,
menggantikan tap-race placeholder): **TEBAK KATA KILAT** — 3 petunjuk +
huruf acak tampil bergantian (jendela 5 detik/soal), penonton mengetik
kata jawaban langsung di komen TikTok. Benar pertama per soal 6–10 poin
(bonus kecepatan), berikutnya 5/3/2; satu jawaban berpoin per pemain per
ronde dan cooldown tebakan salah sebagai anti-spam; menjawab sekaligus
auto-join arena. Maksimum 10 poin/ronde. Implementasi:
`bridge/src/challenge.js`. Kontrak skornya:

- Sistem challenge melaporkan per pemain `challenge_points_earned` dan
  `challenge_points_max` untuk match itu.
- `score_challenge = 100 * earned / max`, dibatasi 0–100.
- Pemain yang bergabung sesudah fase `CHALLENGE` (join di fase `JOIN`)
  mendapat `score_challenge = 0` untuk match itu. **Asumsi A-15.2:**
  tidak ada kompensasi rata-rata; keterlambatan adalah kerugian yang
  terlihat dan mendorong join awal. Bila playtest menunjukkan ini terlalu
  menghukum penonton yang baru masuk LIVE, alternatifnya (skor challenge
  netral = median peserta) harus diputuskan Sean, bukan diselundupkan.
  **Update 26 Des 2026 (TW-DEC-013):** simulasi 2000 match menunjukkan
  hukuman 0 membuat late joiner mustahil menang (win 0,0%, H2H 20,5% vs
  kembaran tepat waktu), jadi knob config `late_join_challenge_points=30`
  memberi komponen netral hanya untuk yang join sesudah fase CHALLENGE;
  yang hadir dan skor 0 tetap 0. Angka: `BALANCING-REPORT.md`.
- Bila challenge gagal dijalankan (error sistem, bukan pemain):
  komponen ini dinetralkan untuk semua peserta — semua mendapat nilai
  yang sama (usulan 50) — dan kejadian itu dicatat. Pemain tidak boleh
  dihukum karena kegagalan sistem (lihat dokumen 17).

### 5.3 Komponen Voting (30%)

- Setiap pemain terdaftar (termasuk yang antre/tidak tampil, §7) boleh
  memberi **1 vote per match** ke satu peserta arena.
- `score_voting = 100 * votes_received / votes_received_max_di_match_ini`,
  dengan `votes_received_max` adalah perolehan tertinggi di match itu.
  Bila tidak ada vote sama sekali, semua `score_voting = 0`.
- Normalisasi terhadap perolehan tertinggi (bukan terhadap jumlah
  pemilih) membuat komponen ini selalu memakai rentang penuh berapa pun
  penontonnya. **Asumsi A-15.3** beserta risikonya: di match sepi, 1 vote
  bisa berarti 100. Mitigasi yang diusulkan untuk diuji: penyebut minimum
  `max(votes_received_max, 3)`, sehingga 1 vote di match sepi bernilai
  33,3, bukan 100. Nilai minimum 3 adalah hipotesis awal.
- Vote tidak bisa dipindah sesudah diterima (§7.3).

### 5.4 Komponen Counter (25%)

Counter adalah keberhasilan membalas prank dalam **counter window 5
detik** (kanonis). Kontraknya:

- Sistem prank/counter melaporkan per pemain `counter_success` dan
  `counter_opportunities` (berapa kali pemain menjadi target prank yang
  bisa di-counter).
- `score_counter = 100 * counter_success / max(counter_opportunities, 1)`.
- Pemain yang tidak pernah menjadi target: `counter_opportunities = 0`
  menghasilkan `score_counter = 0` menurut formula di atas. **Asumsi
  A-15.4, perlu keputusan:** ini menghukum pemain yang diabaikan lawan.
  Alternatif netral (50 bila tidak ada kesempatan) lebih adil tetapi
  memberi poin gratis. Usulan dokumen ini: pakai nilai netral 50 untuk
  nol kesempatan, karena komponen ini mengukur *reaksi*, dan tidak ada
  reaksi yang bisa dinilai bila tidak ada serangan. Keputusan akhir
  sesudah playtest; yang tidak boleh adalah membiarkannya tidak
  terdefinisi.
- Counter yang gagal tidak mengurangi skor (tidak ada skor negatif di
  komponen mana pun). Kegagalan sudah cukup dihukum dengan efek prank
  yang menimpa pemain.

### 5.5 Komponen Activity (15%)

Activity mengukur kehadiran bermain yang sah, bukan volume chat:

- Peristiwa yang dihitung: perintah sah yang lolos cooldown (`TROLL`,
  `COUNTER` dicoba, `REVENGE` dipakai, `VOTE` diberikan), join tepat
  waktu. Chat biasa dan spam yang ditolak queue **tidak** dihitung.
- **Asumsi A-15.5:** tiap peristiwa sah bernilai 1 `activity_point`,
  dengan batas atas per fase agar satu fase tidak bisa difarming
  (usulan: maks 4 poin per fase dari `TROLL_BATTLE` 45 dtk, 3 dari
  `REVENGE` 30 dtk, 2 dari `FINAL_CHAOS` 15 dtk, 1 dari gabungan
  `CHALLENGE`+`JOIN`, 1 dari vote). Total maksimum teoritis
  `activity_points_max = 11`.
- `score_activity = 100 * min(activity_points, activity_points_max) /
  activity_points_max`.
- Cooldown yang sudah kanonis (prank 8 dtk per pengirim, revenge 1x per
  fase per pemain) secara alami membatasi laju poin; batas per fase di
  atas adalah pengaman kedua.

### 5.6 Contoh hitung lengkap

Match dengan 24 peserta. Tiga pemain contoh:

**Pemain A — kuat di challenge, populer, counter sedang, aktif:**

- Challenge: earned 8 dari max 10 → `score_challenge = 80`
- Voting: menerima 6 vote, tertinggi di match 8, penyebut
  `max(8, 3) = 8` → `score_voting = 75`
- Counter: 3 sukses dari 4 kesempatan → `score_counter = 75`
- Activity: 9 dari 11 → `score_activity = 81,8`
- Total: `0,30×80 + 0,30×75 + 0,25×75 + 0,15×81,8`
  = `24 + 22,5 + 18,75 + 12,27 = 77,52` → tampil **77,5**

**Pemain B — pengirim gift terbesar, bermain biasa saja:**

- Challenge 40, Voting menerima 2 vote → 25, Counter 1 dari 4 → 25,
  Activity 5 dari 11 → 45,5
- Total: `12 + 7,5 + 6,25 + 6,82 = 32,57` → tampil **32,6**
- Gift tier berapa pun yang ia kirim **tidak mengubah angka ini sama
  sekali**. Gift-nya memicu intervensi komedi di arena (§9), yang bisa
  saja membuat match lebih lucu dan — secara tidak langsung lewat
  permainan orang lain — memengaruhi vote penonton. Itu pengaruh sosial,
  bukan poin yang dibeli, dan perbedaan ini harus bisa dijelaskan host
  apa adanya.

**Pemain C — tidak pernah ditarget prank, tidak dapat vote:**

- Challenge 60, Voting 0, Counter nol kesempatan → netral 50
  (Asumsi A-15.4), Activity 11 dari 11 → 100
- Total: `18 + 0 + 12,5 + 15 = 45,5`
- C mengalahkan B tanpa satu pun gift dan tanpa vote, murni dari
  challenge dan keaktifan. Ini perilaku yang memang diinginkan desain.

### 5.7 Skor tim

- `team_score = rata-rata score_total peserta ACTIVE tim itu` pada akhir
  match. Rata-rata (bukan jumlah) agar tim yang kebetulan lebih sedikit
  peserta tidak otomatis kalah; batas 12 per tim membuat selisih jumlah
  biasanya kecil, tetapi match sepi bisa timpang.
- **Asumsi A-15.6:** peserta yang `DISCONNECTED` di akhir match tetap
  dihitung dengan skor terakhirnya; peserta yang `LEFT`/di-kick sebelum
  `FINAL_CHAOS` dikeluarkan dari rata-rata tim tetapi skor individunya
  tetap tercatat untuk statistik. Alasan: kick adalah keputusan operator
  yang tidak boleh menghukum tim, sedangkan disconnect adalah risiko
  bermain biasa.
- Tim tanpa peserta sama sekali: `team_score = 0`, dinyatakan kalah
  walkover; tidak ada pembagian dengan nol.

## 6. Batas, validasi, dan invariant

- Setiap komponen dibatasi `clamp(0, 100)` **sebelum** pembobotan, dan
  total dibatasi `clamp(0, 100)` sesudahnya. Input di luar rentang dari
  sistem lain (mis. `earned > max`) dipotong dan dicatat sebagai
  pelanggaran kontrak, bukan diteruskan ke layar.
- Tidak ada komponen negatif dan tidak ada pengurangan skor sebagai
  hukuman. Hukuman permainan berbentuk efek komedi dan kehilangan
  kesempatan, bukan angka minus — ini menjaga nada party game dan
  mencegah skor runtuh yang membuat pemain menyerah di tengah match.
- Skor hanya berubah karena peristiwa sah yang tercatat. Setiap perubahan
  skor menulis entri audit: `match_id`, `player_id`, komponen, delta,
  penyebab (`CHALLENGE_RESULT`, `VOTE_RECEIVED`, `COUNTER_SUCCESS`,
  `ACTIVITY_EVENT`), timestamp. Tanpa audit ini, sengketa "kenapa dia
  menang" tidak bisa dijawab.
- Skor dibekukan saat fase `RESULT` dimulai. Event yang tiba terlambat
  (queue TTL dan transisi fase, dokumen 16) tidak mengubah hasil yang
  sudah ditampilkan.

## 7. Aturan voting

### 7.1 Siapa boleh vote, untuk siapa

- Pemilih: pemain terdaftar mana pun di registry (dokumen 14), termasuk
  penonton yang antre atau tidak tampil di arena. Voting adalah cara
  penonton di luar 24 tetap menentukan hasil; membatasinya ke peserta
  arena membuang 30% bobot dari tangan komunitas.
- Target: peserta `ACTIVE` (atau `DISCONNECTED` yang slotnya ditahan) di
  match berjalan, diidentifikasi lewat `VOTE <username>` yang
  diresolusi ke `player_id` (dokumen 14 §10.1).
- **Anti self-vote:** target = pemilih ditolak `SELF_VOTE`. Tidak ada
  pengecualian, termasuk bila pemilih satu-satunya peserta.
- **1 vote per pemain per match:** vote kedua dari `player_id` yang sama
  di match yang sama ditolak `ALREADY_VOTED`, apa pun targetnya.
- Vote untuk bukan peserta ditolak `TARGET_NOT_PARTICIPANT`; username
  tidak ketemu ditolak `TARGET_NOT_FOUND`. Penolakan tidak menghabiskan
  jatah vote pemilih — ia boleh mencoba lagi dengan nama yang benar.

### 7.2 Jendela vote

- **Asumsi A-15.7:** jendela vote dibuka saat `TROLL_BATTLE` dimulai dan
  ditutup saat `FINAL_CHAOS` berakhir (sebelum `RESULT`). Vote di fase
  `CHALLENGE`/`JOIN` ditolak `WRONG_PHASE` karena peserta belum final;
  vote di `RESULT` ditolak karena skor sudah beku.
- Alasan jendela panjang: penonton yang masuk di tengah match tetap bisa
  ikut menentukan, dan kampanye vote ("vote aku!") menjadi bagian
  permainan selama `REVENGE` dan `FINAL_CHAOS`.

### 7.3 Vote tidak bisa diubah

Vote yang diterima bersifat final untuk match itu. Mengizinkan pindah
vote membuka manipulasi detik terakhir dan membuat skor sementara tidak
berarti. Penonton yang salah ketik nama dan tertolak tidak dirugikan
(§7.1); yang diterima dengan nama benar adalah keputusan.

### 7.4 Resolusi nama yang ambigu

Bila `VOTE <username>` cocok ke lebih dari satu peserta (username mirip,
atau nama lama sesudah perubahan username): vote ditolak
`TARGET_AMBIGUOUS` dan pemilih diminta menulis nama persis seperti di
layar. Sistem tidak menebak target vote. **Asumsi A-15.8:** pencocokan
persis `username_normalized` adalah satu-satunya pencocokan; tidak ada
fuzzy matching untuk vote, karena vote yang nyasar ke orang lain lebih
buruk daripada vote yang ditolak.

## 8. Tie breaker

Seri pada skor total akhir (selisih < 0,001, **Asumsi A-15.9** untuk
epsilon) dipecahkan berurutan, berhenti di langkah pertama yang
membedakan:

1. `score_challenge` lebih tinggi menang. (Kemampuan diuji pertama.)
2. Vote diterima lebih banyak menang. (Pilihan komunitas.)
3. `counter_success` lebih banyak menang. (Reaksi terbukti, memakai
   jumlah mentah, bukan rasio, agar yang lebih sering diserang dan
   bertahan dihargai.)
4. `activity_points` lebih banyak menang.
5. `joined_match_at` lebih awal menang. (Yang datang duluan.)
6. Bila masih seri persis — secara praktis mustahil kecuali data identik
   — urutan `player_id` leksikografis menentukan, semata agar hasil
   deterministik dan bisa direproduksi dari log. Langkah ini tidak
   ditampilkan ke penonton sebagai "alasan menang".

Tie breaker tim memakai urutan yang sama pada agregat tim: rata-rata
challenge tim, total vote tim, total counter sukses tim, total activity
tim, lalu tim yang rosternya lengkap lebih dulu. Gift tidak muncul di
tie breaker mana pun.

## 9. Apa yang gift pengaruhi — dan tidak pengaruhi

Agar janji "gift tidak membeli kemenangan" bisa diaudit, daftarnya
eksplisit.

**Gift memengaruhi:**

- Intervensi komedi di arena sesuai tier kanonis: tier 1 Small Prank,
  tier 2 Transformation, tier 3 Major Sabotage, tier 4 Ultimate Chaos.
- Efek visual/suara dan momen tontonan (siapa mengirim, siapa kena).
- Cooldown gift per tier (5/10/20/45 detik) dan prioritas queue
  `GIFT` di atas `PLAYER_COMMAND` (dokumen 16) — gift diproses lebih
  dulu sebagai *peristiwa tontonan*, bukan sebagai poin.
- Statistik pengakuan terpisah bila Sean menginginkannya (mis. "pengirim
  intervensi terbanyak" sebagai gelar hiburan). **Asumsi A-15.10:** gelar
  semacam ini, bila ada, tidak pernah dicampur ke leaderboard skor dan
  tidak disebut "pemenang".

**Gift tidak memengaruhi:**

- `score_total` dan keempat komponennya, langsung maupun sebagai
  pengali.
- Jatah vote, bobot vote, atau kemampuan vote untuk diri sendiri.
- Slot arena, posisi antrean, pilihan tim (dokumen 14).
- Cooldown pemain lain, counter window, atau kesempatan counter.
- Tie breaker, peringkat leaderboard, lifetime statistics kemenangan.

Satu-satunya pengaruh tidak langsung yang diakui jujur: prank dari gift
menciptakan kesempatan counter bagi targetnya (yang bisa menaikkan skor
counter target bila berhasil) dan menciptakan momen yang bisa mengubah
vote penonton. Keduanya adalah permainan, bukan pembelian poin — target
tetap harus berhasil counter sendiri, penonton tetap bebas memilih.
Desain prank harus menjaga agar kesempatan counter dari gift tidak bisa
difarming secara terkoordinasi (§10).

## 10. Anti-manipulasi

### 10.1 Yang bisa dan wajib ditolak sistem

| Manipulasi | Penolakan |
|---|---|
| Spam perintah untuk farming Activity | Cooldown per pemain (dokumen 16) + batas poin activity per fase (§5.5); peristiwa yang ditolak queue tidak dihitung |
| Vote berulang / ganti target | 1 vote per `player_id` per match (§7.1) |
| Self-vote | `SELF_VOTE` |
| Vote untuk bukan peserta / nama karangan | `TARGET_NOT_PARTICIPANT` / `TARGET_NOT_FOUND` |
| Duplicate event transport (vote terkirim dua kali) | Deduplikasi `event_id` di queue (dokumen 16) sebelum scoring |
| Farming counter lewat prank teman sendiri | Counter hanya dihitung dari prank lawan tim; prank dari tim sendiri tidak menciptakan kesempatan counter yang bernilai. **Asumsi A-15.11, direvisi TW-DEC-013:** intervensi gift tier 1/2 juga tidak membuka counter window (simulasi: gift counterable membuat pengirim dirugikan tidak langsung, H2H 41,8%; dimatikan via config `counterable_tier_1_2=false` menjadi ~52%, korban tetap dapat hak revenge). |
| Farming activity lewat perintah tanpa target sah | Peristiwa activity hanya dari perintah yang lolos validasi target dan fase |
| Mengubah skor sesudah `RESULT` | Skor beku (§6); event terlambat dibuang queue TTL |

### 10.2 Keterbatasan yang diakui jujur

- **Multi-akun tidak bisa dicegah secara andal.** Satu orang dengan lima
  akun TikTok terlihat sebagai lima penonton: lima vote, lima peluang
  slot. Sistem ini tidak punya sinyal terverifikasi untuk membedakannya,
  dan mengklaim sebaliknya adalah kebohongan. Mitigasi yang jujur:
  bobot voting dibatasi 30% sehingga multi-akun tidak menentukan segalanya;
  penyebut minimum voting (§5.3) meredam match sepi; host/operator bisa
  meng-kick peserta yang jelas-jelas bot. Deteksi perilaku (mis. akun
  yang hanya pernah vote untuk satu orang) adalah pekerjaan lanjutan
  yang butuh data nyata, bukan janji versi awal.
- **Koordinasi penonton** (komunitas sepakat vote satu orang) bukan
  manipulasi; itu voting bekerja sebagaimana mestinya.
- **Identitas berbasis username** pada mode cadangan (dokumen 14 §3.4)
  berarti perubahan username bisa mereset jatah vote seseorang di match
  yang sama. Ini kelemahan yang diketahui selama field identitas
  TikFinity berstatus `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`;
  ia dicatat, bukan ditambal tebakan.
- Scoring tidak bisa membedakan penonton asli dari penonton yang
  diarahkan host. Itu wilayah etika siaran, bukan kode.

## 11. Leaderboard dan lifetime statistics

### 11.1 Player leaderboard

Tiga cakupan, tidak dicampur:

1. **Match leaderboard:** peringkat 24 peserta match yang baru selesai,
   ditampilkan di fase `RESULT` 10 detik. Urutan: skor total, lalu tie
   breaker §8.
2. **Session leaderboard:** akumulasi selama satu LIVE. **Asumsi
   A-15.12:** peringkat sesi memakai jumlah `score_total` dari semua
   match yang diikuti, ditampilkan bersama jumlah match, agar penonton
   yang main 5 kali dan yang main 1 kali tidak dibandingkan secara
   menyesatkan. Alternatif rata-rata per match ditolak untuk tampilan
   utama karena menghargai penonton yang berhenti sesudah satu match
   bagus; keduanya boleh ditampilkan, yang utama adalah jumlah.
3. **Lifetime statistics:** per pemain, kumulatif: match dimainkan,
   kemenangan pemain (peringkat 1 match), kemenangan tim, total vote
   diterima, total counter sukses, skor tertinggi satu match, total
   activity. Secara default lifetime = **lifetime sesi**, karena
   penyimpanan lintas sesi belum diputuskan dan kunci identitas stabil
   berstatus `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`
   (dokumen 14 §11). Menyebut statistik sesi sebagai "lifetime" di layar
   tanpa kualifikasi dilarang; label layar harus jujur ("statistik LIVE
   ini") sampai penyimpanan lintas sesi benar-benar ada.

### 11.2 Team leaderboard

- Per match: `team_score` kedua tim dan pemenangnya (§5.7).
- Per sesi: jumlah kemenangan match `RED` vs `BLUE` selama LIVE.
  Karena komposisi tim berubah tiap match, ini statistik hiburan sesi,
  bukan peringkat pemain; ia tidak melekat ke pemain mana pun.

### 11.3 Reset

- Skor match (4 komponen, vote, counter, activity) direset penuh untuk
  setiap `match_id` baru. Tidak ada skor terbawa, tidak ada handicap.
- Session leaderboard dan lifetime sesi **tidak** direset antar-match;
  ia direset saat Session baru (aplikasi restart), sesuai dokumen 14.
- Reset manual oleh operator (mis. match dibatalkan karena gangguan)
  membuang skor match berjalan tanpa menyentuh statistik sesi, dan
  dicatat di log dengan alasan. Match yang dibatalkan tidak menghasilkan
  pemenang dan tidak menambah `matches_played`.

## 12. Internal state

```
ScoringState {
  match_id: string
  weights: { challenge: 0.30, voting: 0.30, counter: 0.25, activity: 0.15 }
  weights_version: string
  per_player: Map<player_id, PlayerScore>
  votes: Map<player_id, player_id>        // pemilih -> target, 1 per match
  frozen: boolean                          // true sejak RESULT
}

PlayerScore {
  player_id: string
  team_id: RED | BLUE
  challenge_earned: number
  challenge_max: number
  votes_received: int
  counter_success: int
  counter_opportunities: int
  activity_points: int
  activity_by_phase: Map<phase, int>
  // turunan, dihitung ulang tiap perubahan:
  score_challenge, score_voting, score_counter, score_activity, score_total
}
```

Komponen turunan tidak disimpan sebagai kebenaran terpisah; ia selalu
dihitung dari data mentah di atas agar audit dan penghitungan ulang
menghasilkan angka yang sama.

## 13. Flow satu match

1. `CHALLENGE` 15 dtk: challenge berjalan; hasil per pemain masuk sebagai
   `challenge_earned/max`. Pendaftaran peserta berjalan paralel
   (dokumen 14, Asumsi A-14.7).
2. `JOIN` 15 dtk: roster dilengkapi lalu dibekukan. Pemain yang join di
   sini mulai dengan `score_challenge = 0` (Asumsi A-15.2).
3. `TROLL_BATTLE` 45 dtk: jendela vote dibuka; prank/counter/activity
   terakumulasi; skor sementara tampil.
4. `REVENGE` 30 dtk: revenge 1x per fase per pemain; vote tetap terbuka.
5. `FINAL_CHAOS` 15 dtk: kesempatan terakhir counter/activity; vote
   ditutup di akhir fase ini.
6. `RESULT` 10 dtk: skor beku, tie breaker diterapkan, `MatchResult`
   ditampilkan, statistik sesi diperbarui, lalu state match dibuang
   untuk match berikutnya.

## 14. Failure modes (ringkas; matriks penuh dokumen 17)

| Kegagalan | Perilaku scoring |
|---|---|
| Challenge gagal sistem | Komponen dinetralkan sama untuk semua (§5.2), dicatat |
| Tidak ada vote sama sekali | Semua `score_voting = 0`; pemenang ditentukan komponen lain |
| Event skor tiba sesudah beku | Dibuang; hasil tampil tidak berubah |
| Data komponen di luar rentang | Di-clamp, pelanggaran kontrak dicatat |
| Match dibatalkan operator | Tidak ada pemenang; statistik sesi tidak disentuh (§11.3) |
| Godot crash di tengah match | Skor match hilang bersama Session; tidak dikarang ulang (dokumen 17) |

## 15. Edge cases

- **Satu peserta saja:** ia menang pemain secara default bila match
  dijalankan; voting untuk dirinya sendiri tetap dilarang, jadi
  `score_voting = 0` kecuali penonton luar vote untuknya.
- **Semua skor 0** (tidak ada challenge, vote, counter, activity):
  tie breaker berjalan sampai langkah 5/6 dan menghasilkan pemenang
  deterministik; layar `RESULT` tetap tampil, tidak error.
- **Vote untuk peserta yang kemudian di-kick:** vote tetap terhitung
  untuk skor individu target (vote diberikan saat ia peserta sah),
  tetapi target dikeluarkan dari rata-rata tim (Asumsi A-15.6).
  **Asumsi A-15.13.**
- **Pemilih vote lalu keluar dari LIVE:** vote tetap sah; keluar tidak
  menarik vote.
- **Peserta disconnect sepanjang match:** skornya membeku di nilai
  terakhir; ia tetap bisa menerima vote karena slotnya ditahan
  (dokumen 14 §9.4).

## 16. Acceptance criteria

Dengan event simulasi (bukan klaim pengujian LIVE):

1. Contoh hitung §5.6 direproduksi persis oleh implementasi, termasuk
   pembulatan tampilan dan penyebut minimum voting.
2. Tidak ada urutan event gift yang mengubah `score_total` siapa pun.
3. Vote kedua, self-vote, dan vote ke bukan peserta selalu ditolak
   dengan kode yang benar dan tidak menghabiskan jatah bila penolakan
   karena target tidak valid.
4. Spam perintah sah tercepat yang diizinkan cooldown tidak bisa
   melewati batas activity per fase.
5. Skor total tidak pernah keluar dari 0–100 untuk input apa pun,
   termasuk input komponen yang rusak.
6. Tie breaker menghasilkan pemenang yang sama dari data yang sama,
   setiap kali, termasuk kasus semua skor 0.
7. Reset match mengosongkan skor match dan mempertahankan statistik
   sesi; restart aplikasi mengosongkan keduanya.
8. Setiap perubahan skor punya entri audit yang cukup untuk menjelaskan
   hasil akhir ke penonton yang bertanya.

## 17. Pertanyaan terbuka untuk Sean

1. Bobot 30/30/25/15 dipertahankan sebagai hipotesis awal, atau ada
   komponen yang menurut Sean harus lebih dominan?
2. Pemain tanpa kesempatan counter: nilai netral 50 (Asumsi A-15.4) atau
   0?
3. Pemain join terlambat: `score_challenge = 0` (Asumsi A-15.2) atau
   nilai netral?
4. Gelar hiburan pengirim gift terbanyak (Asumsi A-15.10) diinginkan,
   atau gift tidak diberi pengakuan peringkat sama sekali?
5. Session leaderboard utama: jumlah skor (Asumsi A-15.12) atau rata-rata?
