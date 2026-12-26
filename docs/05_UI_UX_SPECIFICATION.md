# 05 — UI/UX SPECIFICATION — TROLL WARS

> Nilai kanonis bersumber dari `CANONICAL-CONSTANTS.md`. Konflik berarti
> dokumen ini yang salah. Ukuran piksel di dokumen ini adalah spesifikasi
> desain pada canvas 1080x1920; keterbacaan aktual di smartphone wajib
> diuji pada siaran nyata dan tidak diklaim sudah teruji.

## 1. Purpose dan prinsip UX

UI TROLL WARS harus membuat penonton yang baru masuk di tengah ronde
memahami dalam ±5 detik: fase apa ini, berapa lama lagi, siapa melawan
siapa, tim mana unggul, dan perintah apa yang dapat ia ketik sekarang.

Prinsip:

1. **Satu prompt utama per momen.** Perintah yang paling relevan
   (`JOIN`, `TROLL`, `COUNTER`, `REVENGE`) tampil besar; perintah lain
   lebih kecil.
2. **Nama selalu menyertai akibat.** Notifikasi menyebut pengirim, target,
   dan akibat dalam satu kalimat pendek.
3. **Arena adalah bintang.** UI membingkai arena, tidak menutupinya.
   Maksimum 24 avatar harus tetap terlihat.
4. **Jujur terhadap state.** Timer, meter, antrean, dan status koneksi
   menampilkan keadaan sebenarnya dari `MatchClock`/state sistem.
5. **Terbaca di smartphone.** Teks penting tidak bergantung pada detail
   kecil; penonton portrait adalah audiens utama (**Asumsi** audiens `01`).

## 2. Canvas, scaling, safe area

| Aspek | Spesifikasi |
|---|---|
| Resolusi desain | 1080x1920, portrait 9:16 |
| Godot stretch | Mode `canvas_items`, aspect `keep` (kanonis) |
| Renderer | Compatibility (Godot 4.4) |
| Safe area | Margin desain minimum 48 px kiri/kanan, 64 px atas, 96 px bawah pada canvas 1080x1920 (**Asumsi/Tuning** untuk overlay TikTok LIVE; wajib diverifikasi pada tampilan LIVE aktual karena overlay platform dapat berubah) |
| Area kritis | Tidak ada teks/perintah penting di zona yang kemungkinan tertutup UI TikTok (bawah untuk komentar, kanan untuk tombol aksi). Zona pastinya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` pada aplikasi TikTok aktual |
| Skala | Semua ukuran relatif terhadap canvas 1080x1920; aspect `keep` mencegah distorsi, letterbox tidak boleh memotong prompt utama |

Konsekuensi aspect `keep`: pada jendela yang tidak persis 9:16, game
tetap utuh dengan ruang kosong di sisi; OBS/TikTok LIVE Studio diatur
menangkap area 1080x1920 agar siaran penuh portrait.

## 3. Hierarchy visual

Urutan kepentingan visual, dari paling dominan:

1. Arena dan avatar pemain aktif (tengah layar).
2. Prompt perintah kontekstual + timer fase.
3. Notifikasi kejadian penting (prank, gift, revenge, chaos).
4. Skor tim RED vs BLUE dan Rivalry Indicator sorotan.
5. Meter (like/chaos/team) dan leaderboard ringkas.
6. Status koneksi dan informasi pendukung.

Tidak ada dua elemen tingkat 1–3 yang berebut perhatian penuh pada saat
yang sama: notifikasi besar bersifat sementara, lalu mengecil ke riwayat.

## 4. Tipografi dan ukuran teks minimum

Font: sans-serif tebal, ramah, terbaca jarak jauh; satu keluarga font
utama dengan bobot regular/bold/extra-bold. Nama font spesifik dipilih
saat implementasi berdasarkan lisensi; dokumen ini tidak mengasumsikan
font tertentu tersedia. Font wajib mendukung karakter username umum dan
Bahasa Indonesia.

Ukuran minimum pada canvas 1080x1920 (**spesifikasi desain, wajib uji
smartphone**):

| Elemen | Ukuran minimum | Catatan |
|---|---:|---|
| Prompt perintah utama (`JOIN`/`COUNTER`) | 72 px | Terbesar di layar sesudah judul fase |
| Judul fase / pengumuman besar | 64 px | CHALLENGE, COMMUNITY CHAOS, pemenang |
| Timer fase | 56 px | Angka tabular agar tidak bergeser |
| Username avatar | 34 px | Dengan outline/shadow; tidak ikut skala prank |
| Skor tim | 48 px | RED dan BLUE setara ukuran |
| Notifikasi prank/gift | 40 px | Satu-dua baris maksimum |
| Leaderboard | 32 px | Nama + skor; peringkat teratas lebih besar |
| Label meter/status | 28 px | Batas bawah teks fungsional |
| Teks dekoratif | Boleh <28 px | Tidak boleh membawa informasi penting |

Aturan: username panjang dipotong dengan elipsis pada label avatar tetapi
nama lengkap tampil pada kartu sorotan/notifikasi bila ruang cukup.
Teks tidak boleh mengecil otomatis di bawah minimum; potong/ringkas isinya.

## 5. Warna RED/BLUE, kontras, aksesibilitas

| Peran | Arah warna | Aturan |
|---|---|---|
| Tim RED | Merah cerah hangat | Selalu dipasangkan label teks "RED", bukan warna saja |
| Tim BLUE | Biru cerah | Selalu dipasangkan label teks "BLUE" |
| Latar arena | Gelap/netral kontras | Avatar dan label menonjol |
| Teks utama | Putih/terang dengan outline gelap | Terbaca di atas arena ramai |
| Aksen chaos/gift | Kuning/emas | Dipakai hemat untuk momen penting |
| Peringatan/koneksi putus | Oranye/merah + ikon + teks | Tidak hanya warna |

- Kontras teks penting terhadap latarnya ditargetkan setara pedoman
  keterbacaan umum (rasio tinggi); nilai terukur final diverifikasi saat
  implementasi dengan alat pemeriksa kontras. Klaim kepatuhan standar
  tertentu tidak dibuat di dokumen ini.
- RED vs BLUE tidak menjadi satu-satunya pembeda: posisi sisi, label teks,
  dan ikon/bentuk penanda tim membedakan keduanya bagi penonton dengan
  kesulitan membedakan warna.
- Kedipan FINAL_CHAOS dibatasi frekuensi dan intensitas; tidak ada strobo
  cepat. Animasi besar dapat dikurangi lewat config host (**Asumsi**
  opsi aksesibilitas).

## 6. Animasi dan respons event/fase

- Transisi fase: banner fase masuk singkat (±0,5 detik), prompt perintah
  berganti, warna aksen timer menyesuaikan fase. Tidak menutupi arena
  lebih dari sesaat.
- Event prank: notifikasi meluncur masuk, avatar target berdenyut/penanda
  target, lalu notifikasi mengecil. Counter window: cincin hitung mundur
  5 detik pada kartu korban + prompt `COUNTER` berkedip terkendali.
- Gift: notifikasi gift lebih meriah menurut tier; tier 4 mendapat
  pengumuman layar yang lebih besar tetapi tetap tidak menutupi hasil.
- Meter penuh: meter berdenyut sekali dan pengumuman chaos; bukan kedipan
  terus-menerus.
- RESULT: animasi podium/leaderboard masuk berurutan; pemenang pribadi
  disorot sebelum kemenangan tim.
- Semua animasi UI tidak mengubah aturan: timer tetap dari `MatchClock`
  tunggal, bukan dari animasi.

Respons per fase (prompt utama):

| Fase/state | Prompt utama | Sorotan UI |
|---|---|---|
| IDLE/CHALLENGE | `JOIN` | Tantangan, rival lama, hitung mundur |
| JOIN | `JOIN` / `RED` / `BLUE` | Penghitung pemain terisi |
| MATCH (TROLL_BATTLE) | `TROLL`, kontekstual `COUNTER` | Rivalry, skor tim, timer |
| REVENGE | `REVENGE`, kontekstual `COUNTER` | Korban berhak, Revenge Countdown |
| FINAL_CHAOS | `VOTE <username>` + gift chaos | Meter chaos, timer akhir |
| RESULT | `JOIN` ronde berikut | Pemenang, leaderboard |
| RECONNECTING | Status koneksi | Arena dibekukan/jeda terlihat |
| ERROR | Pesan host | Instruksi pemulihan host |

## 7. Layout keseluruhan (diagram ASCII)

Canvas 1080x1920. Proporsi kasar, bukan ukuran piksel final tiap komponen.

```text
+--------------------------------------------------+
| [Status Koneksi]   FASE: MATCH    [Timer 0:32]   |  <- header ±8%
|        RED  128        VS        BLUE  121       |  <- Team Score ±6%
+--------------------------------------------------+
|  Like Meter [██████----] 320/500                 |  <- meter ±4%
|                                                  |
|   RED side                 BLUE side             |
|   [avatar+nama]  ⚔ rival   [avatar+nama]         |
|   [avatar+nama]            [avatar+nama]         |
|   [avatar+nama]   ARENA    [avatar+nama]         |  <- Main Arena ±48%
|   [avatar+nama]            [avatar+nama]         |
|   [avatar+nama]            [avatar+nama]         |
|                                                  |
|  Rivalry Indicator: @sari ⚔ @bimo  2-1           |  <- ±5%
|  [Gift/Prank Notification: @rina -> @bimo!]      |  <- notifikasi ±7%
|  Leaderboard ringkas: 1 @sari  2 @bimo  3 @joko  |  <- ±6%
|                                                  |
|        >>> Ketik TROLL untuk menjahili! <<<      |  <- prompt ±8%
|        COUNTER! (3)  bila window aktif           |
+--------------------------------------------------+
   zona bawah aman dari overlay komentar TikTok
```

Layout per fase berubah sorotan, bukan kerangka: header, skor tim, arena,
dan prompt selalu di tempat yang sama agar penonton belajar posisi sekali.

## 8. Spesifikasi 13 komponen

Setiap komponen: posisi, ukuran relatif, hierarki, isi, state, animasi,
tampil/sembunyi. Ukuran relatif terhadap canvas 1080x1920.

### 8.1 Main Arena

- Posisi/ukuran: tengah, ±100% lebar aman × ±48% tinggi.
- Hierarki: tertinggi; avatar 24 pemain dalam dua sisi RED/BLUE.
- Isi: avatar, label username, penanda tim, efek prank, penanda target/
  counter window.
- State: kosong (ajakan join), terisi sebagian, penuh 24, chaos global,
  jeda/reconnecting (redup + status).
- Animasi: avatar masuk melompat, prank di tempat, sorotan rival.
- Tampil: selalu, termasuk IDLE sebagai panggung pemanggil.

### 8.2 Player Cards

- Posisi/ukuran: kartu sorotan di bawah arena atau melayang dekat avatar
  terpilih; ±90% lebar × ±10% tinggi saat tampil.
- Hierarki: menengah-tinggi saat pemain disorot (baru join, korban,
  revenge ready, pemenang).
- Isi: username lengkap, tim, rival, skor komponen ringkas, status efek,
  hak revenge/counter window.
- State: normal, affected, counter window, revenge ready, finished.
- Animasi: meluncur masuk, cincin hitung mundur counter.
- Tampil/sembunyi: kontekstual; tidak semua 24 kartu tampil bersamaan.

### 8.3 Rivalry Indicator

- Posisi/ukuran: strip di bawah arena, ±95% lebar × ±5% tinggi.
- Hierarki: tinggi; inilah janji Personal Rivalry.
- Isi: pasangan rival tersorot "@sari ⚔ @bimo", skor rivalitas sesi,
  prank/counter terakhir; bergilir menampilkan pasangan terpanas.
- State: pasangan aktif, menunggu lawan, rival keluar/dipasangkan ulang.
- Animasi: denyut saat prank/counter/revenge pasangan itu terjadi.
- Tampil: MATCH/REVENGE/FINAL_CHAOS; ringkas di CHALLENGE untuk rival lama.

### 8.4 Team Score

- Posisi/ukuran: header bawah judul fase, ±95% lebar × ±6% tinggi.
- Hierarki: tinggi; RED kiri, BLUE kanan, konsisten dengan sisi arena.
- Isi: label RED/BLUE, skor tim, jumlah pemain aktif per tim.
- State: seri, unggul, tim kosong.
- Animasi: angka menghitung naik, sisi unggul berdenyut halus.
- Tampil: selalu sejak JOIN; di IDLE menampilkan skor sesi terakhir.

### 8.5 Like Meter

- Posisi/ukuran: strip di bawah Team Score, ±90% lebar × ±4% tinggi.
- Hierarki: menengah; naik kepentingannya saat mendekati 500.
- Isi: bar kemajuan, angka `x/500`, label "Community Chaos", cooldown
  60 detik sesudah trigger.
- State: mengisi, hampir penuh, terpicu, cooldown.
- Animasi: bar bergerak halus, denyut saat penuh, pengumuman chaos.
- Tampil: fase pertarungan; ringkas/kosmetik di fase lain.

### 8.6 Gift Notification

- Posisi/ukuran: area notifikasi di atas prompt, ±95% lebar × ±7% tinggi;
  tier 4 dapat memakai pengumuman tengah sementara.
- Hierarki: tinggi sesaat, lalu turun ke riwayat.
- Isi: pengirim, tier/prank, target, status (dieksekusi/antre/terima kasih
  untuk unknown/unmapped).
- State: antre, dieksekusi, unknown/unmapped diakui.
- Animasi: masuk meriah menurut tier; tidak menutupi prompt counter korban.
- Tampil/sembunyi: per kejadian, antrean notifikasi dibatasi agar tidak
  menumpuk menutupi arena.

### 8.7 Prank Notification

- Posisi/ukuran: berbagi area notifikasi dengan gift, ±95% × ±7%.
- Hierarki: tinggi sesaat.
- Isi: "@pengirim menjahili @target: Kepala Raksasa!" + petunjuk counter
  bagi korban.
- State: mengenai, di-counter, ditolak cooldown/perlindungan target
  (ditampilkan ringkas hanya untuk yang relevan).
- Animasi: ikon prank + teks meluncur; penanda pada avatar target.
- Tampil/sembunyi: per kejadian; prank global memakai pengumuman chaos.

### 8.8 Revenge Countdown

- Posisi/ukuran: menyatu header timer fase REVENGE + sorotan kartu korban;
  strip ±90% × ±5%.
- Hierarki: tertinggi selama fase REVENGE.
- Isi: sisa fase REVENGE 30 detik, daftar/rotasi pemain berhak revenge,
  prompt `REVENGE`.
- State: menunggu revenge, revenge dieksekusi, hak habis.
- Animasi: hitung mundur jelas; sorotan berpindah ke penuntut berikutnya.
- Tampil: hanya fase REVENGE (dan pratinjau singkat akhir MATCH).

### 8.9 Match Timer

- Posisi/ukuran: header kanan/tengah, angka 56 px minimum.
- Hierarki: tinggi; selalu terlihat.
- Isi: sisa waktu fase dari `MatchClock`, nama fase.
- State: normal, 5 detik terakhir (aksen peringatan terkendali), jeda,
  state tanpa durasi (IDLE/ERROR menampilkan status, bukan angka palsu).
- Animasi: angka tabular; denyut halus di detik terakhir.
- Tampil: selalu.

### 8.10 Leaderboard

- Posisi/ukuran: strip ringkas bawah arena ±95% × ±6% selama ronde;
  layar penuh pada RESULT.
- Hierarki: menengah selama ronde, tertinggi di RESULT.
- Isi: peringkat pribadi teratas, skor, tim; di RESULT rincian komponen
  30/30/25/15 untuk pemenang.
- State: sementara (berjalan), final (beku di RESULT).
- Animasi: perubahan peringkat bergeser halus, tidak berkedip tiap event.
- Tampil: ringkas MATCH–FINAL_CHAOS, penuh RESULT, sesi di IDLE.

### 8.11 Result Screen

- Posisi/ukuran: mengambil alih arena, ±100% × ±70% area tengah-bawah.
- Hierarki: tertinggi selama RESULT 10 detik.
- Isi: pemenang pribadi besar, pemenang tim, leaderboard final, rivalitas
  terpanas, prompt join ronde berikut. Seri/kosong dinyatakan jujur.
- State: pemenang jelas, seri bersama, ronde batal (tanpa pemenang).
- Animasi: podium/konfeti terkendali, nama pemenang masuk terakhir
  sebagai klimaks singkat dalam 10 detik.
- Tampil: hanya RESULT; tidak ditimpa gift/prank.

### 8.12 Next Match Screen

- Posisi/ukuran: menyatu CHALLENGE ronde berikut, ±100% × ±60%.
- Hierarki: tinggi di antara ronde.
- Isi: tantangan berikutnya, rivalitas belum selesai ("@bimo unggul 2–1
  atas @sari"), prompt `JOIN`, hitung mundur CHALLENGE 15 detik.
- State: memanggil pemain lama, memanggil pemain baru, menunggu lawan.
- Animasi: kartu tantangan masuk, avatar pemenang sebelumnya melambai.
- Tampil: CHALLENGE; versi ringkas di IDLE.

### 8.13 Connection Status

- Posisi/ukuran: pojok header, kecil ±20% × ±3%, membesar saat bermasalah.
- Hierarki: rendah saat sehat, tinggi saat putus.
- Isi: terhubung/menghubungkan/terputus, state RECONNECTING/ERROR,
  pesan host bila perlu tindakan.
- State: sehat, connecting, reconnecting, error.
- Animasi: ikon berputar saat connecting; tidak berkedip agresif.
- Tampil: selalu ringkas; penjelasan besar hanya saat putus/error.

## 9. Inputs, outputs, state, validation, failure (sistem UI)

- **Purpose:** menampilkan state permainan secara jujur dan memandu
  perintah berikutnya.
- **Responsibilities:** layout, prompt kontekstual, notifikasi, meter,
  leaderboard, status koneksi.
- **Inputs:** `state_changed` + sisa timer `MatchClock`, pemain/tim/rival,
  prank/gift/counter/revenge event, skor, meter, status koneksi.
- **Outputs:** tampilan siaran; tidak ada keputusan gameplay dari UI.
- **Internal state:** antrean notifikasi tampilan, pasangan rival tersorot,
  animasi berjalan. State aturan tidak disimpan di UI.
- **Validation:** teks minimum, safe area, username dipotong aman,
  notifikasi tidak menutupi prompt counter.
- **Failure cases:** data pemain belum tiba → tampilkan keadaan kosong
  yang jujur; koneksi putus → Connection Status + jeda terlihat; username
  sangat panjang → potong label, nama lengkap di kartu sorotan.
- **Edge cases:** 24 avatar + chaos global + notifikasi tier 4 bersamaan
  → prioritas hierarchy §3 menentukan yang mengecil; RESULT tidak ditimpa.
- **Acceptance criteria:** §10.

## 10. Acceptance criteria

- [ ] Canvas 1080x1920, stretch `canvas_items`, aspect `keep`, safe area
      diterapkan dan zona overlay platform diverifikasi eksperimental.
- [ ] Penonton baru dapat menyebut fase, sisa waktu, tim unggul, dan
      perintah yang berlaku dari satu tangkapan layar tiap fase.
- [ ] Ke-13 komponen §8.1–§8.13 dispesifikasikan posisi, ukuran relatif,
      hierarki, isi, state, animasi, tampil/sembunyi.
- [ ] Teks fungsional tidak di bawah minimum §4 pada canvas desain.
- [ ] RED/BLUE dibedakan label dan posisi, bukan warna saja.
- [ ] Diagram ASCII layout sesuai hierarchy dan safe area.
- [ ] Timer UI berasal dari `MatchClock` tunggal.
