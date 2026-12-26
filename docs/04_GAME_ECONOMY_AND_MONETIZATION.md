# 04 — GAME ECONOMY AND MONETIZATION — TROLL WARS

> Nilai kanonis bersumber dari `CANONICAL-CONSTANTS.md`. Konflik berarti
> dokumen ini yang salah. Gift ID, nama gift aktual, dan harga gift:
> `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Dokumen ini tidak
> mengarang satu pun gift ID atau harga.

## 1. Prinsip ekonomi (tidak boleh dilanggar)

1. **Gift membeli intervensi komedi, BUKAN kemenangan.**
2. **Join gratis.** Tidak ada tiket, koin, atau gift wajib untuk bermain.
3. **Gift tidak otomatis menentukan pemenang.** Gift menambah **0%** skor
   kemenangan. Skor hanya Challenge 30%, Voting 30%, Counter 25%,
   Activity 15%.
4. **Non-gifter bisa menang**, termasuk melawan pemain yang menerima
   banyak gift, lewat challenge, voting, counter, dan activity.
5. **Korban intervensi gift tetap punya jawaban**: counter window 5 detik
   untuk prank terarah dan hak revenge 1x/fase.
6. **Gift selalu diakui.** Gift yang sah tidak boleh hilang diam-diam
   karena antrean, transisi fase, atau gift tidak dikenal.
7. **Tidak ada tekanan gelap (dark pattern):** tidak ada hitung mundur
   palsu untuk memaksa gift, tidak ada ancaman kalah bila tidak gift,
   tidak ada harga tersembunyi di dalam game. Harga gift adalah urusan
   platform TikTok dan tidak ditampilkan sebagai janji hasil.

Alasan desain: gift yang membeli kemenangan menghancurkan kepercayaan
non-gifter, yang merupakan mayoritas penonton dan sumber voting/activity.
Gift yang membeli momen lucu dan pengakuan memberi gifter nilai nyata
tanpa merusak pertandingan.

## 2. Gift tier kanonis

| Tier | Nama | Cooldown kanonis | Karakter intervensi |
|---:|---|---:|---|
| 1 | Small Prank | 5 detik | Kecil, cepat, sering; prank ringan satu target |
| 2 | Transformation | 10 detik | Transformasi avatar yang menonjol |
| 3 | Major Sabotage | 20 detik | Sabotase besar target/area |
| 4 | Ultimate Chaos | 45 detik | Kekacauan terbesar, paling jarang, dapat global |

Cooldown tier adalah jeda minimum eksekusi intervensi tier tersebut.
**Asumsi penerapan baseline:** cooldown berlaku per pengirim per tier,
ditambah pagar global untuk tier 4 agar Ultimate Chaos tidak beruntun
dari banyak pengirim. Penerapan persisnya adalah config yang wajib diuji
terhadap banjir gift nyata; nilai detiknya kanonis.

## 3. Spesifikasi tiap tier

Pemetaan prank ke tier di bawah adalah **usulan config** yang konsisten
dengan katalog `02` §5. Gift aktual mana yang masuk tier mana adalah
`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

### 3.1 Tier 1 — Small Prank (cooldown 5 detik)

| Aspek | Spesifikasi |
|---|---|
| Mapping | Gift terpetakan tier 1 → satu prank ringan: `FUNNY_FACE`, `GIANT_HEAD`, `TINY_BODY`, `SILLY_DANCE` tunggal, `SLIPPERY_FLOOR` tunggal |
| Trigger | Gift event sah terpetakan tier 1 pada fase pertarungan |
| Target | `target_mode`: rival pengirim bila pengirim pemain aktif; pemain yang didukung/ditunjuk config; atau target sah acak berbobot keadilan bila pengirim penonton |
| Priority | Queue GIFT; priority efek 20–35 |
| Cooldown | 5 detik per pengirim per tier |
| Duration | Durasi prank katalog, umumnya 5–7 detik (tuning) |
| Stacking | Mengikuti konflik katalog; tidak menumpuk prank sama pada target sama |
| Queue | Antre singkat bila efek aktif penuh; TTL queue 30 detik |
| Duplicate | `event_id` sama diproses sekali |
| Cost config | `tier: 1`, daftar gift terpetakan kosong sampai data aktual ada |
| Fallback | Target tidak sah → target sah lain; tidak ada target → notifikasi pendukung + antre ronde berikut |

### 3.2 Tier 2 — Transformation (cooldown 10 detik)

| Aspek | Spesifikasi |
|---|---|
| Mapping | `CLOWN_TRANSFORM`, `STICKY_NET`, `WIND_BLAST` tunggal, `TOMATO_RAIN` tunggal |
| Trigger | Gift event sah terpetakan tier 2 |
| Target | Pemain tunggal menurut `target_mode` |
| Priority | Queue GIFT; priority efek 45–60 |
| Cooldown | 10 detik per pengirim per tier |
| Duration | 5–10 detik menurut prank (tuning) |
| Stacking | Transformasi tidak menumpuk kostum; perbarui durasi terbatas |
| Queue | Di atas tier 1 dalam antrean gift bila tiba bersamaan (lihat §5) |
| Duplicate | Dedupe `event_id`; streak gift ditangani §7 |
| Cost config | `tier: 2`; gift aktual `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| Fallback | Target dilindungi anti target berulang → alihkan target sah atau tunda singkat dengan notifikasi |

### 3.3 Tier 3 — Major Sabotage (cooldown 20 detik)

| Aspek | Spesifikasi |
|---|---|
| Mapping | `FOAM_EXPLOSION`, `GRAVITY_FLIP` tunggal, `REVERSE_CONTROL`, `SLIPPERY_FLOOR` area tim, `WIND_BLAST` tim |
| Trigger | Gift event sah terpetakan tier 3 |
| Target | Pemain tunggal atau area/tim menurut mapping |
| Priority | Queue GIFT; priority efek 60–70 |
| Cooldown | 20 detik per pengirim per tier |
| Duration | 6–7 detik menurut prank (tuning) |
| Stacking | Kelompok konflik `PHYSICS`/`MOVEMENT` satu pemenang |
| Queue | Prioritas di atas tier 1–2; tetap di bawah SYSTEM/MATCH_STATE |
| Duplicate | Dedupe; gift beruntun tidak memperpanjang sabotase tanpa batas |
| Cost config | `tier: 3`; gift aktual unverified |
| Fallback | Area/tim kosong → target tunggal sah; tidak ada pemain → notifikasi + antre |

### 3.4 Tier 4 — Ultimate Chaos (cooldown 45 detik)

| Aspek | Spesifikasi |
|---|---|
| Mapping | `TOMATO_RAIN` global, `GRAVITY_FLIP` global, `SILLY_DANCE` global, kombinasi chaos FINAL_CHAOS |
| Trigger | Gift event sah terpetakan tier 4; paling berdampak di FINAL_CHAOS |
| Target | Global/kedua tim secara adil; tidak menarget satu korban tanpa jawaban |
| Priority | Queue GIFT tertinggi di antara gift; priority efek 75–85 |
| Cooldown | 45 detik; pagar global chaos agar tidak beruntun |
| Duration | 6–10 detik menurut prank (tuning); tidak menutupi RESULT |
| Stacking | Satu chaos global sejenis pada satu waktu; menggantikan efek kosmetik rendah |
| Queue | Gift tier 4 berikutnya mengantre dengan notifikasi posisi/jeda |
| Duplicate | Dedupe ketat; streak tidak menggandakan chaos |
| Cost config | `tier: 4`; gift aktual unverified |
| Fallback | Fase tidak mengizinkan (RESULT) → pengakuan besar + antre intervensi ronde berikut |

## 4. Skema config konseptual

Skema berikut adalah bentuk konseptual. Nilai gift aktual sengaja kosong/
placeholder sampai eksperimen TikFinity menghasilkan data nyata.

```json
{
  "gift_mapping": {
    "version": "conceptual-1",
    "tiers": {
      "1": { "name": "Small Prank", "cooldown_ms": 5000,
             "prank_pool": ["FUNNY_FACE", "GIANT_HEAD", "TINY_BODY"],
             "gift_keys": [] },
      "2": { "name": "Transformation", "cooldown_ms": 10000,
             "prank_pool": ["CLOWN_TRANSFORM", "STICKY_NET"],
             "gift_keys": [] },
      "3": { "name": "Major Sabotage", "cooldown_ms": 20000,
             "prank_pool": ["FOAM_EXPLOSION", "GRAVITY_FLIP", "REVERSE_CONTROL"],
             "gift_keys": [] },
      "4": { "name": "Ultimate Chaos", "cooldown_ms": 45000,
             "prank_pool": ["TOMATO_RAIN", "GRAVITY_FLIP", "SILLY_DANCE"],
             "gift_keys": [] }
    },
    "unknown_gift_policy": "acknowledge_and_log",
    "unmapped_gift_policy": "acknowledge_and_log"
  }
}
```

Catatan skema:

- `gift_keys` diisi hanya dari data gift aktual terverifikasi; kunci
  persisnya (ID/nama) adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Harga tidak masuk config game. Tier ditentukan pemetaan yang disetujui
  host berdasarkan data aktual, bukan tebakan harga di dokumen.
- Perubahan mapping adalah perubahan config berversi, dapat diuji tanpa
  mengubah kode prank.

## 5. Queue, stacking, dan gift bersamaan

- Queue global maks 500 event, TTL 30 detik, prioritas SYSTEM >
  MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC.
- Di dalam GIFT, urutan baseline: tier lebih tinggi lebih dulu, lalu
  waktu tiba lebih awal. **Asumsi keadilan:** gift tier rendah yang
  menunggu terlalu lama tidak boleh kelaparan selamanya; aging/antrean
  adil adalah tuning yang diuji saat banjir gift.
- Maksimum 12 efek aktif bersamaan. Kelebihan gift mengantre; pengirim
  menerima notifikasi antrean agar gift terasa diakui.
- Stacking mengikuti katalog `02` §5.13. Gift berulang ke target yang
  sama tunduk anti target berulang; sistem mengalihkan/menunda, bukan
  menindas satu pemain karena satu gifter besar.
- Gift yang melewati TTL atau fasenya berakhir tidak dieksekusi basi;
  ia diakui dan dicatat, dan bila config mengizinkan dikonversi menjadi
  intervensi ronde berikut.

Contoh: lima gift tier 4 tiba dalam 2 detik di FINAL_CHAOS. Satu Ultimate
Chaos dieksekusi; empat berikutnya mengantre dengan jeda cooldown 45
detik dan notifikasi pengirim. Karena FINAL_CHAOS hanya 15 detik,
sebagian antrean akan melewati fase; mereka diakui sebagai pendukung
chaos dan diantrekan ronde berikut sesuai config — bukan dieksekusi
menimpa RESULT dan bukan hilang diam-diam.

## 6. Target mode

`target_mode` menentukan siapa yang terkena intervensi gift:

| Mode | Arti | Kapan dipakai |
|---|---|---|
| `RIVAL_OF_SENDER` | Rival pribadi pengirim | Pengirim adalah pemain aktif |
| `SUPPORTED_PLAYER_RIVAL` | Rival dari pemain yang didukung pengirim | Pengirim penonton mendukung pemain tertentu lewat mekanisme dukungan/vote terakhir (**Asumsi**) |
| `TEAM_OPPONENT` | Pemain tim lawan dari tim yang didukung | Gift area/tim |
| `GLOBAL` | Kedua tim/global | Tier 4, Community Chaos |
| `FAIR_RANDOM` | Target sah acak dengan bobot anti target berulang | Pengirim tanpa afiliasi jelas |

Aturan target:

1. Target harus pemain aktif (kecuali GLOBAL) dan bukan pengirim sendiri
   untuk prank merugikan, kecuali prank kosmetik sukarela yang disengaja.
2. Anti target berulang selalu berlaku, termasuk untuk gift tier 4
   terarah bila suatu saat diizinkan config.
3. Target keluar sebelum eksekusi → pilih target sah berikutnya menurut
   mode yang sama; jangan membatalkan pengakuan gift.
4. UI notifikasi selalu menyebut pengirim, tier/prank, dan target agar
   penonton memahami akibat gift.

## 7. Jenis event gift yang harus dibedakan

Field mentah TikFinity untuk membedakan jenis-jenis ini adalah
`UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Bridge menormalisasi
menjadi kategori berikut; game hanya menangani kategori ter-normalisasi.

| Kategori | Arti | Penanganan |
|---|---|---|
| Gift event | Satu kejadian gift sah yang selesai | Validasi, mapping tier, antre/eksekusi intervensi, catat |
| Gift streak | Rangkaian gift beruntun dari pengirim yang sama yang oleh platform dilaporkan bertahap | Jangan mengeksekusi intervensi penuh pada setiap laporan tahap; tunggu penyelesaian/agregasi sesuai aturan normalisasi, akui progres secara kosmetik |
| Gift completion | Penanda rangkaian gift selesai dengan total akhir | Eksekusi intervensi berdasarkan total/tier terpetakan sekali |
| Duplicate | `event_id` sama tiba lagi (retry/reconnect) | Buang sebagai duplikat, catat; tidak ada efek/pengakuan ganda |
| Unknown gift | Gift tidak dikenali formatnya/kuncinya tidak ada di data | Catat + akui pendukung secara umum; jangan hentikan event lain |
| Unmapped gift | Gift dikenali tetapi belum dipetakan ke tier mana pun | Catat + akui; masuk daftar tinjauan mapping host; jangan menebak tier dari nama/harga |

Prinsip: unknown/unmapped bukan kesalahan penonton. Sistem berterima
kasih, mencatat untuk perbaikan mapping, dan melanjutkan permainan.

## 8. Contoh alur gift valid langkah demi langkah

Skenario: fase MATCH, `@rina` (penonton) mengirim gift yang — sesudah
data aktual terverifikasi kelak — terpetakan tier 2. Contoh ini tidak
menyebut gift ID/harga karena keduanya unverified.

1. **Terima event mentah** di bridge dari TikFinity. Payload mentah
   disimpan sebagai fixture/log sesuai kebijakan logging, tidak diteruskan
   mentah ke Godot.
2. **Validasi `event_id`:** belum pernah diproses → lanjut. Bila sudah,
   berhenti sebagai duplicate dan catat.
3. **Validasi pengirim:** identitas pengirim ter-normalisasi menjadi
   `player_id`/penonton `@rina`; bila identitas kosong, gift dicatat
   sebagai tidak valid dan event lain tetap berjalan.
4. **Normalisasi:** event menjadi gift ter-normalisasi berisi pengirim,
   kunci gift ter-normalisasi, kategori (event/streak/completion),
   timestamp, dan `event_id`. Nama field mentah tidak diasumsikan.
5. **Mapping:** kunci gift dicari di config. Ditemukan tier 2
   Transformation → pilih prank dari pool tier 2, mis. `CLOWN_TRANSFORM`.
   Bila tidak ditemukan → jalur unknown/unmapped §7.
6. **Periksa fase dan cooldown:** fase MATCH mengizinkan; cooldown tier 2
   pengirim (10 detik) sudah lewat; anti target berulang memeriksa calon
   target.
7. **Tentukan `target_mode`:** `@rina` bukan pemain aktif dan terakhir
   mendukung `@sari`, sehingga mode `SUPPORTED_PLAYER_RIVAL` menarget
   rival `@sari`, yaitu `@bimo`. (**Asumsi** mekanisme dukungan §6.)
8. **Priority queue:** event masuk queue GIFT di bawah SYSTEM/MATCH_STATE;
   bila efek aktif <12 dan tidak ada konflik, segera dieksekusi; bila
   penuh, mengantre dengan notifikasi.
9. **Kirim ke Godot:** bridge mengirim event bersih lewat
   `ws://127.0.0.1:8765`, `protocol_version "1.0"`. Godot menjalankan
   `CLOWN_TRANSFORM` pada `@bimo`, menampilkan notifikasi
   "@rina mengubah @bimo jadi badut!", dan membuka counter window 5 detik
   bagi `@bimo`.
10. **Catat:** log gift berisi `event_id`, pengirim, tier, prank, target,
    hasil (executed/queued/rejected+alasan), dan waktu. Skor kemenangan
    tidak berubah oleh gift ini.
11. **Hasil interaksi:** `@bimo` mengetik `COUNTER` tepat waktu → kostum
    lepas, `@bimo` mendapat skor Counter. Gift `@rina` tetap menghasilkan
    momen dan pengakuan, tetapi tidak membeli kekalahan `@bimo`.

Jalur unknown gift: langkah 5 gagal menemukan mapping → sistem
menampilkan terima kasih umum ("Terima kasih gift-nya, @rina!"),
mencatat kunci gift untuk tinjauan mapping, dan melanjutkan ke event
berikutnya tanpa menghentikan antrean.

## 9. Monetisasi tanpa pay-to-win

### 9.1 Yang dijual gift

- Momen visual besar dan bervariasi (tier 1–4).
- Pengakuan publik nama pengirim di notifikasi dan leaderboard pendukung.
- Pengaruh dramatis pada situasi (transformasi, sabotase, chaos).
- Eskalasi: gift berulang membuka variasi/chaos lebih besar dalam batas
  cooldown dan anti-penindasan.

### 9.2 Yang tidak dijual gift

- Skor kemenangan, posisi leaderboard pemain, hak revenge tambahan,
  penghapusan hak counter orang lain, slot arena, atau kemenangan tim.
- Kekebalan dari prank/counter.
- Targeting tanpa batas ke satu pemain.

### 9.3 Insentif gift berulang yang sehat

- Variasi prank pool per tier agar gift kedua tidak identik membosankan.
- Notifikasi pendukung sesi (bukan peringkat kekuasaan atas hasil).
- Momen FINAL_CHAOS sebagai panggung tier 4, tanpa menjanjikan hasil.
- Rivalitas berkelanjutan: gifter mendukung pemain/rival favoritnya
  ronde demi ronde.

### 9.4 Metrik yang diawasi (usulan analitik)

Gift per ronde, gift berulang per pengirim, rasio pemenang non-gifter,
partisipasi join sesudah gift besar, dan keluhan pay-to-win di komentar.
Target numerik tidak diklaim sebelum data LIVE pertama; metrik ini adalah
**Asumsi** kerangka evaluasi.

## 10. Sistem: inputs, outputs, state, validation, failure

- **Purpose:** mengubah gift menjadi intervensi komedi yang adil dan diakui.
- **Responsibilities:** mapping tier, cooldown, target mode, queue gift,
  pengakuan, pencatatan, unknown/unmapped handling.
- **Inputs:** gift ter-normalisasi dari bridge, fase/state, pemain aktif,
  riwayat target, config mapping.
- **Outputs:** prank request ke Prank System, notifikasi gift, log gift,
  daftar unmapped untuk host.
- **Internal state:**

```text
GiftEconomyState {
  last_gift_by_sender_tier: Map<(player_id,tier), int>,
  last_global_chaos_ms: int,
  processed_event_ids: Set<String>,       # dedupe, dibatasi retensi
  pending_gift_queue: PriorityQueue,
  unmapped_gift_keys: Map<String,int>     # untuk tinjauan host
}
```

- **Validation:** `event_id` unik, pengirim sah, kategori gift jelas,
  mapping ada, fase mengizinkan, cooldown lewat, target sah, efek <12
  atau antre.
- **Failure cases:** mapping kosong (semua gift unknown/unmapped sampai
  data aktual ada) → game tetap berjalan dengan prank chat/counter/
  revenge/community; gift diakui dan dicatat. Bridge putus → gift antre
  TTL/dedupe, tidak eksekusi ganda saat pulih.
- **Edge cases:** gift saat transisi fase, gift streak panjang, gift ke
  target yang baru keluar, banjir tier 4, gift dari pemain ke rivalnya
  yang sedang dilindungi anti target berulang.
- **Acceptance criteria:** §11.

## 11. Acceptance criteria

- [ ] Empat tier dan cooldown 5/10/20/45 detik sesuai kanonis.
- [ ] Tidak ada gift ID, nama gift aktual, atau harga yang dikarang;
      semuanya dilabeli `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- [ ] Gift menambah 0% skor kemenangan; non-gifter dapat menang.
- [ ] Alur gift valid §8 berjalan langkah demi langkah termasuk dedupe,
      mapping, cooldown, target_mode, queue, kirim ke Godot, pencatatan.
- [ ] Unknown/unmapped gift diakui dan dicatat tanpa menghentikan event lain.
- [ ] Streak/completion tidak menggandakan intervensi.
- [ ] Banjir gift bersamaan tunduk queue 500/TTL 30 detik dan batas 12 efek.
