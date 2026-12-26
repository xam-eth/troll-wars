# 07 — Technical Architecture — TROLL WARS

> Dokumen ini adalah arsitektur teknis menyeluruh TROLL WARS, interactive TikTok LIVE party game.
> Semua nilai teknis dan gameplay mengikuti `CANONICAL-CONSTANTS.md`. Jika ada konflik, konstanta kanonis menang.
> Bahasa dokumen: Bahasa Indonesia. Identifier, class, file, dan API: Bahasa Inggris.
> Setiap hal yang belum terverifikasi dilabeli persis: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
> Dokumen ini tidak mengklaim sistem sudah teruji. Ia adalah spesifikasi untuk dibangun dan divalidasi.

---

## 1. Ringkasan Sistem

TROLL WARS adalah party game interaktif untuk TikTok LIVE dengan format portrait 1080x1920 (9:16).

Prinsip gameplay yang mengikat arsitektur:

- **Personal Rivalry adalah inti utama.** Dua pemain (atau pasangan rival) menjadi pusat perhatian: saling mengejek lewat prank, membalas lewat counter/revenge, dan dinilai penonton.
- **Team RED vs BLUE adalah pendukung.** Tim memberi konteks kubu, voting, dan aktivitas komunitas, bukan menggantikan rivalitas personal.
- **Gift adalah intervensi komedi, bukan kemenangan.** Gift membeli prank/transformasi/sabotase/chaos yang lucu. Gift **tidak** menambah skor kemenangan.
- Skor kemenangan berasal dari: Challenge 30%, Voting 30%, Counter 25%, Activity 15%.

Prinsip arsitektur yang mengikat implementasi:

1. **Game logic terpisah dari integrasi platform.** Godot tidak tahu apa-apa tentang TikTok atau TikFinity. Node Bridge tidak tahu apa-apa tentang rendering atau aturan visual prank. Keduanya hanya berbicara lewat protokol internal yang stabil (lihat `11_WEBSOCKET_PROTOCOL.md`).
2. **Satu sumber kebenaran untuk game state di Godot.** Fase pertandingan hanya dimiliki satu state machine di Godot. Bridge menyinkronkan status pertandingan seperlunya untuk memvalidasi perintah (misalnya menolak `JOIN` di luar fase JOIN), tetapi tidak menduplikasi seluruh logika permainan.
3. **Semua input eksternal tidak dipercaya.** Chat, gift, like, follow, share, subscribe dari platform dianggap data kotor: harus divalidasi, dinormalisasi, dibatasi rate-nya, dan diantrekan sebelum menyentuh game.
4. **Kegagalan satu komponen tidak menjatuhkan siaran.** Jika TikFinity putus, game tetap berjalan dalam mode degradasi. Jika Godot restart, Bridge tetap menerima event dan bisa menyinkronkan ulang. Jika Bridge restart, Godot menampilkan status reconnecting, bukan crash.
5. **Tidak mengarang fakta platform.** Endpoint dan payload TikFinity yang belum terverifikasi resmi dilabeli `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` dan wajib dibuktikan lewat fixture aktual (lihat `10_TIKFINITY_INTEGRATION.md`).

---

## 2. Nilai Kanonis yang Dipakai Dokumen Ini

| Aspek | Nilai kanonis |
|---|---|
| Game engine | Godot 4.4 stable, GDScript, renderer Compatibility |
| Bridge runtime | Node.js 24 LTS (Maintenance LTS, dukungan s.d. 30 Apr 2028) |
| Library WebSocket Bridge | `ws` (npm) |
| Test runner Bridge | `node:test` bawaan Node |
| TikFinity Desktop Event API | `ws://127.0.0.1:21213/` — COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| Payload TikFinity teramati | JSON `{event: string, data: object}`; contoh event: `chat`, `gift`, `subscribe`; field di dalam `data`: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| Bridge → Godot | `ws://127.0.0.1:8765`, JSON text frame, `protocol_version: "1.0"` |
| Broadcast | OBS / TikTok LIVE Studio, canvas 1080x1920 portrait 9:16 |
| Godot stretch | mode `canvas_items`, aspect `keep` |
| Fase pertandingan | CHALLENGE 15 dtk, JOIN 15 dtk, TROLL_BATTLE 45 dtk, REVENGE 30 dtk, FINAL_CHAOS 15 dtk, RESULT 10 dtk; total 130 dtk |
| Game state | BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR. MATCH = fase TROLL_BATTLE |
| Pemain aktif | Maks 24 (12 per tim); antrean penonton tak terbatas di registry; yang tampil di arena maks 24 |
| Tim | RED vs BLUE |
| Skor | Challenge 30%, Voting 30%, Counter 25%, Activity 15%; gift tidak menambah skor kemenangan |
| Gift tier | 1 Small Prank, 2 Transformation, 3 Major Sabotage, 4 Ultimate Chaos |
| Prank (12) | GIANT_HEAD, TINY_BODY, CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET, WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL |
| Perintah chat | JOIN, RED, BLUE, TROLL, COUNTER, REVENGE, VOTE <username>; case-insensitive, tanpa prefix wajib; prefix `!` diterima |
| Queue | Maks 500 event, TTL 30 detik, prioritas SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC |
| Cooldown | Join 5 dtk/pemain, prank 8 dtk/pengirim, counter window 5 dtk, revenge 1x/fase/pemain, gift tier cooldown 5/10/20/45 dtk |
| Like meter | 500 like = Community Chaos (config), reset sesudah trigger, cooldown 60 dtk |
| Target performa awal | 60 FPS, event-to-screen < 500 ms lokal, maks 24 karakter, maks 12 efek aktif bersamaan; wajib profiling |

---

## 3. Diagram Arsitektur (Mermaid Flowchart)

```mermaid
flowchart LR
    subgraph PLATFORM["Platform & Penonton"]
        VIEWER["Penonton TikTok LIVE<br/>chat / gift / like / follow / share"]
        TIKTOK["TikTok LIVE<br/>(server platform)"]
    end

    subgraph DESKTOP["PC Streamer (lokal)"]
        TIKFINITY["TikFinity Desktop<br/>Event API<br/>ws://127.0.0.1:21213/<br/>COMMUNITY-VERIFIED<br/>OFFICIALLY UNVERIFIED"]
        subgraph BRIDGE["Node.js 24 LTS Event Bridge"]
            CONNECTOR["TikFinity Connector<br/>(WebSocket client, ws)"]
            RECEIVER["Event Receiver"]
            VALIDATOR["Validator"]
            NORMALIZER["Normalizer"]
            REGISTRY["User Registry"]
            PARSER["Command Parser"]
            GIFTPROC["Gift Processor"]
            QUEUE["Event Queue<br/>maks 500, TTL 30 dtk"]
            COOLDOWN["Cooldown Manager"]
            RATELIMIT["Rate Limiter"]
            SYNC["Match State Synchronizer"]
            WSSERVER["Game WebSocket Server<br/>ws://127.0.0.1:8765<br/>protocol_version 1.0"]
            HEALTH["Health Monitor"]
            LOGGER["Logger"]
        end
        subgraph GODOT["Godot 4.4 (GDScript, Compatibility)"]
            WSCLIENT["WebSocketPeer Client<br/>poll tiap _process"]
            STATE["Game State Machine<br/>BOOT..ERROR<br/>satu sumber kebenaran"]
            LOGIC["Game Logic<br/>rivalry / prank / revenge / scoring"]
            RENDER["Rendering Arena + UI<br/>1080x1920, canvas_items, keep"]
        end
        OBS["OBS / TikTok LIVE Studio<br/>capture window Godot"]
    end

    VIEWER -->|"komentar, gift, like"| TIKTOK
    TIKTOK -->|"event LIVE"| TIKFINITY
    TIKFINITY -->|"JSON {event, data}<br/>field data UNVERIFIED"| CONNECTOR
    CONNECTOR --> RECEIVER
    RECEIVER --> VALIDATOR
    VALIDATOR -->|"valid"| NORMALIZER
    VALIDATOR -->|"invalid: drop + log"| LOGGER
    NORMALIZER --> REGISTRY
    NORMALIZER --> PARSER
    NORMALIZER --> GIFTPROC
    PARSER --> COOLDOWN
    GIFTPROC --> COOLDOWN
    COOLDOWN --> RATELIMIT
    RATELIMIT --> QUEUE
    SYNC -->|"fase pertandingan"| PARSER
    SYNC -->|"fase pertandingan"| GIFTPROC
    QUEUE --> WSSERVER
    HEALTH -.->|"status koneksi"| CONNECTOR
    HEALTH -.->|"status koneksi"| WSSERVER
    LOGGER -.-> RECEIVER
    LOGGER -.-> QUEUE
    WSSERVER <-->|"JSON text frame<br/>protocol_version 1.0"| WSCLIENT
    WSCLIENT --> STATE
    STATE --> LOGIC
    LOGIC --> RENDER
    RENDER --> OBS
    OBS -->|"siaran portrait 9:16"| TIKTOK
    TIKTOK -->|"ditonton"| VIEWER
```

Catatan membaca diagram:

- Panah TikTok → TikFinity adalah jalur internal TikFinity Desktop; mekanisme pastinya di luar kendali dan di luar cakupan dokumen ini. Yang menjadi kontrak kita hanyalah Event API lokalnya.
- Semua koneksi antar komponen lokal berjalan di `127.0.0.1`. Tidak ada komponen TROLL WARS yang membuka port ke jaringan publik.
- OBS / TikTok LIVE Studio hanya menangkap jendela Godot. Ia bukan bagian dari logika game dan tidak menerima data terstruktur dari Bridge maupun Godot.

---

## 4. Diagram Komunikasi Event (Mermaid Sequence)

Contoh alur: penonton mengirim gift yang memicu prank ke rival, lalu Godot mengonfirmasi.

```mermaid
sequenceDiagram
    autonumber
    participant V as Penonton
    participant TT as TikTok LIVE
    participant TF as TikFinity Desktop
    participant BR as Node Bridge
    participant GD as Godot 4.4
    participant OBS as OBS / LIVE Studio

    Note over BR,GD: Handshake awal (sekali saat Godot connect)
    GD->>BR: HELLO {protocol_version:"1.0", client:"godot"}
    BR-->>GD: WELCOME {protocol_version:"1.0", session_id, server_time}
    BR-->>GD: MATCH_STATE {state, phase, phase_ends_at}

    Note over V,OBS: Alur gift menjadi prank
    V->>TT: kirim gift
    TT->>TF: event gift
    TF->>BR: {"event":"gift","data":{...}} (field data UNVERIFIED)
    BR->>BR: validate -> normalize -> registry
    BR->>BR: gift mapping -> tier -> cooldown -> rate limit
    BR->>BR: enqueue (prioritas GIFT, TTL 30 dtk)
    BR->>GD: GIFT_EFFECT / PRANK_TRIGGER {event_id, prank_id, target_user_id}
    GD->>GD: validasi state & target, jalankan efek visual
    GD-->>BR: ACK {event_id, status:"applied"}
    GD->>OBS: frame arena dengan prank tampil
    OBS-->>V: siaran memperlihatkan prank

    Note over BR,GD: Heartbeat berkala
    BR->>GD: PING {timestamp}
    GD-->>BR: PONG {timestamp}

    Note over TF,BR: Jika TikFinity putus
    TF--xBR: koneksi WebSocket tertutup
    BR->>BR: tandai degraded, jadwalkan reconnect (backoff)
    BR-->>GD: MATCH_STATE / SYSTEM notice (status integrasi)
    GD->>GD: tampilkan indikator reconnecting, game tetap jalan
```

Aturan yang terlihat dari sequence di atas:

- Godot selalu memulai handshake dengan `HELLO`; Bridge menjawab `WELCOME` lalu mengirim snapshot `MATCH_STATE` agar Godot tidak menebak fase.
- Setiap pesan yang mengubah permainan memiliki `event_id` unik dan dijawab `ACK` atau `ERROR` oleh Godot.
- Heartbeat `PING`/`PONG` membuktikan kedua sisi hidup, terpisah dari trafik event penonton.
- Putusnya TikFinity tidak menghentikan Godot; Bridge memberi tahu status integrasi dan mencoba reconnect sendiri.

---

## 5. Komponen: Tanggung Jawab, Batas, Dependency, Error, Recovery, Logging, Monitoring

### 5.1 TikTok LIVE (platform eksternal)

- **Purpose:** Sumber interaksi penonton (chat, gift, like, follow, share, subscribe) dan tujuan akhir siaran.
- **Responsibilities:** Menerima aksi penonton, menyiarkan video portrait ke penonton.
- **Inputs:** Aksi penonton; stream video dari OBS / TikTok LIVE Studio.
- **Outputs:** Event LIVE yang diteruskan ke TikFinity Desktop.
- **Internal state:** Di luar kendali kita; tidak boleh diasumsikan.
- **Batas:** Kita tidak memanggil API TikTok secara langsung dalam arsitektur ini. Tidak ada kredensial TikTok yang disimpan Bridge atau Godot.
- **Dependency:** Tidak ada dependency kode kita ke TikTok.
- **Failure:** Platform down / LIVE terputus → event berhenti; game harus bisa idle dengan aman.
- **Recovery:** Streamer memulai ulang LIVE; komponen lokal reconnect ke TikFinity.
- **Logging/monitoring:** Hanya observasi manual streamer. Tidak ada metrik platform yang dijanjikan dokumen ini.

### 5.2 TikFinity Desktop (integrasi eksternal)

- **Purpose:** Menjembatani event TikTok LIVE menjadi Event API WebSocket lokal yang bisa dibaca Bridge.
- **Responsibilities:** Terhubung ke sesi LIVE, memancarkan event chat/gift/like/dll ke klien lokal.
- **Inputs:** Sesi TikTok LIVE yang aktif di akun streamer.
- **Outputs:** Pesan JSON teramati komunitas berbentuk `{event: string, data: object}` lewat `ws://127.0.0.1:21213/`.
- **Status verifikasi:** Endpoint `ws://127.0.0.1:21213/` adalah COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Dokumentasi resmi TikFinity tidak mendokumentasikan alamat ini. Nama field di dalam `data` adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture aktual direkam di PC Sean.
- **Batas:** TikFinity adalah aplikasi pihak ketiga. Kita tidak memodifikasinya, tidak mengasumsikan auth, tidak mengarang endpoint lain.
- **Dependency:** Bridge bergantung padanya untuk event nyata; Godot tidak bergantung padanya sama sekali.
- **Failure:** Aplikasi belum dibuka, Event API belum diaktifkan, sesi LIVE belum terhubung, koneksi WebSocket ditolak/putus.
- **Recovery:** Bridge reconnect dengan backoff; streamer memeriksa TikFinity Desktop secara manual (lihat checklist di `10_TIKFINITY_INTEGRATION.md`).
- **Logging/monitoring:** Bridge mencatat setiap transisi status koneksi TikFinity (connecting/connected/disconnected/error) beserta timestamp. Health Monitor mengekspos status ini.
- **Acceptance:** Koneksi terbukti di PC Sean lewat prosedur 14 langkah di dokumen 10, dan fixture raw tersimpan. Sebelum itu, integrasi ini tidak boleh diklaim bekerja.

### 5.3 Node.js Event Bridge (Node 24 LTS, library `ws`)

- **Purpose:** Satu-satunya komponen yang berbicara dengan TikFinity; mengubah event platform yang kotor menjadi pesan game yang bersih, terbatas, dan terurut untuk Godot.
- **Responsibilities:**
  - Validation: menolak payload yang tidak berbentuk `{event, data}`, event tak dikenal, dan field wajib yang hilang (setelah schema aktual diketahui).
  - Normalization: mengubah payload platform menjadi format internal seragam (lihat `12_EVENT_NORMALIZATION.md`).
  - Command processing: mem-parse perintah chat JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE.
  - Gift processing: memetakan gift ke tier 1–4 dan prank (lihat `13_GIFT_MAPPING_SYSTEM.md`); gift tak dikenal tidak boleh crash.
  - Queue & rate limit: antrean maks 500 event, TTL 30 detik, prioritas SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC; cooldown per pemain/pengirim/tier.
  - WebSocket server untuk Godot di `ws://127.0.0.1:8765`, `protocol_version "1.0"`.
  - Health monitoring dan logging terstruktur.
- **Inputs:** Pesan JSON dari TikFinity; pesan kontrol dari Godot (HELLO, ACK, PONG, ERROR, laporan state).
- **Outputs:** Pesan protokol internal ke Godot (PLAYER_JOIN, PRANK_TRIGGER, GIFT_EFFECT, MATCH_STATE, dll; tabel lengkap di dokumen 11).
- **Internal state:** User registry (penonton terdaftar + antrean tak terbatas), cooldown table, event queue, status koneksi TikFinity dan Godot, salinan fase pertandingan untuk validasi perintah.
- **Batas:** Bridge **tidak** merender, **tidak** menentukan pemenang, **tidak** menjalankan animasi prank, **tidak** menambah skor. Ia memutuskan apakah sebuah event layak diteruskan, bukan bagaimana event itu terlihat.
- **Dependency:** Node.js 24 LTS, package `ws`, file config di `config/*.json`, TikFinity Desktop (untuk event nyata), Godot (sebagai klien protokol).
- **Failure:** Payload rusak, TikFinity putus, Godot putus, config invalid, queue penuh, event kedaluwarsa.
- **Recovery:** Drop event invalid dengan log; reconnect TikFinity dengan backoff; terima reconnect Godot dan kirim ulang snapshot state; config invalid memakai fallback aman (lihat dokumen 13); queue penuh membuang prioritas terendah/tertua sesuai aturan dokumen 09.
- **Logging:** Log terstruktur per event: diterima, divalidasi, dinormalisasi, diantrekan, dikirim, di-ACK, dibuang beserta alasannya. Raw payload hanya dicatat dalam mode fixture/debug, bukan log produksi penuh, demi privasi dan ukuran.
- **Monitoring:** Health Monitor melaporkan: status TikFinity, status Godot, panjang queue, laju event per detik, jumlah drop per alasan, uptime. Bentuk eksposnya (log berkala / endpoint lokal) dispesifikasikan di dokumen 09; tidak membuka port publik.
- **Acceptance:** Unit test `node:test` untuk validator, normalizer, parser, gift processor, queue, cooldown, rate limiter lulus; Bridge tetap hidup saat diberi payload sampah; Godot bisa connect/disconnect/reconnect tanpa restart Bridge.

### 5.4 Protokol WebSocket Bridge ↔ Godot

- **Purpose:** Kontrak stabil satu-satunya antara integrasi platform dan game.
- **Responsibilities:** Mendefinisikan format pesan, handshake, heartbeat, ACK/ERROR, deteksi duplikat, ordering, dan reconnect.
- **Inputs/outputs:** JSON text frame di `ws://127.0.0.1:8765`, `protocol_version "1.0"`, format `{protocol_version, event_id, event_type, timestamp, payload}`.
- **Batas:** Protokol ini milik kita sepenuhnya; ia tidak meniru payload TikFinity. Payload TikFinity tidak pernah diteruskan mentah ke Godot.
- **Dependency:** Bridge (server) dan Godot (klien WebSocketPeer).
- **Failure:** Versi protokol tidak cocok, pesan tanpa `event_id`, duplikat, urutan tiba tidak sesuai kirim (seharusnya tidak terjadi di satu koneksi TCP, tetapi tetap ditangani), heartbeat hilang.
- **Recovery:** Tolak pesan invalid dengan `ERROR`; abaikan duplikat berdasarkan `event_id`; putus dan reconnect dengan backoff bila heartbeat gagal; handshake ulang menyinkronkan state.
- **Logging/monitoring:** Kedua sisi mencatat `event_id`, `event_type`, dan hasil (applied/rejected/duplicate).
- **Acceptance:** Tabel message type di dokumen 11 terimplementasi persis; contoh JSON di dokumen 11 lulus validasi schema di kedua sisi.
- Detail lengkap: `11_WEBSOCKET_PROTOCOL.md`.

### 5.5 Godot Game (Godot 4.4, GDScript, Compatibility)

- **Purpose:** Menjalankan permainan: state machine pertandingan, rivalitas personal, tim RED/BLUE, prank, counter, revenge, scoring, rendering arena dan UI portrait.
- **Responsibilities:**
  - Game state satu sumber kebenaran: BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR.
  - Fase pertandingan: CHALLENGE 15, JOIN 15, TROLL_BATTLE (state MATCH) 45, REVENGE 30, FINAL_CHAOS 15, RESULT 10 detik; total 130 detik.
  - Maks 24 karakter tampil (12 per tim), maks 12 efek aktif bersamaan.
  - Skor Challenge 30% + Voting 30% + Counter 25% + Activity 15%; gift tidak menambah skor kemenangan.
  - Klien WebSocketPeer ke Bridge: `connect_to_url()`, `poll()` tiap `_process`, `get_ready_state()`, `get_packet()`, `send()` text frame.
- **Inputs:** Pesan protokol dari Bridge; input lokal streamer (mis. mulai pertandingan, reset) bila disediakan UI operator.
- **Outputs:** Frame 1080x1920 untuk ditangkap OBS/LIVE Studio; pesan ACK/ERROR/PONG/laporan state ke Bridge.
- **Internal state:** State machine, daftar pemain aktif + rival pairing, skor, timer fase, efek aktif, like meter tampilan.
- **Batas:** Godot **tidak** terhubung ke TikFinity, **tidak** mem-parse chat mentah, **tidak** tahu gift ID platform. Ia hanya menerima niat game yang sudah bersih (mis. `PRANK_TRIGGER` dengan `prank_id` dari 12 prank kanonis).
- **Dependency:** Bridge untuk event penonton; aset visual/audio lokal; OBS/LIVE Studio untuk siaran (dependency operasional, bukan kode).
- **Failure:** Bridge belum jalan, koneksi putus di tengah pertandingan, pesan protokol invalid, target prank sudah keluar arena, efek melebihi batas.
- **Recovery:** State RECONNECTING dengan indikator visual; pertandingan yang sedang berjalan diselesaikan secara lokal atau dijeda sesuai aturan dokumen 08; reconnect otomatis dengan backoff; pesan invalid diabaikan + dibalas `ERROR`.
- **Logging:** Log Godot mencatat transisi state, pesan diterima/ditolak, dan peringatan performa (FPS di bawah target, efek ditolak karena batas).
- **Monitoring:** Overlay debug opsional (hanya mode dev): FPS, jumlah karakter, jumlah efek, status koneksi, panjang antrean pesan masuk.
- **Acceptance:** Pertandingan penuh 130 detik bisa berjalan dengan event simulasi tanpa TikFinity; 60 FPS tercapai pada target awal setelah profiling (bukan klaim sebelum diukur).
- Detail lengkap: `08_GODOT_ENGINE_SPECIFICATION.md`.

### 5.6 OBS / TikTok LIVE Studio (broadcast)

- **Purpose:** Menangkap jendela Godot dan menyiarkannya sebagai TikTok LIVE portrait.
- **Responsibilities:** Window capture 1080x1920, encoding, pengiriman stream.
- **Inputs:** Frame Godot; audio game bila dipakai.
- **Outputs:** Siaran TikTok LIVE.
- **Batas:** Tidak ada integrasi data. Mengganti OBS dengan TikTok LIVE Studio (atau sebaliknya) tidak mengubah Bridge maupun Godot.
- **Dependency:** Operasional: window Godot harus tampil dengan ukuran/aspect benar (stretch `canvas_items`, aspect `keep`).
- **Failure:** Capture salah window, aspect terdistorsi, frame drop encoder.
- **Recovery:** Streamer memperbaiki scene capture; game tidak perlu restart.
- **Logging/monitoring:** Statistik encoder OBS secara manual.
- **Acceptance:** Siaran tampil portrait 9:16 tanpa distorsi dan teks HUD terbaca di ponsel penonton.

---

## 6. Pemisahan Game Logic dari Integrasi Platform

Pemisahan ini adalah aturan arsitektur terpenting. Pelanggaran terhadapnya membuat game rapuh setiap kali platform berubah.

| Pertanyaan | Pemilik jawaban | Alasan |
|---|---|---|
| Apa bentuk payload TikFinity? | Bridge (Validator + Normalizer) | Hanya Bridge yang boleh tahu; field `data` masih `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| Gift platform X masuk tier berapa? | Bridge (Gift Processor + config) | Pemetaan gift adalah urusan integrasi dan konfigurasi, bukan rendering |
| Perintah chat ini valid di fase sekarang? | Bridge (Command Parser + Match State Synchronizer), Godot memvalidasi ulang | Bridge menyaring lebih awal; Godot adalah penjaga terakhir state-nya sendiri |
| Prank apa yang tampil dan bagaimana animasinya? | Godot | Efek visual, timing, dan batas 12 efek adalah urusan game |
| Siapa menang dan berapa skornya? | Godot (Scoring) | Skor Challenge/Voting/Counter/Activity adalah logika permainan |
| Berapa lama cooldown pengirim prank? | Bridge (Cooldown Manager), nilai dari config | Mencegah spam sebelum menyentuh game |
| Kapan fase berganti? | Godot (state machine), Bridge menerima laporan | Satu sumber kebenaran; Bridge tidak menjalankan timer pertandingan sendiri |
| Bagaimana reconnect ke TikFinity? | Bridge | Godot bahkan tidak tahu TikFinity ada |
| Bagaimana reconnect ke Bridge? | Godot (klien) + Bridge (server menerima) | Keduanya mengikuti protokol dokumen 11 |

Konsekuensi praktis:

- Mengganti TikFinity dengan sumber event lain (mis. simulator untuk pengujian) hanya mengubah sisi Bridge. Godot tidak berubah.
- Mengganti prank visual atau menyeimbangkan skor hanya mengubah Godot/config. Bridge tidak berubah.
- Pengujian game bisa dilakukan penuh dengan event simulasi dari Bridge tanpa LIVE sungguhan.
- Pengujian Bridge bisa dilakukan dengan fixture raw tanpa Godot, memakai klien WebSocket uji.

Yang **dilarang**:

- Godot membuka koneksi ke `ws://127.0.0.1:21213/`.
- Bridge mengirim payload TikFinity mentah ke Godot.
- Bridge menghitung skor kemenangan atau menentukan pemenang.
- Godot mengasumsikan nama field TikFinity apa pun.
- Kedua sisi mengarang gift ID atau harga gift.

---

## 7. Alur Data End-to-End per Jenis Event

### 7.1 Chat perintah (JOIN / RED / BLUE / TROLL / COUNTER / REVENGE / VOTE)

1. Penonton menulis perintah di chat TikTok LIVE (case-insensitive; prefix `!` diterima, tidak wajib).
2. TikFinity memancarkan event teramati `chat` dengan `data` yang field-nya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
3. Bridge memvalidasi bentuk `{event, data}`, menormalisasi menjadi event internal `chat` dengan identitas user ternormalisasi.
4. Command Parser mengenali perintah; teks chat bukan perintah diabaikan untuk game (boleh dicatat sebagai aktivitas bila aturan Activity membutuhkannya, sesuai config).
5. Match State Synchronizer memeriksa fase: mis. `JOIN` hanya di fase JOIN; `COUNTER` hanya dalam counter window 5 detik; `REVENGE` hanya fase REVENGE dan 1x/fase/pemain.
6. Cooldown Manager + Rate Limiter memeriksa batas (join 5 dtk/pemain, prank 8 dtk/pengirim).
7. Event masuk queue dengan prioritas PLAYER_COMMAND, TTL 30 detik.
8. Bridge mengirim pesan protokol terkait (PLAYER_JOIN / TEAM_SELECT / PRANK_TRIGGER / COUNTER_TRIGGER / REVENGE_TRIGGER / vote) ke Godot.
9. Godot memvalidasi ulang terhadap state-nya, menerapkan, membalas ACK/ERROR.

### 7.2 Gift

1. Penonton mengirim gift di TikTok LIVE.
2. TikFinity memancarkan event teramati `gift`; field `data` `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, termasuk apakah ada informasi streak/repeat.
3. Bridge memvalidasi dan menormalisasi; gift yang tidak dikenal pemetaannya **tidak crash**: dicatat, diabaikan untuk efek, atau dipetakan ke perilaku aman sesuai config (lihat dokumen 13).
4. Gift Processor memetakan gift ke tier 1 Small Prank / 2 Transformation / 3 Major Sabotage / 4 Ultimate Chaos, lalu memilih prank dari 12 prank kanonis sesuai config.
5. Cooldown tier berlaku: 5/10/20/45 detik untuk tier 1/2/3/4.
6. Event masuk queue prioritas GIFT.
7. Bridge mengirim `GIFT_EFFECT`/`PRANK_TRIGGER` ke Godot dengan target yang ditentukan aturan targeting (rival dari pengirim/pemain terkait), bukan target mentah dari platform.
8. Godot menjalankan efek bila batas 12 efek aktif belum tercapai; bila penuh, efek ditolak/digabung sesuai aturan dokumen 08 dan ACK menyatakan hasilnya.
9. Skor kemenangan tidak berubah karena gift. Ini wajib terlihat di UI/log agar tidak ada kesan pay-to-win.

### 7.3 Like dan Community Chaos

1. Like penonton diakumulasi Bridge (mekanisme penghitungan persisnya bergantung field payload aktual: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`).
2. Like meter mencapai 500 (config) → Community Chaos terpicu, meter reset, cooldown 60 detik.
3. Bridge mengirim `LIKE_METER` (update tampilan) dan `COMMUNITY_CHAOS` (trigger) dengan prioritas COMMUNITY.
4. Godot menampilkan meter dan menjalankan chaos visual yang tidak memihak tim/pemain tertentu secara tidak adil.

### 7.4 Follow / Share / Subscribe / Room user

- Event teramati komunitas mencakup `subscribe`; follow/share/room-user adalah kategori yang **diasumsikan mungkin ada** tetapi nama event dan field-nya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Bila terbukti ada, event ini bersifat COSMETIC/COMMUNITY: notifikasi kecil, kontribusi Activity bila config mengizinkan, tidak pernah mengubah skor kemenangan secara langsung di luar komponen Activity 15% yang diatur Godot.
- Bila tidak terbukti ada, sistem tetap lengkap tanpa mereka. Tidak ada fitur inti yang bergantung pada event yang belum terverifikasi.

### 7.5 Pesan sistem dan state

- `HELLO`/`WELCOME`: handshake dan negosiasi `protocol_version "1.0"`.
- `MATCH_STATE`: snapshot fase dari Godot ke Bridge (laporan) dan dari Bridge ke Godot sesudah handshake (sinkronisasi awal). Arah dan kepemilikan persisnya diatur dokumen 11; prinsipnya Godot pemilik state.
- `SCORE_UPDATE` dan `RESULT`: dihasilkan Godot; Bridge boleh mencatat/meneruskannya untuk logging, tidak menghitungnya.
- `PING`/`PONG`: heartbeat.
- `ACK`/`ERROR`: konfirmasi penerapan atau penolakan per `event_id`.

---

## 8. Data Structure Inti (ringkas; detail di dokumen turunan)

### 8.1 Normalized event (internal Bridge)

```json
{
  "event_id": "evt_01J...",
  "source": "tikfinity",
  "type": "chat",
  "received_at": "2026-12-26T11:31:57.000Z",
  "user": { "id": "user-id-ternormalisasi", "username": "nama_tampil" },
  "data": { "text": "JOIN" }
}
```

Schema lengkap per tipe (Chat/Gift/Like/Follow/Share/Subscribe/RoomUser) ada di `12_EVENT_NORMALIZATION.md`. Contoh di atas adalah bentuk internal kita, bukan klaim bentuk payload TikFinity.

### 8.2 Pesan protokol Bridge ↔ Godot

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_01J...",
  "event_type": "PRANK_TRIGGER",
  "timestamp": "2026-12-26T11:31:57.000Z",
  "payload": {
    "prank_id": "GIANT_HEAD",
    "source_user_id": "user-id-ternormalisasi",
    "target_user_id": "user-id-rival"
  }
}
```

### 8.3 User registry entry (Bridge)

| Field | Isi |
|---|---|
| `user_id` | Identitas ternormalisasi; stabil selama sesi sejauh data platform memungkinkan |
| `username` | Nama tampil terakhir yang teramati |
| `team` | `RED`, `BLUE`, atau `null` |
| `status` | `queued`, `active`, `spectator`, `left` |
| `joined_at` | Timestamp masuk registry |
| `last_seen_at` | Timestamp event terakhir dari user |
| `cooldowns` | Peta jenis aksi → waktu boleh berikutnya |

Registry menampung antrean penonton tak terbatas; hanya maks 24 yang aktif/tampil (12 per tim). Promosi dari antrean ke arena mengikuti aturan dokumen 09 dan konfirmasi Godot.

---

## 9. Processing Flow Umum dan Validation Berlapis

Setiap event eksternal melewati lapisan berikut, berurutan. Gagal di satu lapisan berarti event berhenti di situ dengan alasan tercatat; lapisan berikutnya tidak pernah melihatnya.

1. **Transport validation:** pesan adalah text frame JSON yang bisa di-parse; ukuran wajar; bukan binary tak dikenal.
2. **Envelope validation:** objek memiliki `event` berupa string dan `data` berupa object (bentuk teramati komunitas). Selain itu: drop + log.
3. **Event-type validation:** `event` dikenal (chat/gift/subscribe teramati; lainnya menunggu bukti). Tak dikenal: drop + log + hitung metrik unknown event.
4. **Field validation:** field wajib per tipe ada dan bertipe benar — schema ini baru final sesudah fixture aktual (dokumen 10 dan 12). Sebelum itu, validator harus konservatif dan tidak mengarang field.
5. **Normalization:** identitas user, timestamp penerimaan Bridge, dan isi event diubah ke format internal.
6. **Semantic validation:** perintah dikenal, fase pertandingan mengizinkan, target valid, gift terpetakan.
7. **Cooldown & rate limit:** batas per pemain/pengirim/tier dan batas global.
8. **Queue admission:** prioritas, kapasitas 500, TTL 30 detik.
9. **Protocol validation (Godot):** `protocol_version` cocok, `event_type` dikenal, payload lengkap, state mengizinkan, target masih di arena, batas efek belum penuh.
10. **Application & ACK:** Godot menerapkan dan mengonfirmasi; Bridge mencatat hasil akhir.

Prinsip: **drop lebih baik daripada crash; log lebih baik daripada diam.** Tidak ada event penonton yang boleh menjatuhkan Bridge atau Godot.

---

## 10. Failure Modes dan Recovery (lintas komponen)

| Kegagalan | Deteksi | Perilaku sistem | Recovery |
|---|---|---|---|
| TikFinity belum jalan / Event API mati | Koneksi `ws://127.0.0.1:21213/` ditolak | Bridge status degraded; Godot tetap IDLE/berjalan; indikator integrasi mati | Bridge retry backoff; streamer menyalakan TikFinity + Event API |
| TikFinity putus di tengah LIVE | WebSocket close/error | Pertandingan berjalan diteruskan lokal; event baru berhenti; indikator reconnecting | Reconnect otomatis; event selama putus dianggap hilang, tidak direka ulang |
| Payload TikFinity berubah bentuk | Validator menolak; metrik invalid naik | Event invalid di-drop; game tidak crash | Rekam fixture baru, perbarui schema normalizer, uji ulang (dokumen 10) |
| Bridge crash/restart | Godot heartbeat hilang; koneksi tertutup | Godot masuk RECONNECTING; pertandingan lokal diselesaikan/dijeda per dokumen 08 | Streamer/operator menjalankan ulang Bridge; Godot reconnect + handshake + snapshot |
| Godot crash/restart | Bridge melihat klien putus | Bridge tetap menerima & mengantrekan event dalam TTL; queue lama kedaluwarsa dibuang | Godot dibuka lagi, connect, HELLO/WELCOME, MATCH_STATE snapshot; pemain aktif disinkronkan ulang sejauh data Bridge miliki |
| Queue penuh (spam) | Panjang queue = 500 | Event prioritas rendah baru ditolak; COSMIC/COMMUNITY dikorbankan sebelum GIFT/PLAYER_COMMAND; SYSTEM tidak pernah dibuang | Spam mereda; rate limiter mengetat sementara sesuai config |
| Event kedaluwarsa | Umur > TTL 30 detik saat akan dikirim | Dibuang + log; tidak diterapkan terlambat | Tidak ada; ini perilaku yang diinginkan |
| Config invalid | Validasi config saat startup/reload gagal | Fallback aman dari config valid terakhir/default kanonis; tidak crash | Operator memperbaiki config; reload berikutnya memakai nilai baru (dokumen 13) |
| Gift tak dikenal | Tidak ada pemetaan di config | Tidak crash; dicatat; tidak ada efek atau efek aman sesuai config | Operator menambah pemetaan sesudah gift terbukti dari fixture |
| Versi protokol tidak cocok | `protocol_version` bukan `"1.0"` pada HELLO | Bridge menolak sesi dengan ERROR yang jelas | Samakan versi Bridge/Godot |
| OBS capture gagal | Observasi streamer | Game tetap jalan; penonton melihat layar salah | Perbaiki scene capture; tanpa restart game |
| FPS turun di bawah 60 | Profiling / overlay dev | Kurangi efek/particle sesuai aturan performa dokumen 08 | Profiling ulang; target awal wajib dibuktikan, bukan diasumsikan |

---

## 11. Edge Cases Arsitektur

- **Dua Godot connect bersamaan:** Bridge hanya menerima satu sesi game aktif; koneksi kedua ditolak atau menggantikan yang lama sesuai aturan dokumen 11, tidak pernah dua-duanya menerima event.
- **Event tiba sebelum handshake selesai:** Bridge menahannya di queue; tidak mengirim apa pun sebelum WELCOME.
- **Pemain keluar arena saat prank dalam perjalanan:** Godot menolak dengan ERROR/ACK status rejected; Bridge tidak mengulang prank ke target lain secara diam-diam.
- **Rival belum ditentukan saat gift tiba:** Gift Processor memakai aturan targeting cadangan yang eksplisit di config (mis. target acak dari tim lawan / chaos tanpa target personal) atau menahan efek; tidak menebak diam-diam. Aturan final ditetapkan bersama gameplay dan dicatat di dokumen 13.
- **Chat membanjir perintah yang sama:** Cooldown + rate limit + deduplikasi jendela pendek mencegah 100 JOIN identik memenuhi queue.
- **Jam sistem berubah:** Timestamp internal memakai waktu penerimaan Bridge; TTL dan cooldown memakai jam monotonik proses, bukan jam dinding, agar perubahan jam tidak mengacaukan antrean.
- **Username berubah di tengah sesi:** Identitas mengikuti `user_id` ternormalisasi sejauh tersedia; username adalah label tampil yang boleh diperbarui. Bila platform hanya memberi username, keterbatasan itu dicatat sebagai `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` dan ditangani konservatif.
- **Pertandingan selesai saat queue masih berisi prank:** Event fase lama kedaluwarsa/dibuang saat transisi ke RESULT; tidak bocor ke pertandingan berikutnya.
- **Streamer menutup LIVE tetapi game masih jalan:** Sistem kembali IDLE dengan aman; tidak ada event baru; tidak ada skor yang berubah sendiri.

---

## 12. Logging dan Monitoring Terpadu

### 12.1 Logging

- Bridge: log terstruktur (satu baris JSON per catatan) dengan level, timestamp, komponen, `event_id` bila ada, dan alasan drop/reject.
- Godot: log teks Godot standar dengan awalan komponen, misalnya `[State]`, `[Network]`, `[Prank]`.
- Raw payload TikFinity hanya ditulis dalam mode perekaman fixture yang diaktifkan manual, ke folder fixture, sesudah sanitasi (dokumen 10). Log normal tidak menyimpan isi chat mentah secara massal.
- Tidak ada kredensial, token, atau data pribadi penonton di luar username/user id yang memang tampil di LIVE.

### 12.2 Monitoring

Health Monitor Bridge menyediakan, minimal lewat log berkala dan status yang bisa dibaca operator:

- Status koneksi TikFinity dan Godot (connected/connecting/disconnected, sejak kapan).
- Panjang queue saat ini dan puncaknya.
- Laju event masuk per detik, per tipe.
- Jumlah drop per alasan: invalid, unknown, cooldown, rate limit, queue full, expired, duplicate.
- Uptime Bridge dan waktu reconnect terakhir.

Godot menyediakan overlay dev opsional: FPS, frame time, jumlah karakter, jumlah efek aktif, state saat ini, status koneksi.

Monitoring tidak membuka port publik. Semua tetap lokal di PC streamer.

---

## 13. Keamanan dan Privasi (batas minimal)

- Semua server lokal bind ke `127.0.0.1` saja: TikFinity di 21213 (pihak ketiga), Bridge di 8765.
- Tidak ada auth yang dikarang untuk TikFinity. Bila eksperimen membuktikan ada mekanisme auth, dokumen 10 diperbarui sebelum implementasi memakainya. Status saat ini: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Input chat tidak pernah dieksekusi sebagai kode, tidak diteruskan sebagai HTML, dan teks tampil di UI dibatasi panjangnya serta dibersihkan dari karakter kontrol.
- Username ditampilkan apa adanya sebagai label; tidak ada upaya mengidentifikasi penonton di luar yang platform tampilkan.
- Fixture yang disimpan untuk pengujian disanitasi sebelum dibagikan atau di-commit (dokumen 10).

---

## 14. Tabel Riset dan Status Verifikasi

| Klaim | Status | Dasar | Tindak lanjut |
|---|---|---|---|
| Godot 4.4 stable, GDScript, renderer Compatibility | Terverifikasi (keputusan proyek + docs resmi Godot 4.4) | CANONICAL-CONSTANTS | Pakai persis; catat versi editor di dokumen 08 |
| WebSocketPeer: `connect_to_url()`, `poll()` tiap `_process`, `get_ready_state()`, `get_packet()`, `send()` text frame | Terverifikasi dari docs resmi Godot 4.4 | CANONICAL-CONSTANTS | Implementasi mengikuti pola dokumen 08 |
| Node.js 24 LTS, Maintenance LTS s.d. 30 Apr 2028 | Terverifikasi nodejs.org | CANONICAL-CONSTANTS | Instalasi di dokumen 09 |
| Library `ws`, test `node:test` | Keputusan proyek | CANONICAL-CONSTANTS | `package.json` di dokumen 09 |
| TikFinity Event API di `ws://127.0.0.1:21213/` | COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Banyak proyek komunitas (Des 2026); docs resmi TikFinity tidak mendokumentasikannya | Prosedur 14 langkah dokumen 10 di PC Sean |
| Payload `{event: string, data: object}`, contoh `chat`/`gift`/`subscribe` | Teramati komunitas; field `data` `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | CANONICAL-CONSTANTS | Rekam fixture raw; schema dari data aktual |
| Nama event follow/share/like/room-user dan field-nya | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Belum ada fixture | Buktikan atau hapus dari asumsi |
| Mekanisme gift streak/repeat | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Belum ada fixture | Uji gift beruntun dokumen 10 |
| Auth TikFinity Event API | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` | Tidak didokumentasikan resmi | Jangan karang; amati saat eksperimen |
| Bridge ↔ Godot `ws://127.0.0.1:8765`, `protocol_version "1.0"` | Keputusan proyek (kontrak internal) | CANONICAL-CONSTANTS | Implementasi dokumen 11 |
| Canvas 1080x1920, stretch `canvas_items`, aspect `keep` | Keputusan proyek | CANONICAL-CONSTANTS | Setup dokumen 08 |
| Fase/state/skor/prank/queue/cooldown kanonis | Keputusan proyek | CANONICAL-CONSTANTS | Semua dokumen turunan memakai nilai sama |
| Target 60 FPS, event-to-screen < 500 ms, 24 karakter, 12 efek | Target awal, wajib profiling | CANONICAL-CONSTANTS | Ukur di PC Sean; jangan klaim sebelum data |

---

## 15. Acceptance Criteria Arsitektur

Arsitektur ini dianggap terimplementasi dengan benar bila semua berikut terbukti lewat pengujian (bukan klaim):

1. Godot berjalan penuh satu pertandingan 130 detik hanya dengan event simulasi dari Bridge, tanpa TikFinity dan tanpa LIVE.
2. Bridge berjalan dan tetap hidup diberi payload sampah, payload tak dikenal, dan banjir event melebihi queue 500.
3. Memutus TikFinity di tengah pertandingan tidak meng-crash Godot maupun Bridge; reconnect memulihkan aliran event.
4. Memutus dan menyambung ulang Godot memulihkan sesi lewat HELLO/WELCOME + snapshot MATCH_STATE tanpa event ganda yang diterapkan dua kali.
5. Gift dalam jumlah berapa pun tidak mengubah skor kemenangan; skor hanya bergerak lewat Challenge/Voting/Counter/Activity.
6. Tidak ada koneksi dari Godot ke TikFinity dan tidak ada payload TikFinity mentah yang mencapai Godot (dapat diaudit dari log/kode).
7. Semua port lokal hanya bind `127.0.0.1`.
8. Performa diukur: FPS, jumlah karakter, jumlah efek, dan event-to-screen dicatat dari profiling di mesin target.

---

## 16. Peta Dokumen Turunan

| Dokumen | Isi |
|---|---|
| `08_GODOT_ENGINE_SPECIFICATION.md` | Setup Godot 4.4, scene/script architecture, WebSocketPeer, state machine, performa |
| `09_NODEJS_EVENT_BRIDGE.md` | Node 24 LTS, 14 komponen Bridge, file/class/function/test |
| `10_TIKFINITY_INTEGRATION.md` | Verifikasi TikFinity, prosedur manual 14 langkah, fixture |
| `11_WEBSOCKET_PROTOCOL.md` | Protokol Bridge ↔ Godot, tabel message type, contoh JSON |
| `12_EVENT_NORMALIZATION.md` | Format internal, schema per tipe, field mapping |
| `13_GIFT_MAPPING_SYSTEM.md` | Config gift/prank/rules/cooldown/team/performance |

