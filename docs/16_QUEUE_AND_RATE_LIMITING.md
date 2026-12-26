# 16 — Queue and Rate Limiting

> Dokumen ini adalah spesifikasi desain. Belum ada klaim bahwa perilaku di
> bawah sudah teruji di bawah beban LIVE nyata. Nilai kanonis mengikuti
> `CANONICAL-CONSTANTS.md`; bila ada konflik, file konstanta yang menang.

## 1. Purpose

Queue adalah jantung ketahanan TROLL WARS. Di satu sisi ada TikTok LIVE:
ratusan penonton bisa mengirim chat, like, dan gift pada detik yang sama,
tanpa peduli game sedang di fase apa. Di sisi lain ada game Godot yang
harus menjaga 60 FPS, maks 24 karakter, maks 12 efek aktif bersamaan, dan
event-to-screen < 500 ms lokal (target awal kanonis, wajib profiling).

Queue berdiri di tengah dan menjamin empat hal:

1. **Tidak ada event penting yang hilang karena event tidak penting.**
   Transisi fase dan gift tidak boleh tenggelam di bawah spam chat.
2. **Tidak ada satu penonton atau satu jenis event yang memonopoli game.**
   Satu gift tidak menghentikan queue; satu spammer tidak mengunci
   penonton lain.
3. **Event basi dibuang, bukan diproses terlambat.** Prank yang baru
   tampil 40 detik sesudah dikirim lebih buruk daripada prank yang tidak
   tampil: penonton sudah lupa konteksnya, fase sudah berganti.
4. **Beban berlebih ditolak secara terprediksi**, per kategori, dengan
   alasan yang tercatat — bukan dengan crash, freeze, atau kehilangan
   diam-diam.

Nilai kanonis yang mengikat dokumen ini:

- Queue maks **500 event**, TTL **30 detik**.
- Prioritas: `SYSTEM` > `MATCH_STATE` > `GIFT` > `PLAYER_COMMAND` >
  `COMMUNITY` > `COSMETIC`.
- Cooldown: join 5 dtk/pemain, prank 8 dtk/pengirim, counter window
  5 dtk, revenge 1x/fase/pemain, gift tier cooldown 5/10/20/45 dtk.
- Like meter: 500 like = Community Chaos, reset sesudah trigger,
  cooldown 60 dtk.
- Perintah: `JOIN`, `RED`, `BLUE`, `TROLL`, `COUNTER`, `REVENGE`,
  `VOTE <username>`; case-insensitive, prefix `!` diterima.
- Jalur event: TikFinity `ws://127.0.0.1:21213/` (community-verified,
  resmi `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`) → bridge Node 24
  → Godot `ws://127.0.0.1:8765`, `protocol_version` `"1.0"`.

## 2. Responsibilities dan batas

Queue bertanggung jawab atas: penerimaan event ternormalisasi dari
bridge, klasifikasi kategori, deduplikasi, penegakan cooldown dan rate
limit, pengurutan prioritas, kedaluwarsa TTL, coalescing, backpressure,
overflow, dan penyerahan event ke sistem tujuan dengan laju yang aman
untuk frame game.

Queue **tidak** bertanggung jawab atas: memvalidasi aturan permainan
(apakah `JOIN` sah di fase ini — dokumen 14; apakah vote sah — dokumen
15), mengeksekusi efek prank, atau memetakan gift mentah ke tier.
Queue boleh menolak event karena alasan *lalu lintas* (duplikat,
cooldown, penuh, basi); penolakan karena alasan *permainan* adalah milik
sistem tujuan, yang menerima event dari queue lalu menolaknya dengan kode
sendiri. Pemisahan ini membuat alasan penolakan selalu bisa dilacak ke
satu pemilik.

**Asumsi A-16.1 (penempatan):** queue utama hidup di bridge Node 24,
bukan di Godot. Alasan: bridge adalah titik pertama yang melihat ledakan
event TikFinity, ia bisa menahan/membuang sebelum membebani proses game
dan jalur WebSocket ke Godot, dan Node menangani antrean ribuan event
tanpa menyentuh frame render. Godot tetap punya buffer masuk kecil
(usulan maks 128 pesan) sebagai pengaman, dengan aturan buang yang sama
bila bridge mengirim terlalu cepat. Alternatif (queue di Godot) ditolak
karena spam akan sudah menyeberangi WebSocket dan masuk ke proses yang
paling sensitif terhadap frame drop.

## 3. Arsitektur

```
TikFinity Desktop
  ws://127.0.0.1:21213/   (UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION)
        |  payload {event, data}; field data UNVERIFIED
        v
[Adapter]  validasi bentuk, normalisasi -> InternalEvent
        |
        v
[Dedup]    event_id + fingerprint, jendela ingatan terbatas
        |
        v
[Classify] kategori prioritas + pemain pengirim
        |
        v
[Rate limit + cooldown]  per pemain, per kategori, global
        |
        v
[Priority Queue maks 500, TTL 30 dtk]
        |  coalescing untuk event yang bisa digabung (like)
        v
[Dispatcher] laju terkendali per frame/tick, hormati backpressure Godot
        |
        v
  ws://127.0.0.1:8765  ->  Godot (sistem pemain/skor/prank/UI)
```

Event internal yang dihasilkan adapter (**Asumsi A-16.2**, bentuk ini
milik kita, bukan klaim tentang payload TikFinity):

```
InternalEvent {
  event_id: string            // dibuat bridge; unik per event diterima
  source_event_id: string | null  // ID dari sumber bila terbukti ada
  category: SYSTEM | MATCH_STATE | GIFT | PLAYER_COMMAND | COMMUNITY | COSMETIC
  type: string                // JOIN, VOTE, GIFT_RECEIVED, LIKE_BATCH, ...
  player_ref: string | null   // atribusi pengirim hasil adapter
  payload: object             // sudah ternormalisasi, bukan payload mentah
  received_at: timestamp      // jam monotonik bridge
  expires_at: timestamp       // received_at + TTL 30 dtk
  fingerprint: string         // hash untuk dedup cadangan (§7)
}
```

Payload mentah TikFinity tidak diteruskan ke Godot dan tidak disimpan
lebih lama dari yang dibutuhkan adapter + log debug terbatas, sejalan
minimisasi data dokumen 14.

## 4. Kategori prioritas dan alasan fairness

| Prioritas | Kategori | Contoh isi | Alasan urutan |
|---|---|---|---|
| 1 (tertinggi) | `SYSTEM` | shutdown, perintah operator, status koneksi, heartbeat | Game harus selalu bisa dikendalikan dan tahu kondisinya; event ini jarang dan kecil |
| 2 | `MATCH_STATE` | transisi fase, roster beku, hasil akhir | Kebenaran permainan: semua event lain ditafsirkan terhadap fase yang benar. `JOIN` yang diproses sesudah roster beku karena transisinya tertahan adalah ketidakadilan yang terlihat penonton |
| 3 | `GIFT` | gift tier 1–4 hasil mapping | Gift adalah momen tontonan yang dibayar penonton; menundanya di bawah spam chat merusak janji intervensi. Tetapi gift di bawah `MATCH_STATE`: gift tidak boleh mengubah fase atau mendahului kebenaran match |
| 4 | `PLAYER_COMMAND` | `JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE` | Perintah bermain penonton biasa; inti partisipasi gratis. Di bawah gift karena gift adalah intervensi terjadwal yang peka waktu, di atas komunitas karena perintah individu yang eksplisit mengalahkan kebisingan agregat |
| 5 | `COMMUNITY` | like meter trigger, Community Chaos, agregat penonton | Penting untuk suasana, tetapi bersifat agregat dan bisa digabung/ditunda beberapa detik tanpa ada individu yang dirugikan |
| 6 (terendah) | `COSMETIC` | reaksi visual kecil, efek suasana non-permainan | Pertama dibuang saat beban berlebih; tidak ada akibat permainan bila hilang |

Fairness yang dijaga urutan ini, dinyatakan eksplisit:

- **Uang tidak membeli kebenaran permainan.** Gift mendahului perintah
  biasa dalam *urutan tampil*, tetapi tidak mendahului transisi fase,
  tidak menambah skor (dokumen 15), dan tidak melompati antrean slot
  (dokumen 14). Prioritas queue adalah soal waktu tampil intervensi,
  bukan keunggulan kompetitif.
- **Spam tidak bisa menyandera sistem.** Karena `PLAYER_COMMAND` berada
  di bawah `SYSTEM`/`MATCH_STATE`/`GIFT`, banjir chat tidak pernah
  menunda pengendalian game, fase, atau gift yang sah.
- **Penonton gratis tetap punya jalur yang dilindungi.** `PLAYER_COMMAND`
  di atas `COMMUNITY`/`COSMETIC` berarti perintah eksplisit seseorang
  tidak tenggelam oleh like dan efek suasana.
- Di dalam kategori yang sama: **FIFO** berdasarkan `received_at`.
  Tidak ada prioritas tersembunyi berdasarkan siapa pengirimnya, berapa
  gift yang pernah ia kirim, atau status apa pun.

**Anti-starvation:** prioritas murni bisa membuat `COSMETIC` tidak pernah
terproses selama LIVE ramai. Itu diterima untuk `COSMETIC` (memang untuk
dibuang), tetapi tidak untuk `PLAYER_COMMAND`: dispatcher memakai kuota
per tick (§10) sehingga selama ada event `PLAYER_COMMAND` yang belum basi,
sebagian kapasitas tick selalu untuknya, sekalipun `GIFT` terus berdatangan.
**Asumsi A-16.3:** kuota minimum ini; tanpa itu, badai gift bisa membuat
`COUNTER` penonton tidak pernah sampai dan counter window 5 detik selalu
kedaluwarsa — ketidakadilan yang nyata.

## 5. Kapasitas, TTL, dan kedaluwarsa

- Kapasitas total **500 event** menunggu di queue. Event yang sedang
  didispatch tidak dihitung.
- **TTL 30 detik** sejak `received_at`. Event yang melewati
  `expires_at` saat masih menunggu dibuang dengan alasan `EXPIRED`,
  dicatat per kategori (bukan per event, agar log tidak ikut banjir).
- TTL berlaku untuk semua kategori kecuali `SYSTEM` dan `MATCH_STATE`:
  **Asumsi A-16.4:** dua kategori ini tidak kedaluwarsa, karena membuang
  transisi fase atau perintah operator demi TTL lebih berbahaya daripada
  memprosesnya terlambat. Keduanya juga tidak dihitung terhadap batas
  500 (jumlahnya kecil dan dikendalikan sistem sendiri); bila suatu saat
  jumlahnya meledak, itu bug internal, bukan beban penonton.
- Pemeriksaan kedaluwarsa dilakukan (a) saat event hendak didispatch —
  event basi tidak pernah dikirim ke Godot — dan (b) sapuan berkala
  (usulan tiap 1 detik) agar queue tidak menyimpan sampah yang menekan
  kapasitas.
- Event yang kedaluwarsa tidak memberi tahu pengirimnya satu per satu
  (itu akan menjadi spam balasan); UI cukup menampilkan keadaan umum
  ("lagi ramai, perintah bisa tertunda") bila laju kedaluwarsa tinggi.
  **Asumsi A-16.5.**

Kenapa 500 dan 30 detik masuk akal sebagai titik awal — dinyatakan
sebagai penalaran, bukan hasil ukur: pada laju dispatch yang aman untuk
game (mis. puluhan event per detik, §10), 500 event adalah belasan detik
tunggakan; TTL 30 detik memastikan tunggakan tidak pernah lebih tua dari
seperempat match (130 detik). Keduanya wajib ditinjau sesudah profiling
dan playtest; mengubahnya lewat konfigurasi (dokumen 18), bukan kode.

## 6. Cooldown dan rate limiting

Cooldown permainan (kanonis) ditegakkan di queue sebelum event masuk
antrean, agar event yang pasti ditolak tidak memakan kapasitas:

| Aturan | Nilai | Kunci | Perilaku bila dilanggar |
|---|---|---|---|
| Cooldown join | 5 dtk/pemain | `player_id` | `JOIN/RED/BLUE` dibuang `COOLDOWN`, tidak masuk queue |
| Cooldown prank | 8 dtk/pengirim | `player_id` | `TROLL` dibuang `COOLDOWN` |
| Counter window | 5 dtk | target prank | Bukan cooldown pengirim: `COUNTER` di luar jendela sesudah prank menimpa ditolak sistem prank; queue memprioritaskan `COUNTER` di dalam `PLAYER_COMMAND` (§10) agar jendelanya tidak habis di antrean |
| Revenge | 1x/fase/pemain | `player_id` + fase | `REVENGE` kedua di fase sama dibuang `COOLDOWN` |
| Gift tier cooldown | tier 1–4: 5/10/20/45 dtk | **Asumsi A-16.6:** per pengirim per tier | Gift yang sama dari pengirim sama di dalam cooldown: intervensi tidak ditembakkan lagi; gift tetap diakui secara visual ringan agar pengirim tidak merasa diabaikan, dicatat `GIFT_COOLDOWN`. Apakah cooldown ini per pengirim, per target, atau global adalah keputusan yang harus dikonfirmasi Sean; per pengirim dipilih agar satu pengirim besar tidak mengunci intervensi penonton lain |
| Like meter | 500 like = Community Chaos; cooldown 60 dtk sesudah trigger | global | Like selama cooldown tetap dihitung ke meter berikutnya atau dibuang — **Asumsi A-16.7:** dihitung sesudah cooldown berakhir saja, agar meter tidak langsung penuh lagi dan memicu chaos beruntun |

Rate limit lalu lintas (di luar cooldown permainan), semua **hipotesis
awal untuk diuji** dan dikonfigurasi di dokumen 18:

| Batas | Usulan awal | Alasan |
|---|---|---|
| Per pemain, semua perintah | maks 5 event / 5 dtk masuk queue | Manusia mengetik perintah tidak secepat itu; di atasnya adalah spam/tempel berulang |
| Per pemain, chat non-perintah | tidak masuk queue sama sekali | Chat biasa hanya memperbarui aktivitas (dokumen 14); mengantrekannya membuang kapasitas |
| Global masuk queue | maks 200 event/dtk diterima; selebihnya dibuang dari kategori terendah dulu | Melindungi bridge dari ledakan tak wajar; 200/dtk jauh di atas kebutuhan game 24 pemain |
| Per kategori `COSMETIC` | maks 50 menunggu | Kosmetik tidak boleh menguasai 500 slot |
| Per kategori `COMMUNITY` | maks 50 menunggu (sesudah coalescing biasanya jauh lebih sedikit) | Sama |
| `GIFT` menunggu | maks 100 | Gift penting, tetapi 100 intervensi tertunggak sudah lebih dari yang bisa ditampilkan match 130 dtk; selebihnya diakui visual tanpa intervensi penuh (§9) |

Pelanggaran rate limit per pemain membuang event berlebih saja, bukan
menghukum pemain (tidak ada ban otomatis dari queue). Pelanggaran
berulang dicatat agregat untuk operator.

## 7. Deduplication

Event yang sama bisa tiba dua kali: TikFinity mengirim ulang, bridge
reconnect dan memutar ulang, atau penonton mengirim perintah yang sama
dua kali dengan maksud sama. Dua lapis dedup:

1. **`event_id` / `source_event_id`:** bila sumber menyediakan ID event
   yang stabil — statusnya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`
   sampai fixture membuktikan — ID itu diingat dalam jendela ingatan
   (usulan: 10 menit atau 20.000 ID terakhir, mana yang tercapai dulu,
   **Asumsi A-16.8**). Event dengan ID yang sudah terlihat dibuang
   `DUPLICATE` tanpa diproses.
2. **Fingerprint cadangan:** hash dari (pengirim, jenis event, isi
   ternormalisasi, jendela waktu 2 detik). Dua `JOIN` identik dari
   pengirim sama dalam 2 detik dianggap duplikat transport/maksud dan
   yang kedua dibuang. Fingerprint **tidak** dipakai untuk gift: dua
   gift identik berurutan bisa jadi dua pembelian sah, dan membuang gift
   berbayar karena tebakan adalah kesalahan terburuk queue ini. Gift
   hanya didedup lewat ID sumber bila terbukti ada; tanpa ID, gift
   ganda ditangani cooldown tier (§6) dan dicatat untuk ditinjau.

Dedup terjadi sebelum rate limit dan cooldown, agar duplikat tidak
menghabiskan jatah pemain. Batas jendela ingatan dinyatakan jujur:
duplikat yang datang sesudah jendela ingatan lewat akan diproses sebagai
event baru; untuk perintah permainan, cooldown dan aturan sistem tujuan
(duplicate join dokumen 14, vote ganda dokumen 15) menjadi pengaman
kedua.

## 8. Coalescing (penggabungan)

Beberapa event lebih benar digabung daripada diantrekan satu-satu:

- **Like:** like tidak pernah masuk queue sebagai event individual.
  Adapter mengakumulasinya ke like meter; yang masuk queue hanya
  `COMMUNITY_CHAOS_TRIGGER` saat meter mencapai 500 dan cooldown 60 dtk
  tidak aktif, lalu meter reset (kanonis). Tampilan meter boleh
  diperbarui berkala (usulan maks 4x/dtk) sebagai `COSMETIC` yang
  menggantikan nilai sebelumnya, bukan menumpuk.
- **Pembaruan keadaan yang menimpa:** event `COSMETIC` sejenis dari
  sumber sama menggantikan yang masih menunggu (latest-wins), bukan
  antre di belakangnya.
- **Gift kecil beruntun dari pengirim sama:** tidak digabung menjadi
  tier lebih tinggi — itu mengubah nilai pembelian penonton. Yang boleh:
  pengakuan visualnya digabung ("X mengirim 5x") sementara intervensi
  mengikuti cooldown tier. **Asumsi A-16.9.**
- Perintah pemain **tidak pernah** dicoalesce antar-pemain, dan
  `COUNTER`/`VOTE` tidak pernah digabung: tiap-tiapnya keputusan individu
  yang harus diproses atau ditolak atas namanya sendiri.

## 9. Overflow dan backpressure

### 9.1 Overflow per kategori

Saat queue mencapai 500 (atau batas per kategori §6), event baru
diperlakukan menurut kategorinya — bukan FIFO membabi buta:

| Kategori event baru | Perilaku saat penuh |
|---|---|
| `SYSTEM`, `MATCH_STATE` | Selalu diterima (di luar batas 500, §5). Bila ini sampai membanjir, itu bug internal dan alarm operator, bukan penolakan |
| `GIFT` | Diterima dengan mengorbankan event menunggu berkategori terendah (`COSMETIC`, lalu `COMMUNITY`, lalu `PLAYER_COMMAND` tertua) sampai ada ruang. Bila queue isinya hanya `GIFT` dan batas gift tercapai: gift diakui visual, intervensi tidak diantrekan, dicatat `GIFT_OVERFLOW` |
| `PLAYER_COMMAND` | Mengorbankan `COSMETIC`/`COMMUNITY` menunggu. Bila tidak ada yang bisa dikorbankan, event baru ditolak `QUEUE_FULL`; perintah yang sudah menunggu tidak dibuang demi perintah baru (yang datang duluan dilayani duluan) |
| `COMMUNITY` | Ditolak `QUEUE_FULL` bila penuh; trigger chaos yang hilang karena penuh dicatat, meter tidak direset agar trigger bisa dicoba lagi sesudah ruang bebas. **Asumsi A-16.10** |
| `COSMETIC` | Selalu pertama ditolak/dikorbankan; penolakannya tidak dicatat per event, hanya penghitung agregat |

Pengorbanan (eviction) memilih event **tertua** di kategori terendah,
karena event tertua paling dekat kedaluwarsa dan konteksnya paling basi.

### 9.2 Backpressure dari Godot

- Dispatcher mengirim ke Godot dengan laju terkendali (§10) dan
  menghormati sinyal kesiapan Godot: bila buffer masuk Godot mendekati
  penuh atau frame time memburuk, Godot mengirim `FLOW_CONTROL`
  (kategori `SYSTEM`) meminta dispatcher melambat; queue menahan event
  di bridge, tempat yang memang dirancang untuk menahan.
- Bila WebSocket bridge→Godot putus: dispatcher berhenti, queue tetap
  menerima dari TikFinity sampai batasnya, TTL tetap berjalan (event
  basi tetap dibuang — menahan event basi untuk dikirim sesudah reconnect
  adalah menghidupkan kembali konteks mati). Rekoneksi dan pemulihan
  state di dokumen 17.
- **Satu gift tidak menghentikan queue:** eksekusi intervensi gift di
  Godot bersifat asinkron terhadap dispatcher. Gift yang animasinya
  panjang tidak menahan dispatch event berikutnya; batas maks 12 efek
  aktif bersamaan ditegakkan sistem efek dengan mengantre/menolak efek
  visual, bukan dengan memblokir queue event. Gift yang gagal dieksekusi
  (asset hilang, target sudah keluar) dicatat dan queue lanjut — tidak
  ada retry yang memblokir kepala antrean (no head-of-line blocking).

## 10. Processing order dan laju dispatch

- Di dalam tick dispatcher (usulan tiap 50 ms, **Asumsi A-16.11**),
  event dipilih menurut: kategori prioritas tertinggi dulu, FIFO di
  dalam kategori, dengan dua pengecualian:
  1. **Kuota anti-starvation** (Asumsi A-16.3): dari kapasitas tick,
     sisihkan porsi minimum untuk `PLAYER_COMMAND` bila ada yang
     menunggu dan belum basi. Usulan awal: tick maks 20 event, minimum
     5 di antaranya `PLAYER_COMMAND` bila tersedia.
  2. **`COUNTER` mendahului perintah lain** di dalam `PLAYER_COMMAND`,
     karena counter window hanya 5 detik; `COUNTER` yang antre di
     belakang `TROLL` biasa akan kedaluwarsa secara permainan. Di antara
     sesama `COUNTER`, FIFO.
- Event kedaluwarsa disaring tepat sebelum dispatch (§5); event yang
  basi tidak menghabiskan kapasitas tick.
- Laju tick adalah hipotesis awal yang wajib diprofiling terhadap target
  60 FPS dan event-to-screen < 500 ms. Menaikkan laju dispatch tanpa
  mengukur frame time dilarang: queue yang "cepat" dengan mengorbankan
  frame adalah kegagalan, bukan prestasi.

### Contoh urutan pemrosesan

Pada satu tick, queue berisi (urutan tiba): `COSMETIC` reaksi, `TROLL`
dari A, `GIFT` tier 2 dari B, `COUNTER` dari C (dalam window), `JOIN`
dari D, transisi fase `MATCH_STATE`, `VOTE` dari E, `COMMUNITY` trigger.

Urutan dispatch: `MATCH_STATE` (fase benar dulu) → `GIFT` B →
`COUNTER` C (mendahului perintah lain) → `TROLL` A → `JOIN` D → `VOTE` E
(FIFO sisa perintah) → `COMMUNITY` → `COSMETIC`. Bila kapasitas tick
hanya 5, tiga terakhir menunggu tick berikut, tetap dalam urutan yang
sama, selama belum kedaluwarsa.

## 11. Skenario eksplisit

### 11.1 100 gift bersamaan

100 gift tiba dalam 1 detik (mis. sesudah momen viral). Yang terjadi:
dedup ID (bila ada), cooldown tier per pengirim menyaring pengirim yang
mengulang tier sama terlalu cepat, sisanya masuk kategori `GIFT`
(maks 100 menunggu). Dispatcher tetap menyisihkan kuota
`PLAYER_COMMAND` tiap tick, jadi `COUNTER` dan `VOTE` penonton tetap
mengalir. Intervensi gift dieksekusi Godot maks 12 efek aktif bersamaan;
gift yang menunggu melewati TTL 30 detik dibuang `EXPIRED` dan dicatat
agregat — penonton melihat pengakuan visual gift-nya, tetapi tidak semua
100 intervensi bisa tampil dalam match 130 detik, dan sistem tidak
berpura-pura sebaliknya. Bila gift terus berdatangan melewati batas,
§9.1 berlaku: pengakuan visual tanpa intervensi, tercatat
`GIFT_OVERFLOW`, tidak ada crash dan tidak ada skor yang berubah.

### 11.2 50 JOIN bersamaan

50 `JOIN` tiba di fase `JOIN`: cooldown join menyaring pengirim berulang,
dedup fingerprint menyaring kiriman ganda, 50 event `PLAYER_COMMAND`
masuk queue (jauh di bawah 500). Dispatch FIFO: 24 pertama yang lolos
validasi roster mengisi arena 12 `RED` + 12 `BLUE`, 26 berikutnya
menjadi antrean peserta (dokumen 14) dengan posisi terlihat. Tidak ada
yang hilang diam-diam: setiap `JOIN` berakhir sebagai slot, antrean,
atau penolakan berkode.

### 11.3 Spam satu penonton

Satu penonton mengirim `TROLL` 100 kali dalam 10 detik: dedup
fingerprint membuang kiriman identik dalam jendela 2 detik, cooldown
prank 8 dtk membuang hampir semua sisanya, rate limit per pemain
(5 event/5 dtk) membuang kelebihannya sebelum masuk queue. Hasil akhir:
paling banyak 2 `TROLL` sah masuk queue dalam 10 detik itu, penonton
lain tidak terpengaruh sama sekali, dan spammer tidak dihukum permanen —
sesudah ia berhenti, cooldown lewat dan ia bermain normal lagi.

### 11.4 Satu target banyak prank

20 penonton men-`TROLL` target yang sama bersamaan: tiap pengirim lolos
cooldown-nya sendiri, jadi 20 perintah sah masuk queue. Queue tidak
memutuskan berapa prank boleh menimpa satu orang — itu aturan permainan
sistem prank (mis. target yang sedang kena efek tidak bisa ditimpa,
**asumsi milik dokumen prank**). Tugas queue hanya memastikan 20 perintah
itu tidak mengunci kategori lain dan `COUNTER` target, yang mendahului
perintah biasa (§10), sampai dalam window 5 detiknya. Bila sistem prank
menolak sebagian, penolakan itu berkode permainan, bukan queue.

### 11.5 Gift saat transisi fase

Gift tiba pada detik yang sama dengan transisi `TROLL_BATTLE` →
`REVENGE`: `MATCH_STATE` didispatch lebih dulu, gift sesudahnya
ditafsirkan sistem tujuan dalam fase baru. Gift tidak hilang dan tidak
mendahului kebenaran fase. Bila intervensi gift itu hanya sah di fase
lama, sistem prank menolaknya dengan kode permainan dan pengakuan visual
tetap tampil; queue tidak mengembalikan gift ke antrean untuk "dicoba
lagi" di fase berikutnya.

### 11.6 TikFinity putus saat queue berisi

Koneksi TikFinity terputus dengan 200 event menunggu: dispatcher tetap
mengirim event yang sudah diterima ke Godot selama belum kedaluwarsa —
event itu sah saat diterima dan membuangnya menghukum penonton atas
gangguan transport. Event baru tidak ada sampai reconnect. Penandaan
disconnect pemain dibekukan (dokumen 14 §9.5). Sesudah reconnect,
dedup ID/fingerprint menjaga event yang mungkin diputar ulang sumber
tidak diproses dua kali. Detail deteksi dan backoff reconnect di
dokumen 17.

## 12. Rejection: kode dan pencatatan

| Kode | Tahap | Dicatat |
|---|---|---|
| `DUPLICATE` | Dedup | Penghitung agregat per kategori |
| `COOLDOWN` | Cooldown permainan | Penghitung per jenis perintah |
| `RATE_LIMITED` | Rate limit per pemain/global | Penghitung per pemain (agregat, untuk operator) |
| `QUEUE_FULL` | Overflow | Penghitung per kategori + peringatan operator bila berkelanjutan |
| `EXPIRED` | TTL | Penghitung per kategori; lonjakan = sinyal dispatch terlalu lambat |
| `EVICTED` | Dikorbankan demi kategori lebih tinggi | Penghitung per kategori korban |
| `GIFT_COOLDOWN` / `GIFT_OVERFLOW` | Gift tidak diintervensikan | Per kejadian, karena menyangkut pembelian penonton; tanpa data pribadi berlebih |
| `INVALID_PAYLOAD` | Adapter | Per kejadian dengan alasan bentuk, tanpa menyimpan payload mentah utuh |

Penghitung agregat diekspos ke layar debug operator dan log berkala.
Queue yang sehat di LIVE ramai tetap menolak sebagian event — yang tidak
sehat adalah penolakan tanpa penghitung yang bisa dilihat host.

## 13. Internal state

```
QueueState {
  buckets: Map<Category, FIFO<InternalEvent>>   // 6 kategori
  total_waiting: int                            // di luar SYSTEM/MATCH_STATE
  dedup_ids: LRU<source_event_id>               // jendela ingatan §7
  dedup_fingerprints: Map<fingerprint, timestamp>
  cooldown_until: Map<(player_id, kind), timestamp>
  rate_windows: Map<player_id, sliding window counter>
  like_meter: int
  like_cooldown_until: timestamp
  counters: Map<rejection_code + category, int>
  flow_control: { paused: boolean, max_per_tick: int }
}
```

Semua waktu memakai jam monotonik bridge. State queue tidak persisten:
bridge restart = queue kosong, dan itu diterima sebagai perilaku yang
benar (event lama memang basi). Cooldown yang hilang karena restart
bridge adalah keterbatasan yang dicatat di dokumen 17.

## 14. Validation dan invariant

- `total_waiting <= 500` selalu; batas per kategori §6 selalu.
- Tidak ada event non-`SYSTEM`/`MATCH_STATE` yang didispatch sesudah
  `expires_at`.
- FIFO di dalam kategori tidak pernah dilanggar kecuali pengecualian
  `COUNTER` dan kuota anti-starvation yang dinyatakan.
- Event yang ditolak di tahap mana pun tidak pernah mencapai Godot.
- Satu `event_id` internal tidak pernah didispatch dua kali.

## 15. Failure modes (ringkas; matriks penuh dokumen 17)

| Kegagalan | Perilaku queue |
|---|---|
| TikFinity putus | §11.6; queue menguras yang sah, menolak yang basi |
| Godot tidak merespons / buffer penuh | Backpressure §9.2; event ditahan di bridge sampai TTL |
| Bridge crash | Queue hilang; restart mulai kosong; Godot masuk mode menunggu (dokumen 17) |
| Payload invalid membanjir | Dibuang di adapter; rate limit global melindungi tahap berikutnya |
| Jam sistem melompat | Jam monotonik membuat TTL/cooldown tidak terpengaruh |

## 16. Acceptance criteria

Dengan event simulasi/beban buatan (bukan klaim pengujian LIVE):

1. 1.000 event campuran dimasukkan sekaligus: queue tidak pernah
   melewati 500 menunggu, tidak ada `SYSTEM`/`MATCH_STATE` yang ditolak,
   dan korban eviction selalu kategori terendah tertua.
2. Event yang menunggu > 30 detik tidak pernah didispatch.
3. Skenario §11.1–§11.6 direproduksi dengan hasil persis seperti
   dinyatakan, termasuk kuota `PLAYER_COMMAND` di tengah badai gift.
4. Spam satu pemain tidak menaikkan latensi dispatch pemain lain secara
   terukur dalam uji beban yang sama.
5. Duplikat ID dan fingerprint dibuang; dua gift identik tanpa ID sumber
   tidak dibuang oleh fingerprint.
6. Contoh urutan §10 direproduksi persis.
7. Semua penolakan tercatat pada penghitung yang benar; tidak ada jalur
   buang diam-diam.
8. Dispatch tidak melanggar laju tick dan menghormati `FLOW_CONTROL`
   dalam satu tick sesudah sinyal diterima.

## 17. Pertanyaan terbuka untuk Sean

1. Cooldown gift tier: per pengirim (Asumsi A-16.6), per target, atau
   global?
2. Gift yang tidak kebagian intervensi karena overflow/TTL: cukup
   pengakuan visual, atau Sean ingin kompensasi tontonan lain?
3. Kuota anti-starvation `PLAYER_COMMAND` (Asumsi A-16.3) diterima,
   meskipun berarti gift kadang menunggu di belakang perintah gratis?
4. Like selama cooldown 60 detik dibuang (Asumsi A-16.7) atau tetap
   dihitung ke meter berikutnya?
