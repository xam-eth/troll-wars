# PLAN BATTLE + RIG — TROLL WARS (perencanaan ulang, 27 Des 2026)

Dokumen ini perencanaan saja. Belum ada game baru yang dibangun dari
dokumen ini. Sean memilih konsepnya dulu, baru kita bangun bertahap.

Pemicu: screenshot HP Sean 27 Des 2026 08:02 WITA. Kata Sean:

> "buat planing game nya karn tidak jelas, harus nya sizenya kecil ini
> cuma 8 udha full dan itu tidak jelas main apa, coba yg benar benar
> battle, dengan rig godot yg benar bukan goyang goyang yg tidak jelas"

Rig artinya rangka tulang di dalam karakter. Dengan rangka itu tangan,
kaki, dan kepala bisa bergerak sendiri-sendiri: memukul, berlari,
terpental kena hit. Tanpa rangka, karakter cuma gambar utuh yang
digoyang-goyangkan, dan itu yang Sean tolak.

---

## 1. Diagnosis jujur: kenapa screenshot itu gagal

Ini cacat kita, bukan Sean yang kurang paham. Di screenshot itu:

1. **Karakter terlalu besar.** Kanvas prototype 540x960, tinggi karakter
   138–166 px, artinya 14–17% tinggi layar per karakter. Baru 8
   karakter, arena sudah penuh, baris belakang tertutup baris depan,
   label nama bertumpuk. Di kanvas siaran 1080x1920 itu setara karakter
   setinggi 276–332 px. Game battle penonton ramai butuh karakter jauh
   lebih kecil, lihat hitungan di bab 2.
2. **Judul tertimpa panel.** "PERANG PRANK AVENGERS" tertutup panel
   RED TEAM / BLUE TEAM. Judul dan skor berebut tempat yang sama karena
   tidak ada zona layar yang dikunci angkanya.
3. **Panel simulasi tampil di layar penonton.** Tombol JOIN, TROLL,
   COUNTER, REVENGE, VOTE, JAWAB, LIKE x100, T1–T4, DEMO: ON menimpa
   arena dan menimpa CTA merah "KOMEN COUNTER CEPAT!". Itu panel host
   untuk mencoba-coba, bukan bagian game. Penonton tidak boleh melihatnya.
4. **Sprite rusak di versi deploy.** Sprite diperkecil ke tinggi 140 px
   dan dikuantisasi demi batas ukuran deploy. Hasilnya di HP Sean:
   gambar pecah, dan beberapa karakter punya kotak hitam di belakangnya
   karena transparansi PNG rusak saat pengecilan. Karakter yang
   transparansinya rusak terlihat seperti stiker murahan.
5. **Tidak ada battle yang terbaca.** Karakter berdiri di formasi dan
   bergoyang di tempat. Tidak ada yang berlari menyerang, tidak ada
   pukulan yang mendarat, tidak ada HP (darah) yang berkurang, tidak
   ada yang KO. Prank cuma tempelan efek di atas gambar diam. Penonton
   baru tidak bisa menjawab tiga pertanyaan dasar dalam 2 detik: siapa
   menyerang siapa, siapa yang sedang menang, saya harus komen apa.
6. **Terlalu banyak perintah.** JOIN, TROLL, COUNTER, REVENGE, VOTE,
   JAWAB, LIKE, gift T1–T4. Sembilan hal sekaligus. Penonton baru
   menyerah sebelum mulai.
7. **Skor desimal tidak berarti.** "dewi · 43.9", "RED TEAM 21.9".
   Angka 43.9 itu apa, penonton tidak tahu dan tidak peduli. Yang
   penonton peduli: darah siapa yang hampir habis dan kristal siapa
   yang hampir hancur.

Kesimpulan diagnosis: masalahnya bukan kurang teks penjelasan.
Masalahnya game-nya belum berbentuk battle. Perbaikannya bukan
menambah label, tapi mengganti penyajian jadi pertarungan sungguhan
dengan karakter kecil berangka tulang.

---

## 2. Konsep battle baru

### 2.1 Rekomendasi utama: DUEL 5 JALUR, HANCURKAN KRISTAL LAWAN

Satu kalimat cara main, terbaca dari screenshot tanpa teks:

**Karaktermu berduel lawan satu musuh personal di jalurnya. KO-kan
dia, lalu hancurkan kristal di markasnya. Tim yang kristalnya hancur
duluan kalah.**

Kenapa bentuk ini:

- **Personal rivalry Sean tetap sistem utama.** Setiap pemain punya
  satu lawan personal di jalur yang sama, berhadapan langsung. Itu
  musuh yang dia serang, yang menyerang dia, yang dia balas. Tim
  merah/biru tetap pendukung: kristal tim adalah tujuan akhir bersama.
- **Battle terbaca 2 detik.** Karakter berlari mendekat, memukul,
  musuh terpental, angka damage melompat, bar HP di atas kepala
  berkurang. Tidak perlu teks untuk paham siapa menyerang siapa.
- **Objective jelas.** Kristal besar di kiri (merah) dan kanan (biru)
  dengan bar HP raksasa di HUD atas. Siapa menang terlihat dari dua
  bar itu saja.
- **Prank tetap hidup, tapi jadi serangan.** Kepala raksasa, hujan
  tomat, lantai licin, dan kawan-kawannya bukan lagi tempelan: itu
  efek serangan spesial dan gift. Lucunya tetap, tapi sekarang ada
  akibatnya: damage dan knockback (terpental).

Alur satu ronde, total sekitar 2 menit:

| Fase | Durasi | Yang terjadi di layar | Komen penonton |
|---|---|---|---|
| MASUK | 15 dtk | Karakter penonton muncul di markasnya, jalan ke jalur duelnya | `JOIN` |
| DUEL | 60 dtk | 5 duel berjalan bersamaan, saling serang dan tahan | `SERANG` / `TAHAN` |
| BALAS DENDAM | 30 dtk | Yang tadi KO bangkit dengan damage naik, announcer menyebut namanya | `SERANG` / `TAHAN` |
| FINAL CHAOS | 20 dtk | BOSS DOOM turun di tengah, menyerang dua tim; tim yang meng-KO boss dapat serangan kristal gratis | `SERANG` |
| HASIL | 10 dtk | Kristal yang hancur meledak / pemenang diumumkan, leaderboard personal | — |

Menang ronde: kristal lawan hancur, atau HP kristal lawan lebih
rendah saat waktu habis. Skor personal tetap dihitung untuk
leaderboard (damage, KO, counter, aktivitas), tapi pemenang ronde
ditentukan kristal, bukan rumus desimal yang tidak terbaca. Bobot
30/30/25/15 lama dinilai ulang di tahap balancing, bukan dibuang
diam-diam.

Perintah penonton dikurangi jadi tiga:

- `JOIN` — masuk main, dapat karakter dan lawan personal. Gratis.
- `SERANG` — karaktermu dash (meluncur cepat) ke lawan personal dan
  memukul / menembak sesuai karakternya. Cooldown 4 detik.
- `TAHAN` — pasang perisai 2 detik. Kalau serangan lawan kena perisai,
  lawan terpental dan kamu dapat serangan balik gratis. Ini pengganti
  COUNTER yang lebih gampang dipahami: tahan dulu, balas kemudian.

`RED` / `BLUE` tetap diterima untuk pilih tim saat JOIN. `TROLL`
diterima sebagai alias `SERANG` supaya penonton lama tidak bingung.
VOTE dan JAWAB dikeluarkan dari battle; TEBAK KATA KILAT boleh hidup
sebagai selingan antar-ronde bila Sean mau, bukan di tengah duel.

Gift tetap intervensi, bukan kemenangan, sesuai prinsip Sean:

- Gift kecil: prank visual ke lawan personal pengirim (tomat, busa,
  kepala raksasa) + damage kecil tetap, ada cap per ronde.
- Gift sedang: transformasi lucu + serangan area ke satu jalur.
- Gift besar: ultimate satu jalur, efek paling heboh, damage tetap
  dibatasi cap yang sama untuk semua.
- Gift terbesar: panggil BOSS mini / hujan chaos ke dua tim.
- Gift tidak menambah HP kristal, tidak menghidupkan yang KO, tidak
  membeli KO. Balancing dibuktikan ulang dengan simulasi seperti
  sebelumnya (gift vs menang harus tetap mendekati 50:50 setara skill).

Like tetap jadi meter komunitas: 500 like = hujan prank ke tim yang
sedang unggul, biar yang unggul tidak lari terlalu jauh.

### 2.2 Hitungan ukuran nyata di kanvas 1080x1920

Ini angka yang dikunci, bukan kira-kira:

- **Tinggi karakter petarung utama: 150 px** di kanvas 1080x1920
  (7,8% tinggi layar). Di HP penonton selebar ±390 titik, itu tampil
  ±54 titik, sekitar 1,9 cm: wajah dan senjata masih dikenali, tapi
  10 karakter tidak memenuhi layar. Bandingkan sekarang 276–332 px.
- **Lebar karakter ±110 px**, jarak antar-jalur (pitch) 200 px.
- **5 jalur duel** bertumpuk vertikal: jalur di y = 560, 760, 960,
  1160, 1360 (titik kaki). Tiap jalur: 1 merah di kiri, 1 biru di
  kanan, berhadapan. Total petarung utama 10 (5 vs 5).
- **Pemain ke-6 sampai ke-10 per tim** jadi pendukung kecil setinggi
  **100 px** berdiri di belakang petarung utama jalurnya, menembak
  proyektil kecil saat komen SERANG. Jadi arena menampung **20
  karakter** (10 utama + 10 pendukung) tanpa tumpuk. Di atas itu
  antre ronde berikutnya, namanya tampil di daftar tunggu kecil.
- Nama + bar HP di atas kepala: tinggi total 44 px, font nama 30 px,
  bar HP 90x12 px. Cukup terbaca, tidak menutupi karakter jalur atas
  karena pitch jalur 200 px > 150 + 44 = 194 px. Pas, tidak tumpuk.
- Kristal markas: 180x260 px di tepi kiri dan kanan tengah arena,
  bar HP kristal di HUD atas selebar 440 px per tim.

Zona layar dikunci, tidak ada yang boleh menimpa zona lain:

| Zona | y (px) | Isi |
|---|---|---|
| HUD atas | 0–300 | Judul kecil, bar HP kristal merah vs biru, timer, nama fase |
| Banner kejadian | 300–400 | Satu baris: siapa memukul siapa, akibatnya apa |
| Arena battle | 400–1500 | 5 jalur duel + kristal kiri/kanan |
| CTA perintah | 1500–1680 | Satu perintah besar fase ini, mis. KOMEN "SERANG"! |
| Aman bawah | 1680–1920 | Kosong / dekorasi saja, ini wilayah UI TikTok (komen, tombol) |

Panel simulasi **tidak ada di layar siaran sama sekali**. Panel host
hidup di jendela terpisah di PC Sean (mode host), atau tombol keyboard
di Godot yang tidak ikut ter-capture OBS. Layar yang dilihat penonton
hanya arena + HUD + CTA.

### 2.3 Alternatif singkat untuk dipilih Sean

**Alternatif A — ARENA BEBAS 10 VS 10.** Tanpa jalur, semua karakter
kecil 130 px bergerak bebas di arena, menyerang lawan personalnya di
mana pun dia berada. Lebih ramai dan kacau lucu, tapi risiko tumpuk
dan sulit dibaca siapa lawan siapa jauh lebih besar. Butuh separation
(anti-tumpuk) yang sangat bagus.

**Alternatif B — BOSS RAID.** Semua penonton satu tim melawan BOSS
DOOM raksasa di tengah, gift dan SERANG menggerus HP boss, boss
membalas dengan serangan area. Paling gampang dipahami, tapi personal
rivalry Sean hilang, dan penonton tidak punya musuh manusia untuk
dibalas dendam. Ini menyalahi keputusan desain yang Sean kunci,
jadi hanya dicatat sebagai pembanding.

Rekomendasi Kit tetap Duel 5 Jalur: rivalry personal paling terbaca,
ukuran terkendali, objective kristal jelas.

---

## 3. Rig Godot yang benar

### 3.1 Tiga jalur yang dibandingkan, dari dokumentasi resmi Godot 4.4

**Jalur 1 — Cutout 2D: potongan tubuh + Skeleton2D/Bone2D +
AnimationPlayer.** Karakter dipotong jadi bagian-bagian gambar
(kepala, badan, lengan, kaki, senjata). Tiap potongan ditempel ke
tulang (Bone2D) dalam rangka Skeleton2D. Animasi dibuat dengan
memutar tulang di AnimationPlayer. Dokumentasi resmi Godot 4.4
menyebut Skeleton2D sebagai induk hierarki Bone2D untuk animasi
skeletal 2D, dan IK (inverse kinematics, tulang mengikuti target)
diatur lewat SkeletonModificationStack2D:
https://docs.godotengine.org/en/4.4/classes/class_skeleton2d.html

**Jalur 2 — AnimationPlayer tanpa tulang.** Potongan tubuh digerakkan
langsung sebagai node Sprite2D beranak (lengan anak dari badan, dan
seterusnya), dianimasikan propertinya. AnimationTree bisa dipakai di
atas AnimationPlayer untuk state machine dan blending; AnimationTree
tidak menyimpan animasi sendiri, dia memakai animasi dari
AnimationPlayer:
https://docs.godotengine.org/en/4.4/tutorials/animation/animation_tree.html
Jalur ini lebih sederhana, tapi tanpa tulang tidak ada IK dan
deformasi sendi lebih kaku.

**Jalur 3 — 3D GLB berangka + AnimationTree.** Model 3D format glTF
binary (.glb) diimpor Godot lengkap dengan skeleton dan animasi;
glTF 2.0 adalah format 3D yang direkomendasikan dokumentasi resmi:
https://docs.godotengine.org/en/4.4/tutorials/assets_pipeline/importing_3d_scenes/index.html
Masalahnya bukan Godot-nya, tapi asetnya: kita tidak punya pipeline
terbukti untuk membuat model 3D chibi Avengers berangka yang bagus.
Image-to-3D dari foto adalah UNVERIFIED — REQUIRES EXPERIMENTAL
VALIDATION, hasilnya sering rusak di wajah dan tangan, dan 20 model
3D beranimasi jauh lebih berat dari 20 karakter 2D. Jalur ini ditolak
untuk sekarang, boleh ditinjau lagi kalau ada bukti model bagus.

### 3.2 Rekomendasi: Jalur 1, cutout Skeleton2D, satu rig bersama

Alasan: aset yang bisa kita buat sendiri adalah gambar 2D dari foto
referensi, seperti sprite sekarang. Cutout mengubah gambar itu jadi
karakter yang benar-benar bergerak. Satu struktur tulang yang sama
dipakai semua karakter, jadi animasi lari/pukul/kena cukup dibuat
sekali lalu dipakai ulang; yang beda per karakter hanya gambar
potongannya dan serangan khasnya.

Potongan tubuh per karakter (11 potongan):

1. Kepala (termasuk helm/topeng/rambut)
2. Badan / torso
3. Lengan atas kiri, 4. Lengan bawah kiri + tangan
5. Lengan atas kanan, 6. Lengan bawah kanan + tangan
7. Paha kiri, 8. Betis kiri + sepatu
9. Paha kanan, 10. Betis kanan + sepatu
11. Senjata / aksesori khas (palu Thor, perisai Captain America,
   cakar Black Panther, lingkaran sihir Doctor Strange, dan
   seterusnya), ditempel ke tulang tangan

Tiap potongan digambar dengan tumpang tindih (overlap) di sendi,
supaya saat lengan menekuk tidak muncul lubang. Pivot (titik putar)
ditaruh tepat di sendi: bahu, siku, pinggul, lutut, leher.

Animasi wajib, dibuat sekali di rig bersama:

| Animasi | Isi | Durasi |
|---|---|---|
| idle | Napas naik-turun pelan, senjata siap, bukan goyang acak | loop 1,2 dtk |
| run | Lari mendekat/mundur, kaki dan lengan bergantian | loop 0,45 dtk |
| attack_melee | Ayunan senjata / pukulan, ada wind-up lalu hantaman | 0,5 dtk |
| attack_ranged | Tembak proyektil khas (repulsor, jaring, sihir) | 0,5 dtk |
| hit | Kepala/badan tersentak ke belakang, flash putih | 0,25 dtk |
| knockback | Terpental, badan miring, kaki lepas dari tanah | 0,4 dtk |
| ko | Jatuh, bintang berputar di atas kepala, lalu bangkit/respawn | 1,2 dtk |
| win | Pose menang khas, senjata diangkat | loop 1 dtk |
| shield | Perisai / posisi tahan | 0,3 dtk + tahan |

State machine animasi (AnimationTree di atas AnimationPlayer):
idle <-> run, idle/run -> attack -> idle, dari mana pun -> hit ->
idle, hit berat -> knockback -> ko -> idle (respawn), akhir ronde
-> win. Transisi attack dan hit tidak boleh terpotong animasi lain
kecuali KO, supaya pukulan terasa mendarat.

IK dipakai terbatas: hanya untuk lengan senjata saat attack_ranged
mengarah ke lawan, memakai SkeletonModificationStack2D sesuai
dokumentasi resmi di atas. Kalau IK terbukti ribet di uji 1 karakter,
dibuang dan diganti rotasi tulang biasa; battle tidak bergantung IK.

### 3.3 Pipeline produksi aset, langkah demi langkah

1. **Generate karakter utuh pose netral** dari foto referensi, seperti
   sekarang, tapi pose berdiri tegak lengan sedikit terbuka (pose
   siap potong), latar polos, satu karakter per gambar, resolusi
   tinggi. Risiko hak cipta Marvel tetap dicatat terbuka seperti
   sebelumnya: karakter mirip Avengers di game gift berisiko klaim;
   Sean sudah memutuskan lanjut dengan risiko itu, dan set karakter
   orisinal tetap disimpan sebagai fallback yang bisa diganti kapan
   pun tanpa mengubah rig.
2. **Potong jadi 11 bagian** dengan mask per bagian + overlap sendi.
   Bagian yang tertutup badan (mis. bahu di balik torso) dilengkapi
   dengan perpanjangan warna kostumnya. Langkah ini yang paling
   rawan terlihat jelek; karena itu diuji 1 karakter dulu.
3. **Susun di Godot**: Skeleton2D + Bone2D sesuai struktur bersama,
   potongan ditempel ke tulang, pivot di sendi, rest pose disimpan.
4. **Animasi bersama** dipasang, cek semua animasi wajib di karakter
   uji itu.
5. **Uji di ukuran asli**: karakter ditampilkan 150 px di kanvas
   1080x1920, screenshot ukuran HP, dinilai Sean. Di ukuran sekecil
   itu detail potongan yang kurang rapi jauh lebih termaafkan
   daripada di sprite raksasa sekarang.
6. Lolos gerbang Sean, baru 7 karakter lain diproduksi dengan
   pipeline yang sama. Estimasi usaha: karakter pertama paling lama
   (rig + animasi + potong, ±1 sesi kerja penuh), karakter berikutnya
   ±sepertiga itu karena rig dan animasi dipakai ulang, tinggal
   potong dan pasang gambar. Estimasi ini perkiraan, dibuktikan di
   karakter pertama.

**Gerbang wajib:** rig 1 karakter (usul: Iron Man, paling dikenali
dan senjatanya tembakan, gampang dinilai) ditunjukkan ke Sean dalam
video pendek / live: idle, lari, serang, kena, KO. Sean bilang
proper atau tidak. Tidak lanjut ke 8 karakter sebelum verdict itu.

---

## 4. Sistem battle

- **Movement:** karakter punya titik rumah di jalurnya. SERANG =
  dash ke jarak pukul lawan personal (melee) atau berhenti di jarak
  tembak (ranged), animasi attack, lalu kembali ke titik rumah
  sambil run. Gerakan selalu punya tujuan, tidak ada goyang di tempat.
- **Projectile:** serangan ranged meluncurkan proyektil khas karakter
  (bola repulsor, petir kecil, jaring, lingkaran sihir) dengan jejak
  cahaya. Kena = ledakan kecil + damage number.
- **Hit-stop:** saat pukulan mendarat, dua karakter membeku 60–90 ms.
  Ini trik game fighting supaya pukulan terasa berat, bukan lewat
  begitu saja.
- **Screen shake kecil:** hanya untuk KO, ultimate, dan kristal kena
  serangan besar. Guncangan ±6 px, 0,2 detik. Tidak untuk pukulan
  biasa, nanti penonton pusing.
- **Damage number:** angka melompat dari kepala korban, kuning untuk
  biasa, merah besar untuk kritikal/ultimate, hijau untuk heal bila
  ada. Angka bulat, tidak ada desimal.
- **HP bar:** di atas kepala tiap petarung utama, hijau -> kuning ->
  merah. Pendukung kecil tanpa bar HP sendiri (mereka tidak bisa KO,
  hanya membantu), supaya layar tidak penuh bar.
- **KO / respawn:** HP habis = KO, jatuh, bintang berputar, nama
  pemenang duel disebut announcer. Yang KO respawn di markas setelah
  5 detik dengan HP penuh, jalan kembali ke jalurnya. Selama dia
  belum kembali, pemenang duel bebas menyerang kristal: itu hadiah
  menang duel dan cara kristal berkurang.
- **Targeting:** selalu lawan personal satu jalur. Kalau lawan sedang
  KO/respawn, target otomatis kristal. Tidak ada memilih target
  manual, penonton cukup komen SERANG.
- **Anti-tumpuk (separation):** jalur mengunci posisi vertikal,
  titik rumah mengunci horizontal, pendukung berdiri di slot tetap
  belakang petarung utama. Tumpuk hampir mustahil secara struktur,
  bukan ditambal gaya tolak-menolak.
- **Performa:** 20 karakter cutout x 11 potongan = 220 sprite kecil,
  jauh di bawah batas Godot 2D. Target tetap 60 FPS di PC Sean,
  dibuktikan profiling di tahap 5v5, bukan diklaim dari sekarang.

Prank lama dipetakan jadi akibat battle, bukan dibuang: GIANT_HEAD =
serangan gift yang membuat kepala korban membesar + damage,
SLIPPERY_FLOOR = korban terpeleset dan SERANG berikutnya meleset,
STICKY_NET = korban tidak bisa dash 3 detik, TOMATO_RAIN / FOAM =
damage area satu jalur, CLOWN_TRANSFORM = transformasi lucu tanpa
damage besar, dan seterusnya. Detail pemetaan 12 prank ditulis saat
tahap battle 1v1, disetujui Sean sebelum dipasang semua.

---

## 5. HUD baru

Hierarki satu perintah: mata penonton diarahkan ke satu hal per momen.

```
+--------------------------------------------------+
| PERANG PRANK AVENGERS          DUEL  0:42        |  y 0-110
| [#### KRISTAL MERAH 820] [KRISTAL BIRU 640 ####] |  y 110-210
|        Hancurkan kristal lawan!                  |  y 210-300
+--------------------------------------------------+
|  raka (Iron Man) -> dimas (Captain): -35!        |  banner 300-400
+--------------------------------------------------+
| [K]  IronMan===>  <===Captain   [K]              |
|      nama+HP        nama+HP                      |  arena 400-1500
| [R]  Thor    vs    Spider-Man  [R]   5 jalur     |  karakter 150px
| [I]  Hulk    vs    Strange     [S]               |
| [S]  Widow   vs    Panther     [T]               |
| [T]  pendukung kecil 100px di belakang           |
| [A]                                              |
| [L]                                              |
+--------------------------------------------------+
|        KOMEN "SERANG" BUAT MUKUL LAWANMU!        |  CTA 1500-1680
|        atau "TAHAN" buat pasang perisai          |
+--------------------------------------------------+
|        (kosong: wilayah UI TikTok)               |  1680-1920
+--------------------------------------------------+
```

Aturan HUD: judul kecil di pojok, tidak berebut dengan skor. Yang
paling besar di HUD adalah bar kristal dan timer. CTA satu perintah
utama + satu alternatif kecil. Tidak ada panel tombol, tidak ada
skor desimal, tidak ada label yang menimpa karakter.

Suara dirancang dari awal seperti sebelumnya: diegetic = bunyi
pukulan, proyektil, ledakan kristal, sorak arena; non-diegetic =
musik loop, announcer menyebut KO dan fase, sting kemenangan.
Game harus tetap terbaca tanpa suara.

---

## 6. Urutan bangun bertahap, gerbang verdict Sean tiap tahap

Tidak ada tahap yang dilompati. Sean menilai hasil tiap tahap sebelum
tahap berikutnya dibangun.

1. **Rig 1 karakter.** Iron Man cutout Skeleton2D + 9 animasi wajib,
   ditampilkan 150 px. Gerbang: Sean bilang gerakannya proper atau
   tidak. Gagal = perbaiki rig/potongan, bukan lanjut.
2. **Battle 1v1.** Dua karakter berig (Iron Man vs Captain America),
   dash, pukul, proyektil, hit-stop, damage number, HP bar, KO,
   respawn, serang kristal. Gerbang: Sean menilai ini benar-benar
   battle atau belum, dari video/live.
3. **5v5 + pendukung.** Lima jalur, 20 karakter, targeting pasangan,
   gift prank masuk sebagai serangan, like meter. Gerbang: screenshot
   HP penuh, terbaca 2 detik atau tidak; profiling 60 FPS.
4. **HUD final + ronde penuh.** Zona layar terkunci, CTA per fase,
   boss FINAL CHAOS, hasil + leaderboard. Gerbang: satu ronde penuh
   dimainkan simulator, Sean menonton seperti penonton baru.
5. **Audio battle.** SFX pukulan/proyektil/KO/kristal, announcer KO
   dan fase, musik. Gerbang: Sean mendengar di HP-nya.
6. **TikFinity + LIVE.** Fixture asli di PC Sean, kunci payload,
   mapping gift nyata, uji OBS/TikTok LIVE Studio. Ini gerbang lama
   yang memang belum terverifikasi.

Yang dipakai ulang dari repo sekarang:

- Bridge Node + protokol WebSocket 1.0 + queue/rate-limit/dedup.
- Match engine sebagai satu sumber kebenaran, disesuaikan ke fase dan
  perintah baru (JOIN/SERANG/TAHAN), bukan ditulis ulang dari nol.
- Anti-abuse dan harness balancing simulasi; balancing dihitung ulang
  untuk damage/kristal, prinsip gift tidak membeli kemenangan tetap.
- Audio prosedural orisinal dan announcer Bahasa Indonesia.
- Config loader, SETUP, ROADMAP, dokumentasi 32 dokumen sebagai
  fondasi, dengan catatan keputusan baru ini ditambahkan.
- Sprite Avengers sekarang sebagai bahan potong awal dan fallback.

Yang dibuang / diturunkan:

- **Prototype web sebagai layar utama: dibuang.** Penilaian jujur:
  prototype web berguna untuk validasi cepat dan link demo, tapi
  sprite-nya rusak saat deploy, tidak punya rig, dan panel
  simulasinya mencemari layar penonton. Layar siaran resmi adalah
  Godot di PC Sean lewat OBS/TikTok LIVE Studio, sesuai desain awal.
  Web boleh tetap hidup sebagai demo usang dengan label jelas, atau
  dimatikan; keputusan Sean. Yang tidak boleh: penonton mengira web
  itu game finalnya.
- Formasi diam + goyang + tempelan prank di Godot sekarang: diganti
  sistem battle dokumen ini. Kode HUD/label lama tidak dipertahankan
  demi nostalgia.
- Perintah VOTE/JAWAB di tengah battle, skor desimal di layar, garis
  rivalry (sudah dihilangkan atas keputusan Sean).

---

## 7. Risiko dan yang belum terverifikasi

- **Potongan tubuh bisa terlihat jelek** di sendi, terutama bahu dan
  pinggul, karena gambar generate tidak dibuat untuk dipotong.
  Mitigasi: overlap, uji 1 karakter, ukuran tampil kecil 150 px.
  Status: UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION di karakter
  pertama.
- **Konsistensi generate per karakter** (wajah/pose berubah antar
  generate) bisa membuat potongan tidak nyambung. Mitigasi: satu
  gambar utuh per karakter lalu dipotong, bukan generate per potongan.
- **Hak cipta Marvel.** Karakter mirip Avengers di game monetisasi
  gift berisiko klaim/takedown. Sudah disampaikan terbuka, Sean
  memutuskan lanjut; set orisinal tetap fallback dan rig yang sama
  bisa memakai set orisinal kapan pun.
- **TikFinity payload** tetap UNVERIFIED sampai fixture asli direkam
  di PC Sean. Perintah SERANG/TAHAN dari komen nyata belum terbukti
  sampai tahap 6.
- **Performa 20 karakter di PC Sean** belum terukur; target 60 FPS
  adalah target, dibuktikan profiling tahap 3.
- **Balancing damage/kristal/gift** belum ada angkanya; angka di
  dokumen ini (cooldown 4 dtk, respawn 5 dtk, durasi fase) adalah
  nilai awal uji, dibuktikan simulasi + LIVE, bukan klaim final.
- **Boss FINAL CHAOS** (Doom) butuh rig karakter besar terpisah;
  ditunda ke tahap 4, dan bila rig boss gagal, climax diganti hujan
  chaos dua tim tanpa boss.

## Keputusan yang diminta dari Sean

1. Konsep: Duel 5 Jalur Hancurkan Kristal (rekomendasi), atau
   Alternatif A arena bebas, atau Alternatif B boss raid?
2. Karakter uji rig pertama: Iron Man, atau karakter lain?
3. Prototype web: dimatikan, atau dibiarkan sebagai demo berlabel?

Sesudah Sean memilih, tahap 1 dibangun: rig 1 karakter dulu, berhenti
di gerbang verdict, tidak langsung 8 karakter.
