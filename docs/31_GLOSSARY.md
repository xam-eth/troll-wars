# 31 — GLOSSARY — TROLL WARS

Istilah proyek dengan definisi dan contoh di dalam game ini. Identifier tetap Inggris; penjelasan Bahasa Indonesia. Nilai kanonis: `CANONICAL-CONSTANTS.md`.

| Istilah | Definisi | Contoh di TROLL WARS |
|---|---|---|
| **Rivalry** | Hubungan persaingan berkelanjutan antara dua pihak yang saling mengincar. | Pemain A dan B saling prank tiap match; UI menandai mereka sebagai rival. |
| **Personal Rivalry** | Rivalitas antar-pemain individu; poros utama game (TW-DEC-001). | A kena TOMATO_RAIN dari B, lalu membalas B di fase REVENGE. |
| **Team Rivalry** | Rivalitas antar-kubu RED vs BLUE; lapisan pendukung. | Skor tim RED unggul tipis dari BLUE di leaderboard. |
| **Prank** | Efek komedi visual yang dikenakan ke avatar pemain untuk durasi tertentu. | GIANT_HEAD membuat kepala avatar membesar 6 detik. |
| **Revenge** | Kesempatan resmi membalas prank pada fase REVENGE (30 detik), maks 1x/fase/pemain. | A yang kena prank mengirim `REVENGE` dan membalas penyerangnya. |
| **Counterattack (Counter)** | Balasan cepat dalam jendela counter 5 detik sesudah kena prank; memberi poin Counter (bobot 25%). | B kena STICKY_NET, langsung `COUNTER`, efek berbalik ke pengirim. |
| **Challenge** | Tantangan/ajakan fase CHALLENGE (15 detik) yang membuka match; sumber poin Challenge 30%. | Host mengumumkan tantangan; pemain yang berani tampil dapat poin. |
| **Voting** | Penonton memilih pemain favorit dengan `VOTE <username>`; bobot skor 30%, satu suara aktif per penonton. | `VOTE budi123` menambah dukungan untuk budi123. |
| **Activity** | Keaktifan partisipasi pemain/penonton yang dihitung skor; bobot 15%. | Rajin TROLL/COUNTER/vote selama match menaikkan Activity. |
| **Final Chaos** | Fase FINAL_CHAOS (15 detik) penutup match: kekacauan prank terakhir sebelum hasil. | Semua cooldown dilonggarkan sesuai aturan fase, layar penuh efek. |
| **Community Chaos** | Efek kekacauan bersama yang dipicu like meter penuh: 500 like, lalu reset dan cooldown 60 detik. | Penonton menekan like sampai meter penuh; hujan tomat ke arena. |
| **Gift Tier** | Tingkatan gift 1–4: Small Prank, Transformation, Major Sabotage, Ultimate Chaos; menentukan besar intervensi komedi, bukan skor. | Gift tier 2 mengubah target jadi badut (CLOWN_TRANSFORM). |
| **Gift Mapping** | Pemetaan gift TikTok nyata ke tier + aksi + target mode lewat `config/gifts.json`. | Gift ID nyata dari fixture dipetakan ke tier 1, aksi prank acak ke rival pengirim. |
| **Intervensi Komedi** | Yang dibeli gift: efek lucu yang terlihat di layar, tanpa menambah skor kemenangan. | Gift tier 4 memicu FOAM_EXPLOSION besar ke tim lawan. |
| **Event Bridge** | Proses Node.js 24 LTS terpisah yang menerima event TikFinity, menormalisasi, mengantre, lalu meneruskan ke Godot. | Bridge menerima chat JOIN, meneruskan event internal ke `ws://127.0.0.1:8765`. |
| **Normalization** | Mengubah payload mentah sumber eksternal menjadi event internal berbentuk tetap protocol 1.0. | Payload chat TikFinity menjadi `{type:"PLAYER_COMMAND", command:"JOIN", username:"..."}`. |
| **WebSocket** | Koneksi dua arah persisten di atas TCP; dipakai TikFinity→bridge dan bridge→Godot. | Godot `WebSocketPeer` terhubung ke bridge dan menerima event tanpa polling. |
| **Protocol Version** | Nomor versi kontrak pesan bridge↔Godot; saat ini `"1.0"`, diperiksa saat handshake. | Bridge menolak klien `protocol_version: "0.9"` dengan pesan jelas. |
| **Handshake** | Pertukaran pesan awal saat koneksi dibuka untuk memastikan kedua sisi sepakat versi dan siap. | Godot kirim HELLO 1.0, bridge balas WELCOME, status jadi CONNECTED. |
| **Heartbeat** | Pesan PING/PONG berkala untuk mendeteksi koneksi mati yang tidak menutup bersih. | PONG berhenti > batas waktu → Godot masuk RECONNECTING. |
| **Payload** | Isi data sebuah pesan/event. Payload TikFinity teramati komunitas berbentuk `{event, data}` — `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture PC Sean. | Payload gift berisi pengirim dan gift; nama field persis hanya dari fixture. |
| **Fixture** | Rekaman contoh data nyata/simulasi yang disimpan untuk tes berulang tanpa LIVE. | `bridge/fixtures/raw/` berisi rekaman chat dan gift Phase 0. |
| **Fixture Replay** | Memutar ulang fixture ke bridge/game untuk menguji normalizer dan gameplay. | Replay gift fixture memicu efek yang sama tiap tes. |
| **Queue** | Antrean event berbatas sebelum diproses game: maks 500, TTL 30 detik. | Banjir 800 event: 500 antre sesuai prioritas, sisanya dibuang tercatat. |
| **Priority** | Urutan kepentingan event di queue: SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC. | Event gift didahulukan dari banjir like kosmetik. |
| **TTL (Time To Live)** | Umur maksimum event di queue (30 detik); lewat itu event dibuang sebagai basi. | Perintah TROLL dari fase lalu tidak meledak di fase berikutnya. |
| **Backpressure** | Mekanisme menahan/membuang beban berlebih agar penerima tidak tenggelam. | Queue penuh → event COSMETIC dibuang dulu, SYSTEM tidak pernah. |
| **Coalescing** | Menggabung banyak event sejenis menjadi satu ringkasan. | 300 like dalam 1 detik digabung menjadi penambahan meter +300. |
| **Cooldown** | Jeda wajib sebelum aksi yang sama boleh diulang: join 5 dtk/pemain, prank 8 dtk/pengirim, gift tier 5/10/20/45 dtk. | TROLL kedua dalam 3 detik ditolak cooldown. |
| **Rate Limiting** | Pembatasan laju event per akun/sumber agar spam tidak menguasai game. | Satu akun mengirim 50 JOIN/menit: hanya yang sah yang diproses. |
| **Deduplication (Dedup)** | Menolak event yang sama yang terkirim lebih dari sekali, berdasarkan id/sidik jari event. | Gift terkirim ganda oleh jaringan hanya memicu efek sekali. |
| **State Machine** | Model keadaan game dan transisi sah antar-keadaan; satu pintu pengelola transisi. | IDLE → CHALLENGE → JOIN → MATCH; lompat IDLE → RESULT ditolak. |
| **State** | Keadaan game saat ini: BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR. MATCH = fase TROLL_BATTLE. | Banner layar menampilkan REVENGE saat state REVENGE aktif. |
| **Match Session** | Satu putaran match utuh 130 detik dari CHALLENGE sampai RESULT beserta pemain dan skornya. | Sesi selesai, RESULT tampil, lalu reset untuk sesi berikutnya. |
| **Player Registry** | Daftar pemain yang dikenal sesi ini: username, tim, status aktif/antre; tanpa database di MVP. | 30 penonton JOIN: 24 aktif di registry sebagai pemain arena, 6 antre. |
| **Active Player** | Pemain yang tampil di arena; maks 24 (12 per tim). | Avatar ke-25 tidak dibuat; pemiliknya menunggu match berikut. |
| **Target Mode** | Aturan memilih sasaran prank/gift: rival, pemain acak tim lawan, tim lawan, semua, diri sendiri, dsb. (sesuai config). | Gift tier 3 target mode `rival` mengenai rival pengirim. |
| **Stacking** | Aturan bila prank sama/sejenis mengenai target yang sedang kena efek: tumpuk, perpanjang, ganti, atau tolak. | GIANT_HEAD kedua memperpanjang durasi, tidak membuat kepala dua kali lebih besar tanpa batas. |
| **Leaderboard** | Peringkat skor personal dan tim selama/sesudah match. | Leaderboard menunjukkan 5 pemain teratas dan skor RED vs BLUE. |
| **Graceful Degradation** | Saat layanan eksternal gagal, game menurunkan fungsi secara terkendali, bukan crash. | TikFinity mati: match lanjut dengan pemain yang ada, banner status tampil. |
| **Recovery / Reconnect** | Penyambungan kembali otomatis sesudah koneksi putus, dengan backoff. | Bridge direstart; Godot RECONNECTING lalu CONNECTED tanpa restart manual. |
| **Backoff** | Jeda reconnect yang membesar bertahap agar tidak membanjiri layanan yang sedang mati. | Coba lagi sesudah 1, 2, 4, 8 detik sampai batas maksimum. |
| **TikFinity** | Aplikasi desktop pihak ketiga yang menyediakan event LIVE TikTok; endpoint Event API komunitas `ws://127.0.0.1:21213/`, officially `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. | Bridge konek ke TikFinity di PC Sean untuk menerima chat dan gift. |
| **OBS / TikTok LIVE Studio** | Aplikasi broadcast yang menampilkan game 1080x1920 ke penonton TikTok. | Scene OBS berisi jendela Godot portrait sebagai sumber utama. |
| **Safe Area** | Daerah layar yang tidak tertutup UI TikTok (komentar, tombol, gift tray); elemen penting ditaruh di sini. | Timer fase dan skor tidak tertutup kolom komentar. |
| **Event-to-Screen Latency** | Waktu dari event diterima sampai terlihat di layar; target lokal < 500 ms, wajib diukur. | Gift terkirim, efek tampil di pratinjau broadcast < 0,5 detik. |
| **Soak Test** | Tes jalan lama (mis. 2 jam simulasi) untuk menemukan kebocoran memori/node dan crash lambat. | Match berputar otomatis semalaman tanpa campur tangan. |
| **Chaos Test** | Tes sengaja mematikan/menghidupkan komponen di tengah jalan untuk membuktikan recovery. | TikFinity dan bridge dimatikan acak; game selalu pulih. |
| **Acceptance Criteria** | Syarat lulus yang bisa diverifikasi dengan prosedur dan bukti (dokumen 29). | MVP-11 lulus bila gift terbukti tidak mengubah skor. |
| **Decision Log** | Catatan keputusan desain beserta alasan dan trade-off (dokumen 30). | Mengubah durasi fase wajib entri decision log baru. |
| **Canonical Constants** | Nilai tunggal sumber kebenaran lintas dokumen (`CANONICAL-CONSTANTS.md`). | Durasi fase di config harus sama dengan konstanta kanonis. |
| **UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION** | Label wajib untuk asumsi yang belum dibuktikan eksperimen di lingkungan nyata. | Nama field payload gift sebelum fixture Phase 0. |
| **Placeholder** | Pengganti sementara (aset/efek/kode) yang belum final dan wajib dilabeli, tidak boleh diklaim selesai. | Avatar kotak berlabel username sebelum sprite final masuk. |
| **MVP** | Minimum Viable Product: versi terkecil yang layak LIVE, didefinisikan 19 butir dokumen 29. | 6 prank berfungsi cukup untuk MVP; 12 adalah target lengkap. |
| **Runbook** | Prosedur operasional tertulis: start, selama LIVE, pemulihan kegagalan, selesai. | Checklist urutan TikFinity → bridge → game → broadcast. |
