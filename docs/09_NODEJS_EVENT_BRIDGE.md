# 09 — Node.js Event Bridge — TROLL WARS

> Spesifikasi Node Bridge TROLL WARS. Nilai mengikuti `CANONICAL-CONSTANTS.md`.
> Runtime: **Node.js 24 LTS**, library WebSocket **`ws`**, test runner **`node:test`** bawaan.
> Bahasa dokumen: Indonesia. Identifier/class/file/API: Inggris.
> Payload TikFinity yang belum terverifikasi dilabeli: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
> Bridge tidak mengasumsikan field payload yang belum dibuktikan fixture aktual.

---

## 1. Purpose dan Batas

Bridge adalah satu-satunya komponen yang berbicara dengan TikFinity Desktop dan satu-satunya server yang berbicara dengan Godot.

- Masuk: event TikFinity di `ws://127.0.0.1:21213/` (COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`), bentuk teramati `{event: string, data: object}`, field `data` `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Keluar: pesan protokol internal ke Godot di `ws://127.0.0.1:8765`, JSON text frame, `protocol_version "1.0"` (dokumen 11).
- Bridge memvalidasi, menormalisasi, mem-parse perintah, memproses gift, mengantrekan, membatasi rate/cooldown, dan memonitor kesehatan.
- Bridge **tidak** merender, **tidak** menghitung skor kemenangan, **tidak** menentukan pemenang, **tidak** menjalankan animasi.
- Gift adalah intervensi komedi, bukan kemenangan; tidak ada jalur gift → skor di Bridge.

Nilai kanonis yang dipakai: queue maks 500 event, TTL 30 detik, prioritas SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC; cooldown join 5 dtk/pemain, prank 8 dtk/pengirim, counter window 5 dtk, revenge 1x/fase/pemain, gift tier 5/10/20/45 dtk; like meter 500 = Community Chaos, reset sesudah trigger, cooldown 60 dtk; pemain aktif maks 24 (12 per tim), antrean registry tak terbatas; perintah JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE <username> case-insensitive, prefix `!` diterima tidak wajib; 12 prank kanonis; gift tier 1–4.

---

## 2. Instalasi dari Nol

### 2.1 Instalasi Node.js 24 LTS

1. Unduh Node.js **24 LTS** dari nodejs.org untuk sistem operasi PC streamer (Windows). Node 24 adalah Maintenance LTS dengan dukungan s.d. 30 Apr 2028 (terverifikasi nodejs.org sesuai CANONICAL-CONSTANTS).
2. Instal dengan opsi bawaan; pastikan `node` dan `npm` masuk PATH.
3. Verifikasi di terminal baru:

```text
node --version
npm --version
```

Hasil `node --version` harus menunjukkan versi 24.x. Catat versi persis yang terinstal di catatan rilis.
4. Jangan memakai Node versi lain untuk menjalankan Bridge produksi tanpa mencatat dan menguji ulang; perbedaan versi adalah sumber bug yang sulit dilacak.

### 2.2 Inisialisasi Project

Di folder `bridge/`:

```text
npm init -y
npm install ws
```

Lalu sunting `package.json` menjadi bentuk §3. `ws` adalah satu-satunya dependency runtime yang dispesifikasikan dokumen ini. Dependency tambahan hanya boleh ditambah dengan alasan tertulis; test memakai `node:test` bawaan sehingga tidak perlu framework test eksternal.

### 2.3 Struktur Folder Bridge (usulan)

```text
bridge/
  package.json
  package-lock.json
  .env.example
  src/
    index.js
    config/
      loadConfig.js
    tikfinity/
      TikFinityConnector.js
      EventReceiver.js
    validation/
      Validator.js
    normalization/
      Normalizer.js
    registry/
      UserRegistry.js
    commands/
      CommandParser.js
    gifts/
      GiftProcessor.js
    queue/
      EventQueue.js
    cooldown/
      CooldownManager.js
    ratelimit/
      RateLimiter.js
    match/
      MatchStateSynchronizer.js
    server/
      GameWebSocketServer.js
    health/
      HealthMonitor.js
    logging/
      Logger.js
  fixtures/
    raw/
    normalized/
    chat/
    gift/
    like/
    connection/
  test/
    Validator.test.js
    Normalizer.test.js
    CommandParser.test.js
    GiftProcessor.test.js
    EventQueue.test.js
    CooldownManager.test.js
    RateLimiter.test.js
    UserRegistry.test.js
    MatchStateSynchronizer.test.js
    GameWebSocketServer.test.js
```

Config bersama berada di `config/*.json` tingkat repo (dokumen 13), bukan disembunyikan di dalam kode.

---

## 3. package.json Contoh Lengkap

```json
{
  "name": "troll-wars-bridge",
  "version": "0.1.0",
  "private": true,
  "description": "TROLL WARS Node.js event bridge: TikFinity -> validation/normalization/queue -> Godot WebSocket protocol",
  "type": "commonjs",
  "main": "src/index.js",
  "engines": {
    "node": ">=24 <25"
  },
  "scripts": {
    "start": "node src/index.js",
    "dev": "node --watch src/index.js",
    "test": "node --test",
    "test:watch": "node --test --watch"
  },
  "dependencies": {
    "ws": "^8.0.0"
  },
  "license": "UNLICENSED"
}
```

Catatan:

- Rentang versi `ws` di atas adalah contoh penulisan; versi persis yang terinstal dikunci oleh `package-lock.json` dan dicatat saat instalasi nyata. Jangan mengklaim versi tertentu sudah teruji sebelum `npm install` dan test benar-benar dijalankan.
- `"type": "commonjs"` adalah pilihan contoh agar `require` sederhana; bila tim memilih ES modules, ubah konsisten di semua file dan test, lalu catat keputusannya. Yang wajib: satu gaya modul saja.
- `engines` menegaskan Node 24; ini peringatan, bukan pengganti verifikasi `node --version`.
- Script `dev` memakai `--watch` bawaan Node; ketersediaan/perilaku flag pada build 24 yang terinstal diverifikasi saat setup. Bila tidak tersedia, `dev` cukup menjalankan `node src/index.js` dan restart manual.

---

## 4. Environment Variables

Bridge membaca konfigurasi operasional dari environment variable dengan default aman lokal. Tidak ada secret yang dikarang: TikFinity auth statusnya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`, jadi tidak ada env var token TikFinity dalam spesifikasi ini.

| Env var | Default | Arti |
|---|---|---|
| `TW_BRIDGE_HOST` | `127.0.0.1` | Bind host server Godot; jangan diubah ke publik tanpa keputusan keamanan tertulis |
| `TW_BRIDGE_PORT` | `8765` | Port server Godot (kanonis) |
| `TW_TIKFINITY_URL` | `ws://127.0.0.1:21213/` | URL Event API TikFinity (community-verified, officially unverified) |
| `TW_CONFIG_DIR` | `../config` relatif terhadap `bridge/` | Folder `config/*.json` |
| `TW_LOG_LEVEL` | `info` | `debug` / `info` / `warn` / `error` |
| `TW_RECORD_FIXTURES` | `0` | `1` hanya saat perekaman fixture manual (dokumen 10) |
| `TW_FIXTURE_DIR` | `fixtures` | Folder fixture |
| `TW_NODE_ENV` | `development` | `development` / `production` untuk perilaku log |

Aturan:

- `.env.example` berisi nama var dan default non-rahasia; file `.env` nyata tidak di-commit.
- Nilai env yang invalid (port bukan angka, URL rusak) membuat startup gagal dengan pesan jelas, bukan berjalan setengah.
- Port dan URL default tidak boleh diam-diam berbeda dari kanonis; mengubahnya adalah keputusan operator yang tercatat.

---

## 5. Startup Dev dan Production

### 5.1 Development

```text
cd bridge
npm install
npm test
npm run dev
```

Urutan startup yang dispesifikasikan di `src/index.js`:

1. Muat dan validasi env + config (fallback aman untuk config game, gagal keras untuk env transport yang rusak).
2. Buat Logger, HealthMonitor.
3. Buat UserRegistry, CooldownManager, RateLimiter, EventQueue, MatchStateSynchronizer.
4. Buat Validator, Normalizer, CommandParser, GiftProcessor.
5. Jalankan GameWebSocketServer di `ws://127.0.0.1:8765`; siap menerima Godot lebih dulu.
6. Jalankan TikFinityConnector ke `ws://127.0.0.1:21213/`; kegagalan connect tidak menggagalkan startup, status menjadi degraded dan retry berjalan.
7. Catat ringkasan startup: versi Node, port, URL TikFinity, status config, `protocol_version "1.0"`.

### 5.2 Production (siaran)

```text
cd bridge
npm ci
npm start
```

- `npm ci` memakai `package-lock.json` agar dependency persis sama dengan yang diuji.
- `TW_NODE_ENV=production`, `TW_LOG_LEVEL=info`, `TW_RECORD_FIXTURES=0`.
- Bridge dijalankan sebelum/sesudah Godot sama-sama boleh: Godot reconnect, Bridge menerima kapan pun. Urutan yang disarankan operator: TikFinity → Bridge → Godot → OBS capture → mulai LIVE.
- Menghentikan Bridge: sinyal terminasi ditangani anggun (tutup server, catat status akhir); Godot akan masuk RECONNECTING.

### 5.3 Logging Startup dan Operasional

Log terstruktur satu baris JSON per catatan, minimal field: `timestamp`, `level`, `component`, `message`, dan konteks (`event_id`, `event_type`, alasan drop) bila ada. Isi chat mentah dan raw payload tidak masuk log normal; raw hanya ke fixture saat mode perekaman aktif dan sesudah sanitasi.

---

## 6. Empat Belas Komponen

Konvensi tiap komponen: nama file, class/module, public functions, input, output, data structure, error handling, unit test.

### 6.1 TikFinity Connector

- **File:** `src/tikfinity/TikFinityConnector.js`
- **Class/module:** `class TikFinityConnector extends EventEmitter`
- **Purpose:** Klien WebSocket ke TikFinity Desktop Event API; reconnect dengan backoff.
- **Public functions:** `constructor({ url, logger })`, `connect()`, `disconnect()`, `getStatus() -> { state, since, attempts }`; memancarkan event `message(rawText)`, `statusChanged(status)`, `error(err)`.
- **Input:** URL default `ws://127.0.0.1:21213/`; frame dari TikFinity.
- **Output:** Raw text frame diteruskan apa adanya ke EventReceiver; status koneksi ke HealthMonitor.
- **Data structure:** Status `{ state: "disconnected"|"connecting"|"connected", since, attempts, lastError }`.
- **Processing flow:** Connect → open = connected, attempts reset → message diteruskan → close/error = disconnected, jadwalkan reconnect backoff (usulan 1,2,4,8 maks 15 dtk + jitter) → ulangi sampai `disconnect()` manual.
- **Validation:** Connector tidak memvalidasi isi payload; itu tugas Validator. Ia hanya memastikan frame diteruskan sebagai teks; frame binary dicatat dan diteruskan sebagai penanda invalid atau dibuang dengan log, sesuai keputusan implementasi yang dicatat.
- **Error handling:** Error koneksi tidak pernah melempar keluar proses; semua ditangkap, dicatat, dijadwalkan retry.
- **Edge:** TikFinity belum jalan saat Bridge start adalah keadaan normal, bukan kegagalan startup.
- **Unit test:** Dengan server `ws` palsu lokal: connect sukses memancarkan status connected; server menutup → status disconnected dan retry terjadwal; pesan server diteruskan utuh; `disconnect()` menghentikan retry.
- **Status verifikasi:** Endpoint community-verified, officially `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; auth `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` — connector tidak mengirim kredensial apa pun.

### 6.2 Event Receiver

- **File:** `src/tikfinity/EventReceiver.js`
- **Class/module:** `class EventReceiver`
- **Purpose:** Pintu masuk tunggal raw message; memberi cap waktu penerimaan dan `event_id` internal; mode perekaman fixture.
- **Public functions:** `constructor({ validator, normalizer, logger, recordFixtures, fixtureDir })`, `handleRaw(rawText) -> Promise<result>`, `getStats()`.
- **Input:** Raw text dari TikFinityConnector.
- **Output:** Hasil pipeline: `accepted` (normalized event), `dropped` + alasan; normalized event diteruskan ke tahap berikutnya (registry/parser/gift processor) lewat callback/event yang dirakit di `index.js`.
- **Data structure:** `receivedAt` timestamp ISO + waktu monotonik internal; statistik `{ received, accepted, dropped }`.
- **Processing flow:** Cap waktu → bila mode fixture, simpan raw tersanitasi ke `fixtures/raw/` → parse JSON → Validator → Normalizer → teruskan.
- **Error handling:** JSON tidak bisa di-parse = drop + log + statistik; tidak pernah throw ke connector.
- **Unit test:** Raw valid diteruskan; raw bukan JSON di-drop; mode fixture menulis file; mode non-fixture tidak menulis raw.

### 6.3 Validator

- **File:** `src/validation/Validator.js`
- **Class/module:** `class Validator`
- **Purpose:** Memastikan envelope dan field wajib sesuai schema yang **sudah terbukti**.
- **Public functions:** `validateEnvelope(parsed) -> { ok, reason }`, `validateEvent(parsed) -> { ok, reason, eventType }`.
- **Input:** Objek hasil parse JSON.
- **Output:** Keputusan valid/invalid + alasan yang stabil untuk metrik (mis. `not_object`, `missing_event`, `event_not_string`, `missing_data`, `data_not_object`, `unknown_event`, `missing_field:<name>`).
- **Data structure:** Daftar event dikenal awal: `chat`, `gift`, `subscribe` (teramati komunitas). Event lain ditolak sebagai `unknown_event` sampai fixture membuktikannya.
- **Validation berlapis:** Objek bukan null/array → `event` string non-kosong → `data` object → event dikenal → field wajib per tipe **hanya bila sudah terbukti dari fixture** (dokumen 12). Sebelum fixture ada, validator tidak mengarang field wajib di dalam `data`.
- **Error handling:** Tidak throw untuk input penonton; selalu mengembalikan keputusan.
- **Unit test:** Matriks input rusak: null, array, string, `{}` , `{event:123,data:{}}`, `{event:"chat"}` tanpa data, event tak dikenal, envelope valid.

### 6.4 Normalizer

- **File:** `src/normalization/Normalizer.js`
- **Class/module:** `class Normalizer`
- **Purpose:** Mengubah payload teramati menjadi format internal seragam (dokumen 12).
- **Public functions:** `normalize(parsed, receivedAt) -> normalizedEvent | { dropped, reason }`, `normalizeUser(rawUser)`, `normalizeTimestamp(...)`.
- **Input:** Payload lolos Validator + waktu penerimaan Bridge.
- **Output:** `{ event_id, source: "tikfinity", type, received_at, user: { id, username }, data: {...} }`.
- **Data structure:** Schema per tipe di dokumen 12; field yang belum terbukti tidak diisi karangan — bila field sumber tidak ada, hasil normalisasi menandai kekurangan itu dan event dapat di-drop sesuai aturan dokumen 12.
- **Processing flow:** Petakan `event` → `type` internal; ekstrak identitas user dari field yang **terbukti**; salin isi relevan (teks chat, info gift) dari field terbukti; buang field tak dikenal dari format internal (boleh dicatat debug).
- **Error handling:** Identitas user tidak dapat ditentukan → drop dengan alasan `missing_user_identity` untuk event yang membutuhkan user; tidak membuat user palsu.
- **Unit test:** Fixture normalized contoh per tipe; input tanpa identitas di-drop; timestamp penerimaan selalu dari Bridge; field tak dikenal tidak bocor ke output.
- **Status verifikasi:** Pemetaan field `data` adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture aktual direkam; kode pemetaan ditulis/diperbarui dari fixture, bukan dari tebakan.

### 6.5 User Registry

- **File:** `src/registry/UserRegistry.js`
- **Class/module:** `class UserRegistry`
- **Purpose:** Mengingat penonton yang pernah berinteraksi; antrean tak terbatas; status aktif maks 24 (12 per tim) dikoordinasikan dengan Godot.
- **Public functions:** `upsertUser(user) -> entry`, `getUser(userId)`, `setTeam(userId, team)`, `enqueue(userId)`, `promoteNext(team) -> entry|null`, `markActive(userId)`, `markLeft(userId)`, `getActiveCount(team?)`, `getQueueLength()`, `snapshot()`.
- **Input:** User ternormalisasi dari setiap event; keputusan join/team dari CommandParser; konfirmasi aktif dari Godot.
- **Output:** Entry registry; kandidat promosi dari antrean.
- **Data structure:** `Map<userId, { user_id, username, team, status, joined_at, last_seen_at }>`; antrean FIFO per tim/netral sesuai aturan promosi.
- **Validation:** `team` hanya `RED`/`BLUE`/`null`; promosi tidak melebihi 12 aktif per tim.
- **Error handling:** Operasi user tak dikenal mengembalikan null/false + log debug; tidak throw.
- **Edge:** Username berubah → label diperbarui, `user_id` tetap kunci. User yang sama join berkali-kali tidak menggandakan entry.
- **Unit test:** Upsert idempoten; antrean FIFO; batas 12 per tim; markLeft membebaskan slot; snapshot tidak membocorkan referensi internal yang bisa diubah pemanggil.

### 6.6 Command Parser

- **File:** `src/commands/CommandParser.js`
- **Class/module:** `class CommandParser`
- **Purpose:** Mengenali perintah chat kanonis dan mengubahnya menjadi niat game.
- **Public functions:** `parse(normalizedChatEvent) -> { kind: "command", command, args } | { kind: "chat" } | { kind: "invalid_command", reason }`.
- **Input:** Normalized event tipe chat dengan teks.
- **Output:** Perintah terstruktur: `JOIN`, `RED`, `BLUE`, `TROLL`, `COUNTER`, `REVENGE`, `VOTE` dengan argumen username untuk VOTE.
- **Aturan parse:**
  - Case-insensitive; spasi tepi diabaikan; prefix `!` diterima dan dibuang (`!join` = `JOIN`).
  - Perintah harus kata pertama yang utuh; `JOINING` bukan `JOIN`.
  - `VOTE <username>`: tepat satu argumen username; tanpa argumen = invalid; argumen berlebih ditangani eksplisit (invalid atau ambil pertama — keputusan dicatat dan diuji).
  - Chat biasa bukan perintah: dikembalikan sebagai `chat` untuk kemungkinan activity, bukan error.
- **Validation fase:** Parser murni mengenali bentuk; kelayakan fase diperiksa bersama MatchStateSynchronizer di pipeline, bukan di parser.
- **Error handling:** Teks kosong/bukan string → `invalid_command`/`chat` sesuai aturan; tidak throw.
- **Unit test:** Semua perintah dalam huruf besar/kecil/campuran, dengan dan tanpa `!`, VOTE valid/tanpa argumen, kata mirip perintah, chat biasa, teks kosong.

### 6.7 Gift Processor

- **File:** `src/gifts/GiftProcessor.js`
- **Class/module:** `class GiftProcessor`
- **Purpose:** Memetakan gift ternormalisasi ke tier 1–4 dan prank kanonis memakai config (dokumen 13).
- **Public functions:** `constructor({ giftConfig, prankConfig, logger })`, `process(normalizedGiftEvent, context) -> { kind: "gift_effect", tier, prank_id, target } | { kind: "unknown_gift" } | { kind: "rejected", reason }`, `reloadConfig(newConfig)`.
- **Input:** Normalized gift event; konteks pertandingan (fase, rival, tim) dari MatchStateSynchronizer/Registry.
- **Output:** Niat efek gift siap cooldown/queue; atau unknown/rejected.
- **Data structure:** Peta gift→tier dari config; daftar prank per tier; aturan targeting.
- **Validation:** Gift tak dikenal **tidak crash**: dicatat, statistik unknown naik, tidak ada efek (atau efek aman bila config eksplisit mengaturnya). Tier di luar 1–4 dari config invalid ditolak saat load config.
- **Streak/repeat:** Perilaku gift beruntun `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`; processor tidak mengasumsikan field streak. Bila fixture membuktikan field repeat, aturan penggabungan ditambah beserta test.
- **Error handling:** Config rusak saat reload → config lama tetap dipakai + log error.
- **Unit test:** Gift dikenal per tier; gift tak dikenal tidak throw; targeting rival; reload config valid/invalid; tidak ada output skor dari jalur gift.

### 6.8 Event Queue

- **File:** `src/queue/EventQueue.js`
- **Class/module:** `class EventQueue`
- **Purpose:** Antrean prioritas menuju Godot dengan kapasitas dan TTL kanonis.
- **Public functions:** `constructor({ maxSize = 500, ttlMs = 30000 })`, `enqueue(item) -> { accepted, reason }`, `dequeue() -> item|null`, `peek()`, `size()`, `purgeExpired(now) -> count`, `clear()`, `getStats()`.
- **Input:** Item `{ event_id, priority, enqueued_at, message }` dengan priority salah satu SYSTEM, MATCH_STATE, GIFT, PLAYER_COMMAND, COMMUNITY, COSMETIC.
- **Output:** Item prioritas tertinggi yang belum kedaluwarsa; FIFO di dalam prioritas yang sama.
- **Data structure:** Antrean per tingkat prioritas atau heap stabil; statistik `{ enqueued, dequeued, droppedFull, droppedExpired }`.
- **Aturan kapasitas:** Penuh (500) → item prioritas rendah baru ditolak; SYSTEM tidak pernah ditolak karena COSMETIC/COMMUNITY memenuhi antrean (korbankan prioritas terendah/tertua sesuai aturan yang diuji). Aturan persis pengorbanan ditulis di kode + test, konsisten dengan dokumen 07.
- **TTL:** Item berumur > 30 detik saat akan diambil dibuang, bukan dikirim terlambat. Waktu memakai jam monotonik yang dapat disuntikkan untuk test.
- **Error handling:** Priority tak dikenal ditolak saat enqueue dengan alasan jelas.
- **Unit test:** Urutan prioritas, FIFO seprioritas, kapasitas 500, pengorbanan prioritas rendah, TTL kedaluwarsa, purge, statistik.

### 6.9 Cooldown Manager

- **File:** `src/cooldown/CooldownManager.js`
- **Class/module:** `class CooldownManager`
- **Purpose:** Menegakkan cooldown kanonis.
- **Public functions:** `check(key, action) -> { allowed, retryAfterMs }`, `record(key, action)`, `checkAndRecord(key, action)`, `reset(key?)`, `prune(now)`.
- **Aturan kanonis:**
  - Join: 5 detik per pemain.
  - Prank: 8 detik per pengirim.
  - Counter window: 5 detik (jendela kesempatan, dikoordinasikan dengan state pertandingan).
  - Revenge: 1x per fase per pemain (bukan sekadar timer; kunci mencakup fase/pertandingan).
  - Gift tier: tier 1 = 5, tier 2 = 10, tier 3 = 20, tier 4 = 45 detik.
  - Community Chaos: cooldown 60 detik sesudah trigger (dikelola bersama like meter).
- **Data structure:** `Map<key, Map<action, nextAllowedAtMonotonic>>`; kunci adalah user_id atau kunci global untuk chaos.
- **Error handling:** Action tak dikenal adalah bug pemanggil: ditolak + log error, bukan diam-diam diizinkan.
- **Edge:** Jam monotonik agar perubahan jam dinding tidak membuka/menutup cooldown secara ajaib; entry lama di-prune agar Map tidak tumbuh tanpa batas selama LIVE panjang.
- **Unit test:** Setiap aturan kanonis dengan jam palsu; batas tepat pada detik cooldown; revenge kedua dalam fase sama ditolak, fase berikut diizinkan; prune.

### 6.10 Rate Limiter

- **File:** `src/ratelimit/RateLimiter.js`
- **Class/module:** `class RateLimiter`
- **Purpose:** Membatasi laju global dan per user agar banjir chat/gift tidak menenggelamkan queue/Godot.
- **Public functions:** `constructor({ limits })`, `allow(scopeKey, kind) -> { allowed, retryAfterMs }`, `getStats()`.
- **Input:** Kunci scope (global/user_id) dan jenis event.
- **Output:** Keputusan izinkan/tolak.
- **Data structure:** Token bucket atau sliding window per scope; pilihan algoritma dicatat di kode. Batas angka persis berasal dari config performance (dokumen 13) dan hasil uji beban; dokumen ini tidak mengarang angka laju final.
- **Hubungan dengan cooldown:** Cooldown adalah aturan gameplay per aksi; rate limiter adalah perlindungan sistem. Keduanya harus lolos.
- **Error handling:** Config batas invalid → fallback aman dari dokumen 13; tidak mematikan limiter diam-diam.
- **Unit test:** Di bawah batas diizinkan, di atas batas ditolak, pulih sesudah jendela lewat, scope user tidak saling memblokir, batas global tetap berlaku.

### 6.11 Match State Synchronizer

- **File:** `src/match/MatchStateSynchronizer.js`
- **Class/module:** `class MatchStateSynchronizer`
- **Purpose:** Menyimpan salinan fase pertandingan dari laporan Godot untuk menyaring perintah/gift lebih awal.
- **Public functions:** `updateFromGodot(matchState)`, `getState() -> { state, phase, phase_ends_at, match_id }`, `canAccept(commandOrKind) -> { allowed, reason }`, `isStale(now) -> bool`.
- **Input:** Pesan MATCH_STATE/SCORE_UPDATE/RESULT dari Godot; snapshot sesudah handshake.
- **Output:** Keputusan kelayakan fase untuk pipeline.
- **Data structure:** State terakhir + timestamp terima; pemetaan state Godot BOOT/CONNECTING/IDLE/CHALLENGE/JOIN/MATCH/REVENGE/FINAL_CHAOS/RESULT/RECONNECTING/ERROR.
- **Aturan contoh:** JOIN/RED/BLUE hanya fase JOIN (dan aturan antrean di luar fase bila gameplay mengizinkan — keputusan eksplisit); TROLL pada MATCH; COUNTER dalam counter window; REVENGE pada REVENGE; VOTE pada jendela voting; gift effect pada fase yang mengizinkan prank.
- **Validation:** State tak dikenal dari Godot dicatat dan tidak menimpa state baik terakhir.
- **Edge:** Godot putus → state ditandai stale; pipeline menjadi konservatif (tolak perintah fase-spesifik) sampai snapshot baru tiba.
- **Catatan kepemilikan:** Godot adalah sumber kebenaran; synchronizer tidak menjalankan timer fase sendiri untuk mengubah state.
- **Unit test:** Transisi laporan valid, state tak dikenal ditolak, canAccept per fase, stale sesudah putus.

### 6.12 Game WebSocket Server

- **File:** `src/server/GameWebSocketServer.js`
- **Class/module:** `class GameWebSocketServer extends EventEmitter`
- **Purpose:** Server `ws` untuk Godot di `ws://127.0.0.1:8765`; protokol dokumen 11.
- **Public functions:** `constructor({ host, port, logger })`, `listen() -> Promise`, `close() -> Promise`, `sendMessage(eventType, payload) -> bool`, `isGodotConnected() -> bool`; event `godotConnected`, `godotDisconnected`, `message(message)`.
- **Input:** Koneksi Godot; pesan HELLO/ACK/ERROR/PONG/MATCH_STATE/SCORE_UPDATE/RESULT.
- **Output:** Pesan protokol dari queue: WELCOME, PLAYER_JOIN, PRANK_TRIGGER, GIFT_EFFECT, MATCH_STATE, PING, dll.
- **Data structure:** Satu sesi Godot aktif; `session_id`; peta `event_id` terkirim menunggu ACK; waktu PONG terakhir.
- **Processing flow:** Terima koneksi → tunggu HELLO dengan `protocol_version "1.0"` → kirim WELCOME + snapshot → pompa queue ke Godot → catat ACK/ERROR → heartbeat PING berkala → putus = tandai, hentikan pompa, queue menahan dalam TTL.
- **Validation:** Pesan Godot tanpa envelope protokol valid ditolak dengan ERROR bila memungkinkan; versi salah menolak sesi.
- **Edge:** Koneksi Godot kedua saat sesi aktif: ditolak atau menggantikan sesuai aturan dokumen 11; tidak pernah dua sesi menerima event.
- **Error handling:** Port 8765 sudah dipakai → startup gagal dengan pesan jelas yang menyebut port; bukan diam-diam pindah port.
- **Unit test:** Klien `ws` uji: handshake benar/salah versi, kirim/terima pesan, ACK dicatat, heartbeat, koneksi kedua, port bentrok.

### 6.13 Health Monitor

- **File:** `src/health/HealthMonitor.js`
- **Class/module:** `class HealthMonitor`
- **Purpose:** Mengumpulkan dan melaporkan kesehatan Bridge.
- **Public functions:** `constructor({ logger, intervalMs })`, `registerSource(name, fn)`, `getHealth() -> object`, `start()`, `stop()`.
- **Input:** Status dari TikFinityConnector, GameWebSocketServer, EventQueue, statistik drop.
- **Output:** Objek kesehatan + log berkala: status TikFinity, status Godot, panjang queue, laju event, drop per alasan, uptime, reconnect terakhir.
- **Data structure:** Snapshot terakhir per sumber; tidak menyimpan raw payload.
- **Error handling:** Sumber health yang throw tidak menjatuhkan monitor; dicatat sebagai sumber error.
- **Batas:** Tidak membuka port publik. Bila kelak ada endpoint health, ia hanya lokal dan dispesifikasikan terpisah.
- **Unit test:** Agregasi sumber, sumber error ditangani, start/stop interval bersih.

### 6.14 Logger

- **File:** `src/logging/Logger.js`
- **Class/module:** `class Logger` / factory `createLogger({ level, component })`
- **Purpose:** Log terstruktur konsisten semua komponen.
- **Public functions:** `debug(message, context)`, `info(message, context)`, `warn(message, context)`, `error(message, context)`, `child(component)`.
- **Input:** Pesan + konteks objek.
- **Output:** Satu baris JSON per catatan ke stdout (dan file bila operator mengarahkan output proses).
- **Data structure:** `{ timestamp, level, component, message, ...context }`.
- **Aturan:** Level dari `TW_LOG_LEVEL`; konteks tidak boleh memuat raw payload penuh/chat mentah pada log normal; tidak ada secret.
- **Error handling:** Konteks yang tidak bisa di-serialize tidak meng-crash logger; diganti penanda aman.
- **Unit test:** Format JSON valid, filter level, child component, konteks sirkular tidak crash.

---

## 7. Pipeline Perakitan (`src/index.js`)

```text
TikFinityConnector
  -> EventReceiver (cap waktu, fixture opsional)
  -> Validator (envelope + event dikenal + field terbukti)
  -> Normalizer (format internal dokumen 12)
  -> UserRegistry.upsertUser
  -> cabang:
       chat  -> CommandParser -> MatchStateSynchronizer.canAccept
       gift  -> GiftProcessor  -> MatchStateSynchronizer.canAccept
       like  -> LikeMeter (bagian pipeline; lihat catatan)
       lain  -> notifikasi cosmetic/community bila terbukti ada
  -> CooldownManager
  -> RateLimiter
  -> EventQueue (prioritas + TTL)
  -> GameWebSocketServer (pompa saat Godot connected + handshake selesai)
  -> Godot -> ACK/ERROR -> catat hasil, perbarui MatchStateSynchronizer
```

Catatan like meter: akumulasi 500 like = Community Chaos, reset, cooldown 60 detik. Mekanisme menghitung like dari payload adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` (apakah per event, per jumlah, atau total kumulatif). Implementasi like meter menunggu fixture; sampai itu, jangan mengarang field jumlah like. Penempatan kodenya dapat berupa modul kecil di pipeline, tetapi perilakunya mengikuti dokumen 12/13.

Aturan pipeline:

- Setiap penolakan memiliki alasan stabil dan masuk statistik drop.
- Event yang lolos queue tetapi Godot belum connect tetap menua dan kedaluwarsa pada TTL 30 detik.
- Pesan SYSTEM/MATCH_STATE tidak menunggu di belakang banjir COSMETIC.
- Tidak ada tahap pipeline yang throw karena input penonton.

---

## 8. Data Structure Ringkas

Normalized event (detail dokumen 12):

```json
{
  "event_id": "evt_...",
  "source": "tikfinity",
  "type": "gift",
  "received_at": "2026-12-26T11:31:57.000Z",
  "user": { "id": "user-id", "username": "nama" },
  "data": {}
}
```

Queue item:

```json
{
  "event_id": "evt_...",
  "priority": "GIFT",
  "enqueued_at_monotonic_ms": 123456,
  "message": {
    "protocol_version": "1.0",
    "event_id": "evt_...",
    "event_type": "GIFT_EFFECT",
    "timestamp": "2026-12-26T11:31:57.000Z",
    "payload": {}
  }
}
```

---

## 9. Error Handling Global

- `uncaughtException`/`unhandledRejection`: catat dengan stack, lalu keluar terkendali atau tetap hidup sesuai kebijakan yang dicatat; yang dilarang adalah mati diam-diam tanpa log. Untuk siaran, kebijakan yang disarankan: error tak terduga di pipeline event diisolasi per event; error tak terduga di luar pipeline menghentikan proses agar operator menyadari dan menjalankan ulang, sementara Godot masuk RECONNECTING.
- Semua handler WebSocket (`error`, `close`) terpasang; tidak ada socket tanpa handler error.
- Startup gagal keras untuk: port bentrok, env transport invalid, folder config tidak ditemukan. Startup tidak gagal untuk: TikFinity belum jalan, Godot belum connect.

---

## 10. Pengujian (`node:test`)

- Jalankan: `npm test` (`node --test`).
- Setiap komponen §6 memiliki file test pasangannya di `bridge/test/`.
- Test memakai jam palsu yang disuntikkan untuk cooldown/TTL/rate limit; tidak menunggu detik nyata.
- Test jaringan memakai server/klien `ws` lokal di port acak bebas, bukan 21213/8765 produksi.
- Fixture normalized di `fixtures/normalized/` dipakai sebagai input test normalizer/parser/gift processor. Fixture raw hasil perekaman nyata adalah sumber schema; fixture contoh buatan tangan harus dilabeli contoh, bukan bukti payload TikFinity.
- Target cakupan bukan angka karangan: yang wajib adalah setiap aturan kanonis (queue 500/TTL/prioritas, cooldown 5/8/5/1x/5-10-20-45, perintah, unknown gift tidak crash) memiliki test yang menyebut aturan itu.

---

## 11. Acceptance Criteria

1. `node --version` menunjukkan 24.x; `npm install` memasang `ws`; `npm test` lulus.
2. Bridge start tanpa TikFinity dan tanpa Godot; status degraded tercatat; tidak crash.
3. Godot/klien uji connect ke `ws://127.0.0.1:8765`, handshake `protocol_version "1.0"` berhasil, versi salah ditolak.
4. Payload sampah, event tak dikenal, dan banjir melebihi queue 500 tidak menjatuhkan proses; drop tercatat per alasan.
5. Perintah JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE ter-parse case-insensitive dengan/tanpa `!`.
6. Gift tak dikenal tidak crash; gift dikenal terpetakan ke tier/prank config; tidak ada skor dari gift.
7. Cooldown dan TTL terbukti lewat test jam palsu.
8. Memutus/menyambung TikFinity dan Godot pulih tanpa restart Bridge.
9. Tidak ada field payload TikFinity yang diasumsikan di luar yang terbukti fixture; sisanya berlabel `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

