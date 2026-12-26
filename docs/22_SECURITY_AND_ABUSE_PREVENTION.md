# 22 — SECURITY AND ABUSE PREVENTION

> Acuan nilai: `CANONICAL-CONSTANTS.md`. TikFinity `ws://127.0.0.1:21213/` COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; payload `{event, data}`, field di dalam `data` `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; bridge → Godot `ws://127.0.0.1:8765`, `protocol_version` `"1.0"`; queue maks 500 TTL 30 detik, prioritas `SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC`; cooldown: join 5 dtk/pemain, prank 8 dtk/pengirim, counter window 5 dtk, revenge 1x/fase/pemain, gift tier 5/10/20/45 dtk; pemain aktif maks 24, efek aktif maks 12.

## 1. Model ancaman ringkas

TROLL WARS berjalan lokal di PC Windows Sean, tetapi inputnya berasal dari publik: siapa pun di LIVE bisa mengirim chat, JOIN, VOTE, dan gift. Anggap semua input penonton tidak tepercaya. Ancaman utama:

1. Input jahat/rusak menjatuhkan bridge atau Godot di tengah LIVE.
2. Spam membanjiri queue sehingga event sah kedaluwarsa (TTL 30 detik).
3. Username/teks tampil mengandung karakter kontrol, tautan, atau kata kasar yang tampil di layar siaran.
4. Satu penonton menargetkan satu korban terus-menerus (harassment lewat prank/revenge).
5. Data pribadi penonton bocor lewat log, fixture, atau repo.
6. Proses lain di jaringan lokal menyamar jadi Godot/bridge.

Yang bukan tujuan MVP: autentikasi penonton, enkripsi ujung-ke-ujung, anti-cheat. Gift membeli intervensi komedi, bukan kemenangan, jadi insentif curang ekonomi rendah — tetapi spam dan harassment tetap nyata.

## 2. Validasi input (semua jalur masuk)

Setiap pesan dari TikFinity melewati gerbang berurutan; gagal di satu gerbang = tolak + catat alasan (dokumen 21), tidak diteruskan:

1. **Ukuran:** batas byte per pesan (ASUMSI awal 64 KB, kunci di config). Lebih besar = tolak tanpa parse penuh.
2. **JSON valid:** parse gagal = `malformed_payload_rejected`. Jangan pernah `eval`/eksekusi isi payload.
3. **Bentuk:** objek dengan `event` string dan `data` object sesuai pengamatan komunitas; selain itu tolak. Karena bentuk resmi `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, penolakan harus tercatat rapi agar perubahan bentuk ketahuan dari log, bukan dari game diam.
4. **Jenis event dikenal:** `event` di luar daftar yang ditangani (chat/gift/like/subscribe adalah contoh teramati komunitas — daftar final `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`) diabaikan dengan hitungan, bukan error fatal.
5. **Field wajib per jenis:** hanya field yang sudah terverifikasi dari fixture aktual yang boleh dianggap wajib. Field tak dikenal diabaikan, tidak diteruskan mentah ke Godot/log.
6. **Tipe dan rentang:** angka harus angka berhingga dalam rentang masuk akal; string dibatasi panjang; boolean harus boolean. Konversi tipe diam-diam (string "999999" jadi angka) dilarang untuk field yang memengaruhi game.

Pesan bridge → Godot juga divalidasi skema `protocol_version: "1.0"` (dokumen 20 §6) sebelum kirim; Godot memvalidasi lagi sebelum memakai (pertahanan berlapis).

## 3. Sanitasi perintah dan username

### 3.1 Perintah chat

Perintah kanonis: `JOIN`, `RED`, `BLUE`, `TROLL`, `COUNTER`, `REVENGE`, `VOTE <username>`. Case-insensitive, tanpa prefix wajib, prefix `!` diterima.

- Normalisasi: trim, lipat spasi berulang, buang karakter kontrol (U+0000–U+001F, U+007F) dan karakter arah teks (bidi override U+202A–U+202E, U+2066–U+2069) sebelum parse.
- Perintah harus cocok utuh: `JOINNN`, `JOIN sekarang dong` (ASUMSI: teks tambahan sesudah perintah tanpa argumen = bukan perintah, kecuali diputuskan lain di dokumen gameplay) tidak memicu aksi.
- `VOTE <username>`: argumen satu token username tersanitasi; username target yang tidak ada/tidak aktif = tolak sopan tercatat, bukan error.
- Injection: teks chat tidak pernah masuk query, shell, path file, atau format string. Nama file tidak pernah diturunkan dari username/chat.
- Emoji pada perintah: perintah beremoji (mis. `JOIN🔥`) — ASUMSI ditolak sebagai bukan perintah persis; keputusan final di dokumen gameplay, tetapi perilakunya harus satu dan teruji (dokumen 24), bukan kebetulan parser.

### 3.2 Username tampil

- Batas panjang tampil (ASUMSI 24 karakter grapheme, kunci di config); lebih panjang dipotong dengan penanda elipsis, bukan meluber UI 1080x1920.
- Buang karakter kontrol, bidi override, dan newline; runtuhkan spasi; tolak/tampilkan samaran bila hasil sanitasi kosong.
- Emoji pada username: izinkan emoji umum bila font Godot mendukungnya; emoji yang tidak ter-render tampil sebagai kotak adalah cacat visual — uji di PC Sean (font `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai dilihat di layar). ASUMSI awal: pertahankan, potong per grapheme agar tidak memecah emoji gabungan.
- Daftar kata terlarang untuk username tampil (ASUMSI: daftar lokal host, dapat diedit): cocok = tampilkan samaran netral (mis. `Player`), pemain tetap bisa main. Jangan umumkan alasan di layar.
- Username tidak pernah ditafsirkan sebagai markup: label Godot memakai teks polos (BBCode mati) agar `[b]`, `[img]`, dsb. tidak dieksekusi tampilan.

## 4. Rate limit dan spam

Lapis pertahanan, dari luar ke dalam:

| Lapis | Aturan |
|---|---|
| Per pengirim perintah | cooldown kanonis: join 5 dtk/pemain; perintah berulang dalam cooldown diabaikan tercatat |
| Per pengirim prank | prank 8 dtk/pengirim; gift tier cooldown 5/10/20/45 dtk |
| Counter/revenge | counter window 5 dtk; revenge 1x/fase/pemain |
| Global queue | maks 500, TTL 30 detik; overflow membuang prioritas terendah dulu (`COSMETIC` → `COMMUNITY` → …), tidak pernah membuang `SYSTEM` |
| Chat umum | chat bukan perintah tidak masuk queue game; hanya dihitung agregat (dokumen 21) agar spam chat tidak menenggelamkan gift/perintah |
| Like | like meter 500 = Community Chaos, cooldown 60 detik; banjir like tidak bisa memicu beruntun |

- Identitas untuk rate limit memakai identitas pengirim terbaik yang tersedia; keandalan identitas itu `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Bila identitas tidak tersedia, rate limit global tetap melindungi game.
- Penolakan karena rate limit tidak diumumkan per orang di layar (mengundang spam balasan); cukup hitungan log.

## 5. Autentikasi event

- Apakah TikFinity menyediakan token/tanda tangan event: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Jangan mengarang skema autentikasi.
- Bila kelak tersedia mekanisme resmi (token lokal, dsb.): simpan token di `.env` lokal (tidak di-commit, dokumen 19), verifikasi sebelum normalisasi, dan catat kegagalan verifikasi sebagai penolakan.
- Selama belum ada: pertahanan bertumpu pada bind lokal (§6) + validasi (§2) + rate limit (§4). Sadari batasnya: proses lokal lain di PC yang sama secara teori bisa mengirim event palsu ke port lokal; itu diterima untuk MVP satu PC, dicatat sebagai risiko sisa.

## 6. Keamanan jaringan lokal

- Bridge **hanya** bind `127.0.0.1:8765` untuk Godot; dilarang `0.0.0.0`. Koneksi ke TikFinity hanya ke `ws://127.0.0.1:21213/`.
- Jangan membuka port ini di firewall/router; tidak ada kebutuhan akses dari perangkat lain pada MVP. Dashboard/remote kelak = keputusan keamanan baru, bukan mengubah bind diam-diam.
- Godot hanya menerima koneksi dari bridge lokal itu; pesan WebSocket tak terduga dari klien lain ditolak/diputus dan dicatat.
- Satu klien Godot aktif: koneksi Godot kedua ditolak atau menggantikan yang lama secara eksplisit tercatat (ASUMSI: tolak yang baru selama yang lama sehat) agar dua jendela game tidak berebut state.
- Pesan WebSocket tak terduga (biner, teks bukan JSON, `protocol_version` salah): tolak, catat, jangan crash; putus klien bila berulang (ASUMSI ambang di config).

## 7. Keamanan konfigurasi dan rahasia

- Rahasia (token apa pun kelak) hanya di `.env` lokal ter-ignore; repo hanya `example.env` tanpa nilai. Config JSON di repo tidak berisi rahasia.
- `config_loader` memvalidasi tipe/rentang semua nilai (fase, bobot skor 30/30/25/15, cooldown, queue 500/TTL 30, batas 24/12); config tidak valid = bridge menolak start dengan pesan jelas, bukan jalan dengan nilai tebakan.
- File block list host (§9) lokal ter-ignore; isinya data moderasi, bukan untuk repo/publik.

## 8. Sanitasi log dan retensi data

- Log operasional dan analytics tidak menyimpan payload mentah, isi chat utuh, username mentah, URL avatar, atau ID akun (dokumen 21). Username yang perlu disimpan adalah bentuk tersanitasi/samaran.
- Fixture ter-commit wajib tersanitasi (dokumen 19 §8); fixture mentah hanya lokal `.local.json`.
- Retensi (ASUMSI awal, Sean dapat mengubah): log operasional 14 hari, analytics per sesi 180 hari untuk perbandingan eksperimen, ringkasan sesi tanpa username dipertahankan lebih lama. Lewat retensi = hapus file, bukan arsip diam-diam selamanya.
- Permintaan hapus data dari penonton: hapus baris analytics terkait dan entri block list bila ada, sejauh dapat diidentifikasi; catat tindakannya tanpa menyimpan ulang datanya.
- Jangan mengunggah log/analytics ke layanan pihak ketiga tanpa keputusan eksplisit Sean.

## 9. Pencegahan harassment lewat game

Prank adalah komedi, tetapi penargetan berulang ke satu orang bisa berubah jadi perundungan. Pagar:

1. **Batas prank per target:** satu pemain tidak menerima prank baru selama prank sebelumnya masih aktif, dan ada jeda minimum antar-prank ke target yang sama (ASUMSI nilai di config, diuji di LIVE testing dokumen 24). Efek aktif bersamaan tetap maks 12.
2. **Revenge window terbatas:** revenge hanya pada fase REVENGE (30 detik), 1x/fase/pemain, dan hanya terhadap rival yang sah — bukan bebas menarget siapa pun kapan pun.
3. **Gift tidak membeli kemenangan:** skor Challenge 30% + Voting 30% + Counter 25% + Activity 15%; gift hanya intervensi komedi. Ini pagar desain utama: uang tidak bisa dipakai menindas hasil.
4. **Batas dari pengirim yang sama ke target yang sama** (ASUMSI di config): pengirim yang berulang menarget orang yang sama kena cooldown lebih panjang/ditolak tercatat.
5. **Report/block manual host:** host dapat memblokir username dari JOIN/prank lewat file block list lokal dan (ASUMSI) perintah host lokal; yang diblokir tidak diumumkan di layar. Block berlaku segera, termasuk mengeluarkan pemain aktif dari arena bila host memutuskan.
6. **Keluar itu mudah:** pemain yang berhenti beraktivitas tidak terus dijadikan target; pemain tidak aktif dikeluarkan dari target sah (ASUMSI ambang aktivitas di config).
7. Host selalu bisa menghentikan match (state `ERROR`/stop manual ASUMSI) tanpa menunggu fase selesai bila suasana LIVE memburuk.

## 10. Gift spam, replay, duplikat, payload rusak

- **Gift spam:** cooldown tier 5/10/20/45 dtk + prank 8 dtk/pengirim + batas efek aktif 12 + queue prioritas. Gift yang datang saat cooldown ditolak tercatat (`REJECTED_COOLDOWN`), tidak ditumpuk jadi ledakan prank sesudahnya.
- **Duplikat:** setiap GiftEvent punya `gift_event_id` idempotensi internal (dokumen 20). Bila sumber menyediakan ID event unik — `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` — pakai itu; bila tidak, dedup heuristik jendela pendek (ASUMSI: pengirim+tier+isi sama dalam 2 detik) dengan risiko menolak gift sah yang sangat cepat dicatat sebagai trade-off, diuji dari fixture aktual.
- **Replay:** event lama yang dikirim ulang sesudah reconnect tidak boleh memicu prank kedua. TTL queue 30 detik membantu; event dengan timestamp jauh di masa lalu (bila timestamp sumber terverifikasi) ditolak. Tanpa timestamp terverifikasi, andalkan dedup + cooldown.
- **Malformed payload:** tolak per §2, hitung per alasan, game lanjut. Payload rusak beruntun dalam jumlah besar = sinyal perubahan format TikFinity; log operasional harus cukup jelas untuk diagnosis dokumen 26.
- **Gift belum terpetakan:** tier null, disposition `REJECTED_UNMAPPED`, tidak menebak prank/harga. Pemetaan hanya dari data terverifikasi.

## 11. Edge case

- Username hanya emoji/karakter tak terlihat → samaran `Player` + nomor urut sesi.
- Ribuan JOIN dalam hitungan detik → registry antrean menerima, ACTIVE tetap 24 (12/tim), sisanya antre; cooldown join 5 dtk mencegah banjir ulang dari orang sama.
- Satu pengirim mengirim semua perintah bergantian → rate limit per jenis + global queue menjaga event orang lain tetap masuk.
- Godot/bridge menerima pesan 10 MB → batas ukuran §2 menolak sebelum parse.
- Block list berisi username yang berubah ejaan/kapital → pencocokan case-insensitive pada bentuk ternormalisasi; keterbatasan ini dicatat, bukan dijanjikan sempurna.

## 12. Acceptance criteria

- [ ] Payload rusak, raksasa, dan bukan JSON ditolak tercatat tanpa crash (uji dokumen 24).
- [ ] Username berkarakter kontrol/bidi/markup tampil aman dan terbatas panjang di 1080x1920.
- [ ] Bridge hanya mendengarkan `127.0.0.1:8765`; pemeriksaan dari alamat jaringan lain gagal terhubung.
- [ ] Spam JOIN/gift dari satu pengirim tidak mengusir event sah orang lain dari queue 500.
- [ ] Target yang sama tidak bisa di-prank beruntun tanpa jeda; revenge di luar fase/window ditolak.
- [ ] Tidak ada rahasia, payload mentah, atau username mentah di repo dan log.
- [ ] Gift duplikat/replay tidak memicu prank kedua pada skenario uji.

## 13. Status implementasi (26 Desember 2026, TW-DEC-014)

Terimplementasi di bridge (`bridge/src/antiabuse.js`, ambang semua di
`config/anti_abuse.json`), teruji `tests/antiabuse.test.js` +
`tests/balance-sim.test.js`:

- **Vote farming/multi-akun:** bobot vote menurun untuk burst dan cluster
  nama-mirip, cap vote efektif per target per jendela 10 dtk; vote legit
  terpacu selalu berbobot 1. Simulasi: farmer 20 akun alt win 20,0% → 7,3%.
- **Spam/flood:** rate-limit chat per pemain + global, coalescing perintah
  identik; teruji 100 gift bersamaan, 50 JOIN burst, spam TROLL 100x,
  prank menumpuk satu target, fase berganti saat gift antre (queue
  prioritas + TTL).
- **Targeting:** shield korban beruntun (3 hit/10 dtk → shield 8 dtk, efek
  visual diminished tanpa kesempatan counter baru); revenge menembus
  shield dan hak revenge korban tidak pernah dicabut; announcer tidak
  mengejek nama yang sama dalam 25 dtk (prototype + Godot), notice
  berulang ke orang sama di-throttle di bridge.
- **Username:** kata toxic disensor pada nama tampil (pemain tetap bisa
  main, vote memakai nama asli tetap cocok), nama mirip host ditandai
  akhiran "(fans)" + `name_flag` di payload; karakter kontrol/bidi dibuang.
- **Gift abuse:** dedup `event_id`, cooldown tier per pengirim kanonis,
  cooldown tier 3/4 arena-wide anti chain-ultimate, cap kesempatan
  counter per pengirim-target per match.

**Batas jujur:** multi-akun sabar dengan nama berbeda yang vote pelan
tidak bisa dibedakan dari fans asli hanya dari event chat — guard ini
membuat farming burst/spam tidak worth it, bukan mustahil. Identitas
pengirim dari TikFinity masih `UNVERIFIED — REQUIRES EXPERIMENTAL
VALIDATION` sampai fixture Phase 0; block list manual host (§9.5) dan
stop manual host (§9.7) belum terimplementasi.
