# 17 — Error Handling and Recovery

> Dokumen ini adalah spesifikasi desain. Belum ada klaim bahwa pemulihan
> di bawah sudah teruji dengan mematikan komponen sungguhan di PC Sean;
> pengujian kegagalan (failure injection) adalah pekerjaan yang
> direncanakan, bukan yang sudah dilakukan. Nilai kanonis mengikuti
> `CANONICAL-CONSTANTS.md`; bila ada konflik, file konstanta yang menang.

## 1. Purpose dan prinsip

TROLL WARS berjalan di depan penonton LIVE. Kegagalan bukan kemungkinan
teoritis: TikFinity bisa mati, WebSocket bisa putus, payload bisa berubah
bentuk, penonton bisa mengirim gift yang tidak dikenal mapping-nya.
Pertanyaan desainnya bukan "bagaimana mencegah semua kegagalan" melainkan
"apa yang dilihat penonton, apa yang terjadi pada match, dan bagaimana
sistem pulih tanpa host harus mengutak-atik apa pun di tengah siaran".

Prinsip yang mengikat dokumen ini:

1. **Degradasi bertahap, bukan runtuh total.** TikFinity mati ≠ game
   crash. Satu asset hilang ≠ scene gagal. Satu payload rusak ≠ bridge
   mati.
2. **Match yang sedang berjalan adalah janji ke penonton.** Kegagalan
   sebisa mungkin tidak membatalkan match; bila harus, pembatalan itu
   terlihat jujur di layar, bukan diam-diam.
3. **Tidak ada pemulihan yang mengarang data.** Skor yang hilang tidak
   ditebak ulang, gift yang tidak dikenal tidak dipetakan paksa, event
   basi tidak dihidupkan kembali.
4. **Host selalu tahu, penonton tidak selalu perlu tahu.** Detail teknis
   ke log dan layar operator; layar penonton hanya menampilkan keadaan
   yang relevan dengan permainan, dalam bahasa manusia.
5. **Setiap kegagalan terklasifikasi dan tercatat.** Kegagalan yang
   ditelan diam-diam adalah bug berikutnya yang menunggu.

Konteks teknologi kanonis: Godot 4.4 (GDScript, Compatibility renderer),
bridge Node 24 LTS, TikFinity Desktop Event API di
`ws://127.0.0.1:21213/` — community-verified, resmi
`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; payload teramati
komunitas `{event, data}` dengan field `data`
`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Bridge → Godot
`ws://127.0.0.1:8765`, `protocol_version` `"1.0"`. State game: `BOOT`,
`CONNECTING`, `IDLE`, `CHALLENGE`, `JOIN`, `MATCH`, `REVENGE`,
`FINAL_CHAOS`, `RESULT`, `RECONNECTING`, `ERROR`.

## 2. Klasifikasi kegagalan

| Kelas | Arti | Contoh | Sikap umum |
|---|---|---|---|
| `TRANSIENT` | Gangguan sesaat yang mungkin pulih sendiri | WebSocket putus, TikFinity restart | Reconnect dengan backoff; game lanjut mode terdegradasi |
| `INPUT` | Data masuk tidak sah/tidak dikenal | Payload invalid, gift unknown, duplikat | Buang event-nya, catat, lanjut; tidak pernah menjatuhkan proses |
| `RESOURCE` | Kapasitas habis | Queue penuh, efek aktif maks 12 | Tolak/evict per aturan dokumen 16; lanjut |
| `COMPONENT` | Satu komponen mati | Node crash, Godot crash, audio gagal | Komponen lain bertahan; pemulihan per komponen |
| `CONFIG` | Konfigurasi salah/rusak | Config corrupt, port bentrok | Gagal cepat saat startup dengan pesan jelas; di tengah jalan, pakai nilai sah terakhir |
| `INTERNAL` | Bug logika | Transisi state ilegal, invariant roster dilanggar | Catat keras, jaga game tetap tampil, tandai match untuk ditinjau |

Kelas menentukan tiga hal: apakah reconnect dicoba, apakah match
dilanjutkan, dan seberapa keras alarm ke operator.

## 3. Matriks kegagalan

Ringkasan dulu, rincian per kasus sesudahnya. Kolom "Match reset?"
menjawab apakah match berjalan dibatalkan/diulang.

| # | Kasus | Kelas | Game berhenti? | Match reset? |
|---|---|---|---|---|
| 1 | TikFinity mati / tidak jalan | `TRANSIENT` | Tidak | Tidak |
| 2 | WebSocket TikFinity gagal connect | `TRANSIENT` | Tidak | Tidak |
| 3 | WebSocket bridge→Godot putus | `TRANSIENT`/`COMPONENT` | Tidak (mode menunggu) | Bergantung durasi (§4.3) |
| 4 | Node bridge crash | `COMPONENT` | Tidak (mode menunggu/demo) | Bergantung durasi |
| 5 | Godot crash | `COMPONENT` | Ya, proses mati | Ya, sesi berakhir |
| 6 | Koneksi internet host putus | `TRANSIENT` | Tidak | Tidak langsung |
| 7 | Payload invalid | `INPUT` | Tidak | Tidak |
| 8 | Gift unknown (tidak ada di mapping) | `INPUT`/`CONFIG` | Tidak | Tidak |
| 9 | Event duplikat | `INPUT` | Tidak | Tidak |
| 10 | Queue penuh | `RESOURCE` | Tidak | Tidak |
| 11 | Pemain disconnect | `INPUT` (perilaku) | Tidak | Tidak |
| 12 | Config corrupt | `CONFIG` | Saat startup: ya, gagal cepat. Di tengah jalan: tidak | Tidak |
| 13 | Scene gagal dimuat | `COMPONENT`/`INTERNAL` | Tidak, fallback scene | Bila scene arena: ya |
| 14 | Asset hilang (sprite/suara/font) | `RESOURCE` | Tidak | Tidak |
| 15 | Audio gagal | `COMPONENT` | Tidak | Tidak |
| 16 | Port bentrok (8765/21213 dipakai proses lain) | `CONFIG` | Komponen terkait gagal start | Tidak ada match |
| 17 | Jam sistem melompat / mesin sleep | `TRANSIENT` | Tidak | Dinilai sesudah bangun |

### 4.1 TikFinity mati atau tidak jalan

- **Detection:** WebSocket ke `ws://127.0.0.1:21213/` tertutup/error,
  atau connect ditolak; heartbeat event tidak datang melewati ambang
  (usulan 15 detik tanpa pesan apa pun, **Asumsi A-17.1** — ambang ini
  harus hati-hati karena LIVE sepi memang bisa diam; yang dideteksi
  adalah putusnya socket, bukan sepinya chat).
- **Classification:** `TRANSIENT`.
- **Logging:** satu entri per perubahan keadaan (putus, percobaan
  reconnect ke-n, tersambung lagi), bukan per percobaan gagal yang
  membanjiri log.
- **Recovery:** bridge reconnect dengan backoff (§5). Tidak ada tindakan
  host yang dibutuhkan bila TikFinity hidup lagi.
- **User-facing:** layar penonton menampilkan penanda kecil "koneksi
  penonton terputus, game lanjut" hanya bila putus melewati ambang
  tampil (usulan 5 detik, **Asumsi A-17.2**) agar kedipan sesaat tidak
  mengganggu. Layar operator menampilkan status dan hitungan reconnect.
- **Game berhenti?** Tidak. Match berjalan lanjut dengan state terakhir;
  perintah/gift baru berhenti masuk; penandaan disconnect pemain
  dibekukan (dokumen 14 §9.5); queue menguras event sah yang belum
  kedaluwarsa (dokumen 16 §11.6).
- **Match reset?** Tidak. Bila putus berlangsung melewati akhir match,
  match selesai dengan data yang ada, game masuk `IDLE`/`RECONNECTING`
  dan tidak memulai match baru sampai koneksi pulih atau operator
  memilih mode demo (§6).

### 4.2 WebSocket ke TikFinity gagal connect sejak awal

- **Detection:** connect error/timeout saat `CONNECTING`.
- **Classification:** `TRANSIENT` pada awalnya; menjadi `CONFIG` bila
  gagal terus melewati ambang (usulan 2 menit, **Asumsi A-17.3**) karena
  penyebabnya kemungkinan TikFinity belum dibuka atau alamat/port salah.
- **Logging:** alamat tujuan, kode error, jumlah percobaan. Ingat alamat
  ini sendiri berstatus `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`
  secara resmi; kegagalan connect di PC Sean adalah data validasi, bukan
  otomatis bug kita.
- **Recovery:** backoff §5 terus berjalan; operator diberi petunjuk
  periksa yang konkret (TikFinity Desktop jalan? Event API aktif? port
  21213 bebas?).
- **User-facing:** game tampil di `IDLE` dengan status "menunggu koneksi
  penonton"; mode demo/idle tetap bisa ditampilkan untuk siaran (§6).
- **Game berhenti?** Tidak. **Match reset?** Tidak ada match.

### 4.3 WebSocket bridge→Godot putus

- **Detection:** Godot `WebSocketPeer` state tertutup; bridge melihat
  socket Godot tertutup. Kedua sisi mendeteksi dari sisinya.
- **Classification:** `TRANSIENT` bila pulih cepat, `COMPONENT` bila
  salah satu proses ternyata mati (kasus 4/5).
- **Logging:** kedua sisi mencatat waktu putus dan tersambung, serta
  jumlah event yang kedaluwarsa selama putus.
- **Recovery:** Godot mencoba reconnect ke `ws://127.0.0.1:8765` dengan
  backoff §5; bridge menerima koneksi baru dan mengirim snapshot state
  koneksi (bukan memutar ulang event lama — event basi tetap dibuang
  TTL dokumen 16). Jabat tangan `protocol_version` `"1.0"` diulang;
  versi tidak cocok ditolak dan dilaporkan ke operator, bukan dipaksakan.
- **User-facing:** arena membeku di state terakhir dengan penanda
  "menghubungkan ulang"; animasi idle tetap jalan agar siaran tidak
  terlihat mati.
- **Game berhenti?** Tidak, mode menunggu. **Match reset?** Bila putus
  < ambang (usulan 10 detik, **Asumsi A-17.4**) match lanjut dari state
  terakhir; fase yang berjalan tidak diulang dan timer fase di Godot
  tetap berjalan selama putus, karena penonton melihat timer itu. Bila
  putus melewati akhir match, match ditutup dengan data terakhir dan
  hasil ditampilkan apa adanya dengan catatan gangguan; tidak ada skor
  yang dikarang untuk detik yang hilang.

### 4.4 Node bridge crash

- **Detection:** Godot kehilangan WebSocket dan reconnect ditolak
  (tidak ada yang mendengarkan 8765); dari sisi host, proses Node mati.
- **Classification:** `COMPONENT`.
- **Logging:** bridge menulis log terstruktur ke file lokal; crash
  terakhir (stack trace) tersimpan untuk ditinjau. **Asumsi A-17.5:**
  ada supervisor sederhana (script start yang me-restart bridge otomatis
  maks beberapa kali) atau operator me-restart manual; bentuknya
  keputusan deployment dokumen 18. Restart tanpa batas dilarang: crash
  beruntun harus berhenti dan memanggil manusia.
- **Recovery:** bridge hidup lagi → queue mulai kosong (state queue
  memang tidak persisten, dokumen 16 §13), cooldown pemain di bridge
  ter-reset (keterbatasan yang diakui: pemain bisa `TROLL` lagi lebih
  cepat sekali sesudah restart; dampaknya kecil dan terlihat), koneksi
  TikFinity dan Godot dibangun ulang, snapshot dikirim.
- **User-facing:** sama seperti kasus 3 selama bridge mati.
- **Game berhenti?** Tidak. **Match reset?** Mengikuti aturan durasi
  kasus 3.

### 4.5 Godot crash

- **Detection:** proses Godot mati; bridge melihat socket tertutup dan
  tidak ada reconnect.
- **Classification:** `COMPONENT`, paling berat di matriks ini karena
  Godot memegang state permainan dan tampilan siaran.
- **Logging:** log Godot lokal; bridge mencatat waktu kehilangan Godot
  dan berhenti mengantrekan event untuk game yang tidak ada (event
  dibuang sesudah TTL seperti biasa).
- **Recovery:** operator/supervisor menjalankan ulang Godot. Session
  baru dimulai (dokumen 14 §6.1): registry pemain, skor sesi, dan
  leaderboard sesi mulai dari nol. **Tidak ada pemulihan skor match
  yang sedang berjalan** — mengarangnya dari log parsial akan
  menghasilkan hasil yang tidak bisa dipertanggungjawabkan ke penonton.
- **User-facing:** siaran kehilangan gambar game sampai Godot tampil
  lagi; sesudahnya layar `IDLE` dengan pengumuman jujur bahwa sesi
  dimulai ulang. Host yang menjelaskan ke penonton; game tidak
  berpura-pura tidak terjadi apa-apa.
- **Game berhenti?** Ya. **Match reset?** Ya, match yang berjalan batal
  tanpa pemenang; statistik sesi ikut hilang bersama Session. Ini harga
  dari keputusan tidak menyimpan state persisten, dan ia dinyatakan
  terbuka agar Sean bisa menimbangnya: penyimpanan snapshot berkala
  untuk pemulihan adalah pekerjaan lanjutan yang hanya layak bila crash
  terbukti sering terjadi.

### 4.6 Koneksi internet host putus

- **Detection:** TikFinity berhenti menerima event LIVE; socket lokal ke
  TikFinity mungkin tetap terbuka. Deteksi tidak langsung: tidak ada
  event melewati ambang panjang **dan** status TikFinity (bila tersedia,
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`) menunjukkan putus.
  Game tidak boleh menyatakan "internet putus" hanya karena chat sepi.
- **Classification:** `TRANSIENT`.
- **Logging:** dicatat sebagai dugaan beserta dasarnya, bukan kepastian.
- **Recovery:** tidak ada yang bisa dilakukan game; menunggu koneksi
  host pulih. Backoff reconnect TikFinity tetap berjalan bila socket
  ikut putus.
- **User-facing:** sama seperti kasus 1. **Game berhenti?** Tidak.
  **Match reset?** Tidak; aturan akhir match kasus 1 berlaku.

### 4.7 Payload invalid

- **Detection:** adapter gagal memvalidasi bentuk: bukan JSON, `event`
  bukan string, `data` bukan object, field wajib hasil fixture tidak
  ada/tipe salah, ukuran pesan melewati batas (usulan maks 64 KB,
  **Asumsi A-17.6**).
- **Classification:** `INPUT`.
- **Logging:** alasan penolakan + potongan payload terbatas untuk debug;
  payload mentah utuh tidak diarsipkan (minimisasi, dokumen 14). Lonjakan
  payload invalid dicatat agregat dan diperingatkan ke operator, karena
  itu bisa berarti bentuk payload TikFinity berubah.
- **Recovery:** tidak perlu; event dibuang, event berikutnya diproses
  normal. Satu payload rusak tidak pernah menjatuhkan bridge.
- **User-facing:** tidak ada. **Game berhenti?** Tidak. **Match reset?**
  Tidak.
- Catatan kejujuran: selama field `data` berstatus
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, "invalid" berarti
  tidak cocok dengan bentuk yang kita harapkan dari fixture; fixture
  pertama di PC Sean yang menentukan apakah harapan kita yang salah.

### 4.8 Gift unknown

Gift tiba tetapi tidak ada di mapping gift→tier (dokumen 18). Gift ID dan
harga tidak dikarang di dokumen mana pun; mapping hanya berisi gift yang
sudah dikonfirmasi Sean/fixture.

- **Detection:** adapter/mapping tidak menemukan entri untuk gift itu.
- **Classification:** `INPUT`/`CONFIG`.
- **Logging:** dicatat per kejadian dengan identifier gift sebagaimana
  diterima (agar mapping bisa dilengkapi), tanpa data pribadi pengirim
  berlebih.
- **Recovery:** gift diakui secara visual umum ("terima kasih!") tanpa
  intervensi tier, karena menebak tier dari gift tak dikenal bisa
  memberi intervensi besar untuk gift kecil atau sebaliknya. Operator
  melengkapi mapping untuk kejadian berikutnya; tidak ada penerapan
  surut ke gift yang sudah lewat.
- **User-facing:** pengakuan visual umum; pengirim tidak dihukum dan
  tidak dijanjikan intervensi yang tidak terjadi.
- **Game berhenti?** Tidak. **Match reset?** Tidak. Skor tidak berubah
  (gift memang tidak mengubah skor, dokumen 15).

### 4.9 Event duplikat

- **Detection:** dedup `event_id` dan fingerprint (dokumen 16 §7).
- **Classification:** `INPUT`.
- **Logging:** penghitung agregat; lonjakan duplikat sesudah reconnect
  adalah sinyal sumber memutar ulang event dan dicatat sebagai konteks.
- **Recovery:** duplikat dibuang; pengaman kedua di sistem tujuan
  (duplicate join dokumen 14, vote ganda dokumen 15).
- **User-facing:** tidak ada. **Game berhenti?** Tidak. **Match reset?**
  Tidak.

### 4.10 Queue penuh

- **Detection:** kapasitas 500/batas kategori tercapai (dokumen 16 §9).
- **Classification:** `RESOURCE`.
- **Logging:** penghitung per kategori dan kode (`QUEUE_FULL`,
  `EVICTED`, `EXPIRED`); peringatan operator bila penuh berkelanjutan
  melewati ambang (usulan 10 detik, **Asumsi A-17.7**).
- **Recovery:** otomatis saat dispatch menguras antrean; tidak ada
  tindakan host. Queue penuh yang berkelanjutan berarti laju masuk
  melebihi kemampuan game dan harus ditinjau sebagai masalah kapasitas,
  bukan ditambal dengan menaikkan batas diam-diam.
- **User-facing:** penanda umum "lagi ramai" bila penolakan tinggi
  (dokumen 16 §5); tidak ada pesan per penonton.
- **Game berhenti?** Tidak. **Match reset?** Tidak.

### 4.11 Pemain disconnect

- **Detection:** operasional, lewat berhentinya aktivitas melewati
  ambang grace (dokumen 14 §9.4); bukan sinyal pasti dari TikTok.
- **Classification:** `INPUT` (perilaku penonton normal).
- **Logging:** transisi `DISCONNECTED`/`ACTIVE` kembali, agregat per
  match.
- **Recovery:** rejoin otomatis oleh aktivitas berikutnya; slot dan
  skor ditahan sampai match berakhir.
- **User-facing:** karakter ditampilkan redup/berlabel terputus.
- **Game berhenti?** Tidak. **Match reset?** Tidak.

### 4.12 Config corrupt

- **Detection:** validasi startup (dokumen 18): file tidak terbaca,
  JSON/env tidak sah, nilai di luar rentang, mapping gift menunjuk tier
  yang tidak ada.
- **Classification:** `CONFIG`.
- **Logging:** field yang salah, nilai yang ditolak, dan nilai yang
  dipakai sebagai gantinya, dalam bahasa yang bisa ditindaklanjuti host.
- **Recovery:** saat startup, **gagal cepat** untuk kesalahan yang
  membuat game tidak bisa berjalan benar (port tidak sah, bobot skor
  tidak berjumlah 100%) dengan pesan jelas; untuk kesalahan yang punya
  default aman, pakai default dan peringatkan keras di layar operator.
  Di tengah jalan, config yang berubah menjadi rusak **tidak** diterapkan:
  nilai sah terakhir tetap dipakai sampai restart atau perbaikan.
- **User-facing:** layar operator; penonton hanya melihat game belum
  mulai. **Game berhenti?** Saat startup ya (belum mulai); di tengah
  match tidak. **Match reset?** Tidak.

### 4.13 Scene gagal dimuat

- **Detection:** pemuatan scene Godot mengembalikan error/null.
- **Classification:** `COMPONENT`/`INTERNAL`.
- **Logging:** path scene dan error Godot.
- **Recovery:** scene non-kritis (mis. overlay kosmetik) dilewati dan
  game lanjut tanpa dia. Scene arena yang gagal: tampilkan scene
  fallback `IDLE`/error yang sederhana dan sudah teruji bisa dimuat,
  match yang berjalan dibatalkan jujur. Mencoba memuat ulang scene yang
  sama berulang-ulang di tengah siaran dilarang (maks 1 retry,
  **Asumsi A-17.8**).
- **User-facing:** layar fallback dengan pesan singkat; detail ke log.
- **Game berhenti?** Tidak, kecuali fallback pun gagal — saat itu state
  `ERROR` dan operator yang bertindak. **Match reset?** Ya bila scene
  arena.

### 4.14 Asset hilang

- **Detection:** pemuatan sprite/font/suara gagal atau file tidak ada
  saat dibutuhkan.
- **Classification:** `RESOURCE`.
- **Logging:** path asset yang hilang, sekali per asset per sesi agar
  log tidak banjir.
- **Recovery:** placeholder visual yang jelas (kotak berwarna berlabel)
  untuk sprite, font bawaan untuk font, diam untuk suara. Efek prank
  yang asset-nya hilang tetap berjalan logikanya (skor/counter tidak
  bergantung pada gambar) dengan tampilan placeholder.
- **User-facing:** placeholder terlihat apa adanya; menyembunyikan
  kegagalan dengan membekukan frame lebih buruk.
- **Game berhenti?** Tidak. **Match reset?** Tidak.

### 4.15 Audio gagal

- **Detection:** perangkat audio tidak ada/error, stream gagal dimuat
  atau diputar.
- **Classification:** `COMPONENT`.
- **Logging:** error audio sekali per jenis, bukan per suara yang gagal.
- **Recovery:** game lanjut tanpa suara; percobaan pemulihan perangkat
  hanya saat startup atau atas perintah operator, tidak di tengah match
  (mengganti perangkat audio di tengah siaran bisa mengganggu OBS/TikTok
  LIVE Studio). **Asumsi A-17.9.**
- **User-facing:** penanda kecil di layar operator; penonton melihat
  game tetap berjalan. Host memutuskan apakah siaran dilanjut tanpa
  suara game.
- **Game berhenti?** Tidak. **Match reset?** Tidak.

### 4.16 Port bentrok

- **Detection:** bridge gagal bind `127.0.0.1:8765`, atau connect ke
  21213 tersambung ke proses yang bukan TikFinity (jabat tangan/bentuk
  pesan tidak dikenal).
- **Classification:** `CONFIG`.
- **Logging:** port, proses yang diduga memegangnya bila bisa diketahui,
  petunjuk periksa.
- **Recovery:** tidak ada perebutan port otomatis dan tidak ada pindah
  port diam-diam (Godot dan bridge harus sepakat; pindah sepihak membuat
  keduanya menunggu selamanya). Operator membebaskan port atau mengubah
  konfigurasi kedua sisi (dokumen 18), lalu restart komponen terkait.
- **User-facing:** layar operator dengan petunjuk; game di `IDLE`.
- **Game berhenti?** Komponen terkait tidak start. **Match reset?**
  Tidak ada match.

### 4.17 Jam sistem melompat / mesin sleep

- **Detection:** selisih jam dinding vs jam monotonik berubah besar;
  proses bangun dari sleep melihat timer fase sudah lewat jauh.
- **Classification:** `TRANSIENT`.
- **Logging:** besar lompatan dan state saat bangun.
- **Recovery:** semua durasi internal memakai jam monotonik (dokumen 14
  Asumsi A-14.21, dokumen 16 §13) sehingga cooldown/TTL tidak rusak oleh
  perubahan jam dinding. Sesudah sleep panjang, match yang timernya
  sudah lewat ditutup dengan data terakhir (seperti kasus 3 durasi
  panjang), bukan dilanjutkan seolah tidak terjadi apa-apa.
- **User-facing:** hasil match ditutup jujur. **Game berhenti?** Tidak.
  **Match reset?** Ditutup, bukan diulang.

## 5. Reconnect dan backoff

Berlaku untuk kedua WebSocket (bridge→TikFinity, Godot→bridge):

- **Asumsi A-17.10 (jadwal awal, wajib diuji):** percobaan ulang pada
  jeda 1, 2, 5, 10, 20, lalu maks 30 detik, dengan jitter acak ±20%
  agar dua komponen yang putus bersamaan tidak reconnect serempak
  berulang-ulang. Jeda direset sesudah koneksi stabil (usulan: tersambung
  > 60 detik).
- Reconnect tidak pernah berhenti sendiri selama aplikasi berjalan,
  kecuali operator mematikannya; yang berhenti adalah laju percobaannya
  (maks 30 detik). Alasan: TikFinity yang dibuka host 5 menit kemudian
  harus tersambung tanpa restart game.
- Selama `RECONNECTING`, game tetap merender, match tetap berjalan
  dengan state terakhir, dan tidak ada event yang dikarang untuk
  mengisi kekosongan.
- Sesudah tersambung: jabat tangan versi diulang, snapshot keadaan
  dikirim, dedup menjaga event putar ulang, dan satu entri log mencatat
  durasi putus serta jumlah event yang kedaluwarsa selama itu.

## 6. Graceful degradation dan mode demo/idle

Tingkat degradasi yang harus selalu bisa dicapai tanpa crash:

| Tingkat | Keadaan | Yang masih jalan |
|---|---|---|
| Penuh | TikFinity + bridge + Godot sehat | Semua |
| Tanpa penonton | TikFinity putus | Match berjalan selesai, arena idle beranimasi, operator bisa demo |
| Tanpa bridge | Node mati | Godot menampilkan arena/idle/demo dari state terakhir |
| Demo/idle | Operator memilih, atau belum ada koneksi | Game tampil menarik untuk siaran: arena, karakter contoh, penjelasan cara main; **tidak ada penonton palsu yang dinyatakan asli** |
| Error | Scene arena + fallback gagal | Layar `ERROR` sederhana + log; operator bertindak |

Mode demo memakai event simulasi yang **dilabeli sebagai demo** di layar
operator dan, bila tampil ke penonton, tidak boleh menyerupai penonton
asli (nama contoh yang jelas fiktif). Ini konsisten dengan etika format
REKONSTRUKSI: ilustrasi berlabel, tidak pernah bukti. Mode demo juga alat
uji utama sebelum fixture TikFinity tersedia: seluruh alur match bisa
dijalankan tanpa TikTok sama sekali.

## 7. State recovery sesudah crash

| Komponen yang crash | State yang hilang | State yang bertahan | Pemulihan |
|---|---|---|---|
| Bridge Node | Queue, cooldown bridge, dedup ingatan | Registry, roster, skor di Godot | Bridge restart kosong; snapshot dari Godot; event basi dibuang |
| Godot | Session, registry, skor, leaderboard sesi | Log; bridge tetap jalan tanpa tujuan | Session baru dari nol; tidak ada skor dikarang (§4.5) |
| TikFinity | Aliran event selama mati | Semua state game | Reconnect backoff; dedup anti putar ulang |
| Mesin host restart | Semua | File log dan config di disk | Start urutan: config divalidasi → bridge → Godot → TikFinity; sesi baru |

Keputusan sadar: **tidak ada penyimpanan state permainan persisten di
versi awal.** Alasannya minimisasi data (dokumen 14 §11), kesederhanaan,
dan belum adanya bukti crash cukup sering untuk membenarkan kompleksitas
pemulihan. Bila data lapangan berubah, snapshot berkala (roster + skor
sesi ke file lokal) adalah tambahan pertama yang dinilai — dengan
pembaruan dokumen 14 soal retensi sebelum dibangun.

## 8. Logging

- Log terstruktur per komponen (bridge, Godot) ke file lokal, dengan
  timestamp, kelas kegagalan, kode kejadian, dan konteks minimum.
- `player_id` adalah kunci log; username hanya di log debug lokal
  (dokumen 14 §11). Tidak ada log yang diunggah otomatis ke mana pun.
- Kegagalan berulang dicatat sebagai perubahan keadaan + penghitung,
  bukan baris per kejadian, kecuali kejadian yang menyangkut pembelian
  penonton (gift) dan kesalahan config.
- Rotasi log agar disk host tidak penuh selama LIVE panjang
  (**Asumsi A-17.11:** batas ukuran/jumlah file dikonfigurasi dokumen
  18).
- Layar operator menampilkan ringkasan kesehatan: status TikFinity,
  bridge, Godot, kedalaman queue, laju penolakan, kegagalan terakhir.
  Host tidak boleh perlu membuka file log di tengah siaran untuk tahu
  game sehat atau tidak.

## 9. Inputs, outputs, internal state (sistem ini)

- **Inputs:** sinyal kegagalan dari adapter, queue, WebSocket kedua sisi,
  pemuat scene/asset/audio, validator config, dan perintah operator
  (restart komponen, masuk mode demo, batalkan match).
- **Outputs:** perubahan state game (`RECONNECTING`, `ERROR`, kembali
  `IDLE`), penanda layar penonton/operator, entri log, keputusan
  lanjut/tutup match, perintah reconnect.
- **Internal state:** status kesehatan per komponen
  (`HEALTHY`/`DEGRADED`/`DOWN`), penghitung kegagalan per kelas, jadwal
  backoff per koneksi, waktu putus terakhir, mode degradasi aktif.

```
HealthState {
  tikfinity: HEALTHY | DEGRADED | DOWN
  bridge_link: HEALTHY | DEGRADED | DOWN
  audio: HEALTHY | DOWN
  degradation_level: FULL | NO_AUDIENCE | NO_BRIDGE | DEMO | ERROR
  reconnect: Map<connection, {attempt, next_at, down_since}>
  failure_counters: Map<failure_code, int>
}
```

## 10. Validation dan edge cases

- Kegagalan saat `BOOT`/`CONNECTING` tidak boleh meninggalkan game di
  layar hitam: selalu ada layar status yang menjelaskan menunggu apa.
- Dua kegagalan bersamaan (TikFinity mati saat queue penuh) ditangani
  masing-masing menurut kelasnya; tidak ada jalur gabungan khusus yang
  bisa bertabrakan.
- Reconnect yang berhasil sesudah match ditutup tidak menghidupkan match
  lama; match berikutnya mulai bersih.
- Operator membatalkan match di tengah kegagalan: pembatalan menang atas
  semua pemulihan otomatis; sistem tidak memulai ulang match yang
  dibatalkan manusia.
- Alarm operator tidak boleh berbunyi untuk kegagalan `INPUT` biasa
  (payload invalid tunggal, duplikat): alarm yang terlalu sering
  diabaikan, dan alarm yang diabaikan sama dengan tidak ada alarm.

## 11. Acceptance criteria

Dengan failure injection di lingkungan uji/demo (bukan klaim pengujian
LIVE):

1. Mematikan TikFinity di tengah match simulasi: game tidak crash, match
   selesai dengan data terakhir, reconnect otomatis saat TikFinity
   hidup lagi, tidak ada pemain ditandai disconnect massal.
2. Mematikan bridge di tengah match: Godot masuk mode menunggu dengan
   arena tetap tampil; bridge hidup lagi < ambang, match lanjut.
3. Mematikan Godot: bridge bertahan, tidak menumpuk event tanpa batas;
   Godot start lagi sebagai Session baru yang jujur.
4. Payload rusak, gift unknown, dan duplikat dalam jumlah besar tidak
   menjatuhkan komponen mana pun dan tercatat pada penghitung yang
   benar.
5. Queue dipaksa penuh: perilaku per kategori dokumen 16 terjadi, game
   tetap 60 FPS target profiling, tidak ada freeze.
6. Config dirusak sebelum start: pesan kesalahan menunjuk field yang
   salah; config dirusak di tengah jalan tidak mengubah perilaku match
   berjalan.
7. Asset prank dihapus: prank tampil placeholder, logika skor/counter
   tetap benar.
8. Audio dimatikan: game lanjut tanpa suara, satu entri log, tidak ada
   percobaan ganti perangkat di tengah match.
9. Backoff reconnect mengikuti jadwal dan jitter yang dikonfigurasi, dan
   berhenti membanjiri log.
10. Mode demo berjalan penuh tanpa TikFinity, terlabel demo, dan tidak
    menampilkan penonton palsu sebagai asli.

## 12. Pertanyaan terbuka untuk Sean

1. Ambang putus sebelum match ditutup (Asumsi A-17.4: 10 detik untuk
   bridge→Godot) sesuai, atau host ingin match selalu ditunggu sampai
   selesai berapa pun lamanya?
2. Supervisor restart bridge otomatis (Asumsi A-17.5) diinginkan, atau
   restart selalu manual agar host sadar ada yang mati?
3. Kehilangan leaderboard sesi saat Godot crash diterima untuk versi
   awal (§7), atau snapshot pemulihan harus masuk sejak awal?
4. Penanda "koneksi terputus" di layar penonton (Asumsi A-17.2) tampil,
   atau cukup host yang tahu dan penonton melihat game lanjut saja?
