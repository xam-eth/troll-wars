# 01 — GAME DESIGN DOCUMENT — TROLL WARS

> Nilai kanonis bersumber dari `CANONICAL-CONSTANTS.md`. Konflik berarti
> dokumen ini yang salah. Hal belum terverifikasi ditulis:
> `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

## 1. Premis

Di sebuah arena komedi absurd, avatar-avatar penonton TikTok LIVE saling
menjahili. Kamu masuk arena, mendapat lawan pribadi, lalu berusaha
membuat avatar lawanmu terlihat konyol — kepalanya membesar, tubuhnya
mengecil, ia memakai kostum badut, terpeleset di lantai licin, kehujanan
tomat — sementara lawanmu membalas dengan cara yang sama. Korban prank
tidak pasrah: ia punya jendela counterattack dan hak revenge. Penonton
yang tidak ikut bermain tetap berkuasa lewat voting, like meter, dan gift
yang memicu intervensi komedi. Setiap 130 detik satu ronde selesai,
pemenang diumumkan, dan rivalitas yang belum tuntas memanggil semua orang
kembali ke ronde berikutnya — dan ke LIVE berikutnya.

Satu kalimat jualan: **"Masuk arena, pilih lawanmu, jahili dia, dan jangan
sampai kamu yang jadi bahan tertawaan."**

### 1.1 Janji pengalaman

| Janji | Bukti di layar |
|---|---|
| "Saya benar-benar masuk game" | Avatar + username pemain muncul di arena dalam hitungan detik setelah `JOIN` |
| "Lawan saya jelas" | Rivalry Indicator menghubungkan dua avatar; nama lawan selalu terlihat |
| "Prank saya berdampak" | Efek visual/audio langsung pada avatar lawan + notifikasi menyebut pengirim dan target |
| "Saya bisa membalas" | Prompt `COUNTER` dan hak `REVENGE` muncul tepat saat pemain jadi korban |
| "Gift saya mengubah situasi" | Intervensi komedi besar terjadi dan diakui di layar, tanpa membeli kemenangan |
| "Saya bisa menang tanpa gift" | Skor dari Challenge/Voting/Counter/Activity; leaderboard tidak didominasi gifter secara otomatis |

### 1.2 Batas humor

Humor menyerang **kondisi avatar dan situasi**, bukan identitas pemain.

- Diizinkan: transformasi bentuk, kostum, fisika konyol, cuaca arena,
  gerakan konyol, wajah konyol.
- Dilarang: penghinaan identitas, ejekan atribut sensitif, doxxing,
  ancaman, perundungan tanpa batas, konten yang menargetkan kehidupan
  nyata pemain.
- Sistem menegakkan batas ini secara mekanis: prank hanya dapat memilih
  dari katalog 12 prank kanonis, durasi efek terbatas, anti target
  berulang membatasi penindasan satu pemain, dan korban selalu punya
  jalur counter/revenge. Tidak ada input teks bebas yang diteruskan
  menjadi efek terhadap pemain lain.

## 2. Target pemain dan penonton

### 2.1 Segmen utama

| Segmen | Perilaku | Yang mereka cari | Yang membuat mereka pergi |
|---|---|---|---|
| Pemain kasual | Join 1–3 ronde, perintah sederhana | Cepat masuk, cepat tertawa, tidak perlu belajar rumit | Menunggu lama, tidak tahu perintah apa, avatar tidak terlihat |
| Pemain rival | Kembali tiap ronde/LIVE, mengejar lawan yang sama | Balas dendam, reputasi, skor pribadi | Lawan hilang tanpa jejak, skor terasa tidak adil |
| Gifter | Mengirim gift untuk memicu momen | Pengakuan di layar, efek besar, mengubah situasi | Gift tidak terlihat dampaknya, atau terasa wajib untuk menang |
| Penonton pasif | Menonton, like, sesekali komentar/vote | Tontonan lucu yang mudah diikuti tanpa komitmen | Layar membingungkan, tidak tahu siapa melawan siapa |
| Host (Sean) | Menjalankan LIVE, mengomentari, memicu momen | Kontrol, keandalan, momen yang mudah dikomentari | Game macet, harus mengoperasikan manual terus-menerus |

### 2.2 Asumsi audiens

- **Asumsi:** mayoritas penonton menonton dari smartphone portrait;
  karena itu canvas 1080x1920 dan teks minimum terbaca di layar kecil
  (detail di `05_UI_UX_SPECIFICATION.md`).
- **Asumsi:** penonton baru masuk di tengah ronde secara terus-menerus;
  karena itu setiap fase harus dapat dipahami dalam ±5 detik dari UI saja
  (fase saat ini, timer, perintah yang berlaku, siapa melawan siapa).
- **Asumsi:** sebagian besar penonton tidak pernah membaca aturan;
  aturan harus diajarkan oleh prompt kontekstual, bukan teks panjang.

## 3. Genre dan platform

| Aspek | Keputusan |
|---|---|
| Genre | Social party / comedy / audience participation / asymmetric social rivalry |
| Platform penonton | TikTok LIVE (komentar, gift, like) |
| Platform host | PC menjalankan Godot 4.4 + Node.js 24 LTS bridge + TikFinity + OBS/TikTok LIVE Studio |
| Orientasi/resolusi | Portrait 9:16, 1080x1920, Godot stretch `canvas_items`, aspect `keep` |
| Input pemain | Perintah chat kanonis + gift + like; tidak ada aplikasi tambahan untuk penonton |
| Jumlah pemain aktif | Maksimum 24 (12 RED + 12 BLUE); registry/antrean tak terbatas |
| Durasi ronde | 130 detik baseline (15/15/45/30/15/10) |

Asimetri yang dimaksud: pemain, gifter, dan penonton pasif punya kuasa
berbeda. Pemain bertarung langsung, gifter mengubah situasi, penonton
pasif menentukan voting dan Community Chaos. Tidak ada peran yang
sepenuhnya tidak berdaya, dan tidak ada peran yang dapat membeli hasil.

## 4. Core experience

Core experience TROLL WARS adalah **rivalitas pribadi yang terlihat,
berbalas, dan belum selesai**.

Tiga emosi yang harus bergantian dirasakan pemain dalam satu ronde:

1. **Berkuasa** — "prank saya kena, lawan saya jadi badut."
2. **Terancam/tertawakan** — "kepala saya membesar, semua melihat."
3. **Bertekad membalas** — "tunggu, giliran saya counter/revenge."

Jika salah satu emosi hilang, desain gagal: tanpa rasa berkuasa pemain
bosan; tanpa rasa tertawakan tidak ada taruhan sosial; tanpa jalur balas
pemain merasa ditindas dan keluar.

## 5. Unique selling points (USP)

1. **Personal Rivalry sebagai inti**, bukan sekadar tim vs tim. Setiap
   pemain punya lawan bernama, riwayat, dan utang balas dendam.
2. **Gift membeli kekacauan, bukan kemenangan.** Gifter mendapat momen
   dan pengakuan; hasil tetap ditentukan permainan dan penonton.
3. **Korban selalu punya jawaban.** Counterattack window 5 detik dan
   revenge 1x per fase membuat prank membuka interaksi, bukan
   mengakhirinya.
4. **Ronde 130 detik.** Siklus lengkap (tantang → join → bertarung →
   balas → chaos → hasil) cukup pendek untuk penonton yang baru masuk.
5. **Join gratis, satu kata.** `JOIN` adalah seluruh tutorial masuk.
6. **Humor aman secara mekanis.** Katalog prank tertutup; tidak ada teks
   bebas yang menjadi senjata terhadap pemain lain.

## 6. Alasan menonton, berpartisipasi, gift, dan revenge

### 6.1 Alasan menonton

- Momen visual konyol terjadi terus-menerus (prank, transformasi, chaos).
- Rivalitas yang mudah diikuti: dua nama, dua avatar, skor yang bergerak.
- Ketidakpastian hasil sampai FINAL_CHAOS dan RESULT.
- Penonton pasif tetap berpengaruh lewat `VOTE <username>` dan like.

### 6.2 Alasan berpartisipasi

- Join gratis dan instan; avatar sendiri tampil di siaran.
- Lawan pribadi memberi tujuan yang jelas sejak detik pertama.
- Skor dan reputasi memberi progres yang terlihat antar-ronde.
- Counter dan revenge memberi agensi saat jadi korban.

### 6.3 Alasan mengirim gift

- Memicu intervensi komedi yang lebih besar dari prank chat biasa
  (tier 1 Small Prank → tier 4 Ultimate Chaos).
- Pengakuan publik: notifikasi gift menyebut pengirim dan dampaknya.
- Mengubah situasi untuk membantu diri/tim/lawan favorit secara dramatis,
  tanpa jaminan menang — ketegangan tetap hidup sesudah gift.
- Gift berulang dibalas variasi efek dan eskalasi, bukan pengulangan
  identik (lihat stacking/queue di `04`).

### 6.4 Alasan revenge

- Prank yang diterima terasa personal karena pengirimnya bernama.
- Hak revenge terbatas (1x per fase per pemain) sehingga terasa berharga.
- Revenge yang berhasil memberi skor Counter dan memulihkan reputasi.
- Rivalitas yang belum dibalas adalah alasan kembali ke ronde/LIVE berikut.

## 7. Core loop

```mermaid
flowchart LR
    A[CHALLENGE<br/>15 dtk] --> B[JOIN<br/>15 dtk]
    B --> C[TROLL_BATTLE<br/>45 dtk<br/>state MATCH]
    C --> D[REVENGE<br/>30 dtk]
    D --> E[FINAL_CHAOS<br/>15 dtk]
    E --> F[RESULT<br/>10 dtk]
    F --> A
    C -. prank / counter .-> C
    D -. revenge / counter .-> D
    E -. global prank / ultimate .-> E
```

Loop mikro di dalam TROLL_BATTLE dan REVENGE:

```text
Pilih/lihat lawan → kirim TROLL atau gift → prank mengenai target
→ target mendapat window COUNTER 5 detik → counter berhasil/gagal
→ skor & reputasi berubah → pihak yang kalah mendapat alasan revenge
→ ulangi sampai fase berakhir
```

### 7.1 Tabel fase lengkap

Durasi adalah baseline uji, bukan nilai optimal terbukti. Timer fase
dikelola satu timer tunggal (lihat `03_GAME_FLOW_AND_STATE_MACHINE.md`);
tidak ada timer per script yang berjalan sendiri-sendiri.

| Aspek | CHALLENGE (15 dtk) | JOIN (15 dtk) | TROLL_BATTLE (45 dtk) | REVENGE (30 dtk) | FINAL_CHAOS (15 dtk) | RESULT (10 dtk) |
|---|---|---|---|---|---|---|
| Tujuan fase | Mengumumkan tantangan/tema dan memanggil rival lama | Mengisi arena sampai 24 pemain | Pertarungan prank utama | Korban membalas secara terarah | Kekacauan penutup dan penentuan dramatis | Mengumumkan pemenang dan memancing ronde berikutnya |
| Kondisi masuk | Ronde sebelumnya RESULT selesai, atau host memulai dari IDLE | Timer CHALLENGE habis | Timer JOIN habis dan ada ≥2 pemain aktif; jika <2, lihat aturan tanpa pemain (§8.12) | Timer TROLL_BATTLE habis | Timer REVENGE habis | Timer FINAL_CHAOS habis; skor dibekukan |
| Kondisi keluar | Timer habis | Timer habis | Timer habis | Timer habis | Timer habis | Timer habis → CHALLENGE ronde berikut atau IDLE bila host berhenti |
| Event diterima | `JOIN` dini (antre), `RED`, `BLUE`, like, gift kosmetik/antre sesuai config | `JOIN`, `RED`, `BLUE`, like; gift dicatat/antre, prank belum dieksekusi | `TROLL`, `COUNTER`, `VOTE <username>`, gift tier 1–4, like | `REVENGE`, `COUNTER`, `TROLL` terbatas, `VOTE`, gift, like | Gift semua tier (prioritas chaos), `TROLL`, `VOTE`, like; Community Chaos | Like, komentar bebas; perintah game untuk ronde berikut diantrekan |
| Event ditolak/diabaikan | `TROLL`, `COUNTER`, `REVENGE` (belum ada target sah) | `TROLL`, `COUNTER`, `REVENGE` | `JOIN` baru masuk antrean ronde berikut (tidak menyela arena penuh); `REVENGE` ditolak (belum fasenya) | `JOIN` baru antre; revenge kedua dalam fase yang sama ditolak | `JOIN` baru antre; `REVENGE` baru ditolak bila hak fase sudah habis | Semua perintah pertarungan; skor tidak dapat berubah |
| UI dominan | Kartu tantangan besar, hitung mundur, prompt `JOIN` | Grid avatar terisi, penghitung pemain RED/BLUE, prompt `JOIN`/`RED`/`BLUE` | Arena penuh, Rivalry Indicator, timer, skor tim, prompt `TROLL`/`COUNTER` kontekstual | Sorotan korban yang berhak revenge, Revenge Countdown, prompt `REVENGE` | Efek global, meter chaos, timer merah berkedip terkendali | Podium/leaderboard, pemenang pribadi & tim, prompt ronde berikutnya |
| Status pemain | Pemain lama: `CHALLENGED`; penonton: `SPECTATOR` | `JOINING` → `ACTIVE` atau `QUEUED` bila arena penuh | `ACTIVE`, dapat berstatus efek prank (`AFFECTED`) dan `COUNTER_WINDOW` | `ACTIVE`; korban berhak: `REVENGE_READY` | `ACTIVE`; efek global dapat mengenai banyak pemain | `FINISHED`; skor final terkunci |
| Skor | Belum berubah | Belum berubah | Challenge, Counter, Activity, Voting berjalan | Counter dan Voting berbobot momen; Activity berjalan | Voting akhir dan Activity; gift tetap tidak menambah skor | Skor final dihitung 30/30/25/15 dan ditampilkan |
| Timeout | Otomatis ke JOIN | Otomatis ke TROLL_BATTLE atau jalur tanpa pemain | Otomatis ke REVENGE; efek aktif diselesaikan/dibersihkan sesuai aturan prank | Otomatis ke FINAL_CHAOS; hak revenge tak terpakai hangus | Otomatis ke RESULT; semua efek dibersihkan | Otomatis ke CHALLENGE/IDLE |
| Pemain keluar di tengah fase | Dihapus dari daftar tertantang | Slot dibebaskan untuk antrean | Avatar ditandai keluar; lawan mendapat lawan baru atau status tanpa lawan; skor yang sudah diperoleh tetap tercatat | Hak revenge pemain keluar hangus; target revenge yang keluar diganti aturan §8.7 | Sama seperti TROLL_BATTLE; tidak ada pemain pengganti masuk | Tidak memengaruhi hasil yang sudah dibekukan |
| Tanpa pemain | Tetap berjalan sebagai layar pemanggil | Arena kosong → jalur tanpa pemain §8.12 | Tidak dimasuki bila <2 pemain | Dilewati bila tidak ada korban berhak dan <2 pemain | Dapat berjalan sebagai demo chaos host bila ≥1 pemain; selain itu dilewati | Menampilkan ajakan join, bukan pemenang palsu |
| Transisi keluar | → JOIN | → TROLL_BATTLE (state MATCH) | → REVENGE | → FINAL_CHAOS | → RESULT | → CHALLENGE atau IDLE |

Catatan state: nama fase gameplay adalah TROLL_BATTLE; nama state mesin
adalah `MATCH`. Keduanya merujuk hal yang sama (lihat `03`).

### 7.2 Prinsip transisi fase

1. Transisi hanya dipicu timer tunggal atau perintah host yang sah.
2. Event yang tiba saat transisi tidak hilang diam-diam: event divalidasi
   terhadap fase tujuan bila timestamp-nya sesudah transisi, atau
   diantrekan/ditolak dengan alasan tercatat bila fasenya sudah lewat.
   Gift tidak pernah dieksekusi dua kali karena transisi.
3. Efek prank yang masih aktif saat fase berganti mengikuti aturan
   expiration prank tersebut (`02`); efek tidak boleh bocor ke RESULT
   kecuali animasi perayaan pemenang.
4. Skor dibekukan tepat saat masuk RESULT. Event sesudah itu tidak
   mengubah hasil ronde tersebut.

## 8. Aturan lengkap

Setiap aturan disertai contoh konkret. Contoh memakai username fiktif.

### 8.1 Kapasitas dan tim

- Maksimum 24 pemain aktif, 12 RED dan 12 BLUE.
- Registry penonton/antrean tidak terbatas; hanya 24 yang tampil di arena.
- Pemain yang memilih `RED`/`BLUE` masuk tim itu bila slot tersedia;
  `JOIN` tanpa pilihan tim diisi ke tim dengan pemain lebih sedikit
  (seri → tim yang lebih dulu kekurangan / aturan deterministik di `02`).
- Contoh: arena berisi 12 RED dan 11 BLUE. `@sari` mengetik `RED` →
  ditolak masuk RED karena penuh, ditawari BLUE lewat prompt; `@sari`
  mengetik `JOIN` → masuk BLUE sebagai pemain ke-24. Pemain ke-25
  `@bimo` mengetik `JOIN` → masuk antrean, avatar belum tampil, prompt
  menunjukkan posisi antrean.

### 8.2 Memilih lawan (rival)

- Setiap pemain aktif dipasangkan dengan satu lawan pribadi dari tim
  lawan bila tersedia (detail algoritma di `02` Rival Matching).
- Pemain dapat menantang nama tertentu lewat mekanisme tantangan yang
  disediakan UI/host bila tersedia; bila tidak, sistem memasangkan.
  **Asumsi:** tantangan bernama adalah fitur lanjutan; baseline adalah
  pemasangan sistem yang adil dan terlihat.
- Contoh: `@sari` (RED) dan `@bimo` (BLUE) dipasangkan. Rivalry Indicator
  menampilkan "@sari ⚔ @bimo". Prank `TROLL` dari `@sari` secara default
  menarget `@bimo`.

### 8.3 Anti target berulang

- Pemain yang sama tidak boleh menjadi target prank beruntun tanpa jeda
  perlindungan; sistem membatasi frekuensi target yang sama dan memberi
  prioritas target lain atau menolak dengan cooldown target.
- Tujuannya mencegah penindasan satu pemain oleh banyak pengirim.
- Contoh: `@bimo` baru saja kena `TOMATO_RAIN` dan `GIANT_HEAD` dalam
  jendela singkat. `TROLL` berikutnya dari pemain lain yang akan mengenai
  `@bimo` dialihkan ke target sah lain atau ditahan sampai perlindungan
  berakhir; UI menunjukkan perisai singkat pada `@bimo`, bukan diam-diam
  mengabaikan perintah pengirim.

Parameter numerik perlindungan target adalah nilai tuning config;
**Asumsi** awal dicatat di `02` dan wajib diuji di LIVE nyata, bukan
dianggap kanonis.

### 8.4 Prank lewat chat

- Perintah `TROLL` memicu prank dasar terhadap lawan pribadi pengirim,
  dengan cooldown prank 8 detik per pengirim.
- Prank chat adalah prank kecil/standar dari katalog; prank besar dan
  transformasi khusus terutama datang dari gift tier (lihat `04`).
- Contoh: `@sari` mengetik `TROLL` → lawan `@bimo` kena `FUNNY_FACE`
  beberapa detik, notifikasi "@sari menjahili @bimo!", `@bimo` mendapat
  window `COUNTER` 5 detik. `@sari` mengetik `TROLL` lagi 3 detik
  kemudian → ditolak cooldown, prompt menunjukkan sisa cooldown.

### 8.5 Counterattack

- Korban prank yang sah mendapat window counter 5 detik untuk mengetik
  `COUNTER`.
- Counter berhasil membalikkan/menetralkan efek dan memberi skor Counter
  (bobot total komponen Counter 25%).
- Contoh: `@bimo` kena `STICKY_NET`, prompt "COUNTER sekarang!" muncul.
  `@bimo` mengetik `COUNTER` dalam 5 detik → jaring mental balik ke
  pengirim atau terlepas dengan animasi konyol, `@bimo` dapat poin
  Counter. Jika `@bimo` terlambat, efek berjalan penuh dan hak counter
  untuk prank itu hangus; ia tetap dapat revenge di fase REVENGE.

### 8.6 Gift sebagai intervensi

- Gift tier 1 Small Prank, 2 Transformation, 3 Major Sabotage,
  4 Ultimate Chaos; cooldown tier 5/10/20/45 detik.
- Gift memicu efek komedi dan pengakuan publik; gift tidak menambah skor
  kemenangan dan tidak menjamin target kalah.
- Contoh: penonton `@rina` mengirim gift yang terpetakan tier 2 →
  avatar target berubah `CLOWN_TRANSFORM`, notifikasi menyebut `@rina`.
  Target tetap dapat counter/revenge dan tetap dapat menang ronde.

Gift ID dan harga: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
Dokumentasi tidak mengarang pemetaan gift aktual.

### 8.7 Revenge

- Korban prank berhak revenge pada fase REVENGE, maksimum 1x per fase
  per pemain, dengan perintah `REVENGE`.
- Target revenge adalah penyerang terakhir/utama yang tercatat; bila
  penyerang sudah keluar, target diganti lawan pribadi saat ini; bila
  tidak ada target sah, revenge berubah menjadi prank global kecil atau
  hak dikonversi poin Activity kecil sesuai config — tidak hangus diam-diam
  tanpa penjelasan UI. Pilihan konversi adalah **Asumsi** tuning.
- Contoh: `@bimo` tiga kali dijahili `@sari` di TROLL_BATTLE. Di fase
  REVENGE, `@bimo` mengetik `REVENGE` → prank revenge mengenai `@sari`,
  UI menampilkan "BALAS DENDAM @bimo → @sari!". `@bimo` mengetik
  `REVENGE` kedua kali di fase yang sama → ditolak, hak sudah terpakai.

### 8.8 Voting

- Penonton memilih pemain favorit/jagoan dengan `VOTE <username>`.
- Voting berbobot 30% skor; satu penonton satu suara aktif per ronde
  (suara baru menggantikan suara lama) untuk mencegah spam vote.
  **Asumsi** anti-spam ini dicatat sebagai aturan desain baseline.
- Contoh: `@dina` mengetik `VOTE sari`, lalu `VOTE bimo`. Suara aktif
  `@dina` adalah untuk `@bimo`; total suara `@sari` berkurang satu.

### 8.9 Skor dan pemenang

Komposisi skor final per pemain:

```text
Skor = 30% Challenge + 30% Voting + 25% Counter + 15% Activity
```

- Challenge: keberhasilan pada tantangan ronde (mis. bertahan/menyelesaikan
  objektif tantangan yang diumumkan di CHALLENGE).
- Voting: dukungan penonton lewat `VOTE <username>`.
- Counter: counterattack dan revenge yang berhasil.
- Activity: partisipasi sah (join, perintah valid, kehadiran aktif),
  dibatasi anti-spam agar spam tidak menjadi strategi.
- Gift: 0% skor kemenangan.

Pemenang pribadi adalah pemain aktif dengan skor final tertinggi.
Pemenang tim adalah tim dengan agregat skor anggota tertinggi sesuai
aturan agregasi di `02`/`15`. Keduanya diumumkan; pemenang pribadi adalah
sorotan utama karena Personal Rivalry adalah lapisan utama.

Contoh: `@sari` tanpa gift mendapat Challenge tinggi, voting terbanyak,
dua counter berhasil → menang atas `@bimo` yang menerima banyak gift
tetapi gagal counter dan kalah voting. Inilah bukti desain bahwa
non-gifter bisa menang.

### 8.10 Seri

- Seri skor pribadi dipecahkan berurutan: (1) Counter berhasil lebih
  banyak, (2) Voting lebih banyak, (3) Challenge lebih tinggi,
  (4) pemain yang mencapai skor akhir lebih dulu, (5) dinyatakan seri
  bersama dan keduanya tampil sebagai pemenang bersama.
- Contoh: `@sari` dan `@bimo` sama-sama 72,5. `@sari` punya 3 counter,
  `@bimo` 2 → `@sari` menang. Jika semua pemecah seri sama, RESULT
  menampilkan "SERI! Dua-duanya raja troll" — bukan pemenang acak diam-diam.

Urutan pemecah seri adalah keputusan desain dokumen ini; mengubahnya
memerlukan pembaruan dokumen skor terkait.

### 8.11 Disconnect dan pemain keluar

- Pemain yang berhenti berinteraksi tidak otomatis dianggap keluar
  seketika; status kehadiran mengikuti aturan sesi/reconnect di dokumen
  player/session. Avatar pemain yang terkonfirmasi keluar ditandai dan
  dikeluarkan dari pemasangan lawan.
- Lawan yang ditinggal mendapat lawan baru dari tim lawan bila tersedia;
  bila tidak, ia berstatus tanpa lawan dan prank-nya diarahkan ke target
  tim lawan yang sah atau ditahan dengan penjelasan.
- Contoh: `@bimo` keluar di tengah TROLL_BATTLE. `@sari` dipasangkan
  ulang dengan `@joko` (BLUE). Skor `@bimo` yang sudah diperoleh tetap
  tercatat untuk leaderboard ronde, tetapi ia tidak dapat menambah skor
  selama keluar; bila kembali dalam ronde yang sama sesuai aturan
  reconnect, ia melanjutkan identitas dan skornya.

### 8.12 Tanpa pemain / pemain terlalu sedikit

- 0 pemain saat JOIN berakhir: ronde tidak memalsukan pertandingan.
  Layar masuk mode pemanggil (IDLE/CHALLENGE ulang) dengan prompt `JOIN`
  besar dan demo visual arena. Host dapat memulai ulang siklus.
- 1 pemain: pemain ditampilkan sebagai "menunggu lawan", diberi sorotan
  dan tantangan solo kosmetik; fase pertarungan tidak menghasilkan
  pemenang atas lawan yang tidak ada. Siklus kembali ke JOIN/CHALLENGE
  untuk mencari lawan.
- Contoh: hanya `@sari` yang join. UI: "@sari sudah di arena! Siapa berani
  melawan? Ketik JOIN". Tidak ada RESULT pemenang palsu.

### 8.13 Spam

- Perintah berulang dibatasi cooldown per pengirim (join 5 detik, prank
  8 detik) dan queue prioritas maks 500 event TTL 30 detik.
- Spam `VOTE` tidak menumpuk suara (satu suara aktif per penonton).
- Spam komentar bukan perintah tidak memicu efek game.
- Contoh: `@spam` mengetik `TROLL` 20 kali dalam 5 detik. Satu prank sah
  dieksekusi, sisanya ditolak cooldown/dibuang queue; arena tidak
  dibanjiri 20 efek dan pemain lain tetap dapat bermain.

### 8.14 Gift bersamaan

- Gift yang tiba bersamaan masuk priority queue; urutan eksekusi
  mengikuti prioritas tier dan waktu tiba sesuai `04`.
- Maksimum 12 efek aktif bersamaan; kelebihan gift mengantre dalam batas
  TTL atau dikonversi menjadi pengakuan/notifikasi bila efek tidak lagi
  relevan — tidak dieksekusi menumpuk tanpa batas.
- Contoh: lima gift tier 4 tiba dalam 2 detik. Satu Ultimate Chaos
  dieksekusi, berikutnya mengantre dengan cooldown tier 45 detik;
  pengirim tetap diakui di notifikasi antrean agar gift tidak terasa hilang.

### 8.15 Like dan Community Chaos

- Like meter: 500 like memicu Community Chaos (nilai config), lalu meter
  reset dan cooldown 60 detik sebelum dapat terpicu lagi.
- Community Chaos adalah prank global/kejadian arena yang mengenai banyak
  pemain secara komedi dan adil, bukan hukuman untuk satu target.
- Contoh: meter mencapai 500 saat TROLL_BATTLE → `TOMATO_RAIN` global
  mengenai kedua tim, UI "COMMUNITY CHAOS!", meter kembali 0.

## 9. Pengalaman pemain langkah demi langkah

Empat belas langkah pengalaman pemain aktif, dari penonton menjadi
pemain yang kembali:

1. **Melihat LIVE.** Penonton masuk dan melihat arena portrait, avatar
   berlabel username, timer fase, dan prompt perintah yang sedang berlaku.
2. **Memahami dalam 5 detik.** UI menunjukkan fase (mis. JOIN), tim RED
   vs BLUE, dan perintah `JOIN` besar.
3. **Bergabung.** Penonton mengetik `JOIN` (atau `RED`/`BLUE`).
4. **Avatar muncul.** Avatar + username tampil di arena/tim; notifikasi
   menyambut pemain baru.
5. **Mendapat lawan.** Rivalry Indicator menampilkan lawan pribadi;
   pemain tahu siapa targetnya.
6. **Menyerang pertama.** Pemain mengetik `TROLL`; prank mengenai lawan.
7. **Melihat dampak.** Lawan berubah konyol; notifikasi menyebut nama
   pengirim dan target; skor/activity bergerak.
8. **Menjadi korban.** Lawan membalas; avatar pemain kena prank; prompt
   `COUNTER` muncul dengan hitung mundur 5 detik.
9. **Counter.** Pemain mengetik `COUNTER` tepat waktu; efek berbalik dan
   poin Counter diperoleh — atau terlambat dan efek berjalan penuh.
10. **Mengumpulkan dukungan.** Penonton lain `VOTE <username>`; pemain
    melihat dukungan naik dan terdorong tampil lebih aktif.
11. **Fase revenge.** Pemain yang jadi korban mengetik `REVENGE` dan
    membalas penyerangnya secara terarah.
12. **Final chaos.** Gift besar dan Community Chaos mengacaukan arena;
    hasil belum pasti sampai akhir.
13. **Result.** Pemenang pribadi dan tim diumumkan; leaderboard dan
    reputasi pemain diperbarui; pemain melihat posisinya.
14. **Kembali.** Prompt ronde berikutnya dan rivalitas yang belum selesai
    ("@bimo masih unggul 2–1 atas kamu") memanggil pemain join lagi dan
    kembali ke LIVE berikutnya.

### 9.1 Pengalaman penonton pasif

Penonton yang tidak join tetap mengalami loop tontonan yang utuh:

1. Masuk di fase apa pun dan segera tahu siapa melawan siapa dari
   Rivalry Indicator dan skor tim.
2. Tertawa melihat prank dan transformasi tanpa perlu memahami semua aturan.
3. Berpengaruh lewat like (mengejar 500 untuk Community Chaos) dan
   `VOTE <username>` untuk jagoan.
4. Dapat mengirim gift untuk memicu intervensi dan pengakuan publik.
5. Melihat RESULT yang jelas, lalu memutuskan join di ronde berikutnya
   karena pintu masuknya hanya satu kata: `JOIN`.

Penonton pasif tidak boleh merasa layar hanya masuk akal bagi pemain.
Setiap notifikasi penting menyebut pengirim, target, dan akibatnya dalam
satu kalimat pendek.

## 10. Peran host

Host adalah komentator dan pemicu momen, bukan operator yang harus
menekan tombol untuk setiap kejadian.

- Host memulai/menghentikan siklus ronde dan dapat menjeda ke IDLE.
- Host mengomentari rivalitas, menyebut nama pemain, dan memancing
  counter/revenge/gift secara verbal.
- Host memiliki kontrol darurat: hentikan ronde, bersihkan efek, keluarkan
  pemain bermasalah, dan matikan pemicu gift bila terjadi penyalahgunaan.
  Detail kontrol adalah spesifikasi teknis di dokumen arsitektur/Godot.
- **Asumsi:** tanpa campur tangan host, siklus 130 detik berjalan otomatis
  dari CHALLENGE sampai RESULT dan berulang.

## 11. Kegagalan pengalaman yang harus dicegah

| Kegagalan | Gejala | Pencegahan desain |
|---|---|---|
| Pemain tidak tahu harus apa | Komentar bertanya "gimana caranya?" | Prompt perintah kontekstual selalu tampil per fase |
| Avatar tidak terlihat | Pemain join tetapi tidak menemukan dirinya | Sorotan masuk, label username besar, penghitung tim |
| Prank tidak terasa | Pengirim tidak tahu prank-nya kena siapa | Notifikasi pengirim → target + efek visual jelas |
| Korban merasa ditindas | Satu pemain kena terus, lalu keluar | Anti target berulang, counter, revenge |
| Gift terasa hilang | Gifter tidak melihat dampak/pengakuan | Notifikasi antrean dan eksekusi gift |
| Gift terasa pay-to-win | Non-gifter berhenti join | Skor gift 0%, pemenang non-gifter ditampilkan |
| Hasil terasa acak | Pemenang tidak dapat dijelaskan | Rincian skor 30/30/25/15 di RESULT |
| Ronde macet | Timer berhenti, fase tidak berganti | Timer tunggal + state ERROR/RECONNECTING (`03`) |

## 12. Acceptance criteria

- [ ] Enam fase dan durasinya persis 15/15/45/30/15/10, total 130 detik,
      dilabeli baseline uji bukan optimal terbukti.
- [ ] Tabel fase §7.1 mencakup kondisi masuk/keluar, event diterima/
      ditolak, UI, status pemain, skor, timeout, pemain keluar, tanpa
      pemain, dan transisi untuk setiap fase.
- [ ] Aturan kapasitas 24/12, lawan, anti target berulang, prank, counter,
      revenge, pemenang, seri, disconnect, spam, dan gift bersamaan
      masing-masing punya contoh konkret.
- [ ] Skor 30/30/25/15 dan gift 0% skor kemenangan dinyatakan eksplisit.
- [ ] Pengalaman pemain 14 langkah dan penonton pasif terdokumentasi.
- [ ] Diagram Mermaid core loop sesuai urutan fase kanonis.
- [ ] Tidak ada gift ID/harga yang dikarang; yang belum terverifikasi
      dilabeli `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
