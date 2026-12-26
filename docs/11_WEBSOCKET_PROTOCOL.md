# 11 — WebSocket Protocol (Node Bridge ↔ Godot) — TROLL WARS

> Protokol internal milik TROLL WARS antara Node Bridge (server) dan Godot 4.4 (klien).
> Alamat: **`ws://127.0.0.1:8765`**, JSON **text frame**, **`protocol_version: "1.0"`**.
> Nilai mengikuti `CANONICAL-CONSTANTS.md`. Bahasa dokumen: Indonesia; identifier: Inggris.
> Protokol ini bukan payload TikFinity dan tidak menirunya.

---

## 1. Purpose dan Prinsip

Protokol ini adalah satu-satunya kontrak antara integrasi platform (Bridge) dan game (Godot).

Prinsip:

1. **Terpisah dari TikFinity.** Empat bentuk data yang berbeda tidak boleh dicampur:
   - Payload TikFinity mentah `{event, data}` — hanya di dalam Bridge, field `data` `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
   - Normalized event internal Bridge — dokumen 12.
   - Message Godot (dokumen ini) — niat game bersih dari Bridge ke Godot dan laporan Godot ke Bridge.
   - Response Godot — ACK/ERROR/PONG/laporan state.
   Payload TikFinity mentah tidak pernah diteruskan ke Godot.
2. **Godot pemilik game state.** Bridge menyaring dan mengantrekan; Godot memutuskan penerapan akhir dan melaporkan state.
3. **Setiap pesan dapat dilacak.** `event_id` unik per pesan; pesan pengubah permainan dijawab ACK/ERROR.
4. **Gagal dengan jelas.** Pesan invalid ditolak dengan ERROR berkode stabil; tidak ada kegagalan diam-diam.
5. **Lokal saja.** Server bind `127.0.0.1:8765`; tidak ada auth karangan untuk protokol lokal ini. Bila kelak Bridge dan Godot dipisah mesin, keamanan transport dispesifikasikan ulang sebelum dilakukan.

---

## 2. Transport dan Format Pesan

- Transport: WebSocket, satu koneksi persisten, JSON text frame UTF-8. Binary frame tidak dipakai; penerima binary frame mencatat dan mengabaikannya/menolaknya.
- Satu pesan WebSocket = satu objek JSON. Tidak ada batching array dalam versi 1.0.
- Ukuran pesan wajar dan dibatasi penerima; batas persis ditetapkan implementasi dan diuji, pesan raksasa ditolak.

Format envelope wajib semua pesan:

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_01JXYZ...",
  "event_type": "PRANK_TRIGGER",
  "timestamp": "2026-12-26T11:31:57.000Z",
  "payload": {}
}
```

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `protocol_version` | string | Ya | Harus persis `"1.0"` pada versi ini |
| `event_id` | string | Ya | Unik per pesan dari pengirim; tidak dipakai ulang untuk pesan berbeda |
| `event_type` | string | Ya | Salah satu message type §6, huruf besar dengan underscore |
| `timestamp` | string ISO 8601 UTC | Ya | Waktu kirim pengirim; untuk pencatatan, bukan untuk urutan |
| `payload` | object | Ya | Isi per message type; boleh `{}` bila memang kosong |

Aturan tambahan:

- Field envelope tak dikenal diabaikan penerima (toleran), kecuali bila mengubah arti pesan.
- `payload` bukan object (mis. string/array/null) adalah invalid.
- Timestamp tidak dipakai untuk memutuskan kedaluwarsa gameplay; TTL queue Bridge memakai jam monotonik Bridge, timer fase memakai jam Godot.

---

## 3. Lifecycle Koneksi

```text
Godot                                   Bridge
  | --- WebSocket connect ------------> |  (TCP/WebSocket open)
  | --- HELLO ------------------------> |  validasi protocol_version
  | <-- WELCOME ----------------------- |  session_id diberikan
  | <-- MATCH_STATE (snapshot) -------- |  sinkronisasi awal
  | <== pesan game + ACK/ERROR =======> |  fase aktif
  | <-- PING ---- PONG -------------->  |  heartbeat berkala
  | --- close / koneksi putus --------> |  sesi ditandai berakhir
  |     (backoff, connect lagi)         |
  | --- HELLO (sesi baru) ------------> |  WELCOME + snapshot lagi
```

Aturan lifecycle:

- Bridge hanya melayani **satu sesi Godot aktif**. Koneksi kedua saat sesi aktif: Bridge menolak koneksi baru dengan ERROR/close beralasan jelas, atau menggantikan sesi lama — pilihan perilaku ditetapkan implementasi, dicatat, dan diuji; yang dilarang adalah dua sesi sama-sama menerima event game.
- Sebelum HELLO/WELCOME selesai, Bridge tidak mengirim pesan game; event penonton menumpuk di queue dengan TTL 30 detik.
- Godot yang belum menerima WELCOME tidak menganggap dirinya connected, walaupun socket terbuka.
- Penutupan normal oleh operator (Godot ditutup) dan putus tak terduga ditangani jalur yang sama: sesi berakhir, queue menahan dalam TTL, reconnect diterima kapan pun.

---

## 4. Handshake HELLO / WELCOME

### HELLO (Godot → Bridge)

Payload:

```json
{
  "client": "godot",
  "client_version": "0.1.0",
  "capabilities": ["prank", "scoring", "result"]
}
```

- `client` wajib, bernilai `"godot"`.
- `client_version` wajib, versi build game untuk pencatatan kompatibilitas.
- `capabilities` opsional; daftar kemampuan yang didukung build ini. Bridge tidak mengirim message type di luar kemampuan yang dinyatakan bila daftar ini dipakai; aturan pemakaiannya dicatat saat implementasi.

### WELCOME (Bridge → Godot)

Payload:

```json
{
  "session_id": "sess_01JXYZ...",
  "server": "troll-wars-bridge",
  "server_version": "0.1.0",
  "server_time": "2026-12-26T11:31:57.000Z",
  "tikfinity_status": "connected"
}
```

- `session_id` wajib, unik per sesi.
- `tikfinity_status` wajib: `connected` / `connecting` / `disconnected`, agar Godot menampilkan indikator integrasi sejak awal.
- Sesudah WELCOME, Bridge segera mengirim `MATCH_STATE` snapshot.

### Penolakan handshake

- `protocol_version` bukan `"1.0"` → Bridge mengirim `ERROR` kode `UNSUPPORTED_PROTOCOL_VERSION`, lalu menutup koneksi. Godot masuk ERROR dengan pesan jelas dan tidak reconnect membabi buta.
- HELLO tidak tiba dalam batas waktu wajar sesudah socket open → Bridge menutup koneksi. Batas persis adalah keputusan implementasi yang diuji.
- Pesan game sebelum HELLO → ERROR `HANDSHAKE_REQUIRED`.

---

## 5. Validation, Error Response, Heartbeat, Reconnection, Duplikat, Ordering

### 5.1 Validation (kedua arah)

Penerima memeriksa berurutan:

1. Frame adalah text dan JSON valid berupa objek.
2. Envelope lengkap: `protocol_version`, `event_id`, `event_type`, `timestamp`, `payload` object.
3. `protocol_version == "1.0"`.
4. `event_type` dikenal dan arahnya benar (mis. Godot tidak mengirim PRANK_TRIGGER ke Bridge).
5. Field payload wajib per message type ada dan bertipe benar (§6).
6. Nilai enum valid (tim hanya RED/BLUE, prank hanya 12 prank kanonis, tier 1–4, state hanya daftar kanonis).

Gagal validasi: balas `ERROR` bila `event_id` dapat dibaca; bila envelope rusak total, catat dan abaikan/tutup sesuai tingkat kerusakan. Pesan invalid tidak pernah diterapkan sebagian.

### 5.2 Error response

`ERROR` payload:

```json
{
  "in_reply_to": "evt_01JXYZ...",
  "code": "INVALID_PAYLOAD",
  "message": "payload.target_user_id is required"
}
```

Kode error stabil yang dispesifikasikan:

| Code | Arti |
|---|---|
| `UNSUPPORTED_PROTOCOL_VERSION` | Versi protokol tidak cocok |
| `HANDSHAKE_REQUIRED` | Pesan game sebelum HELLO/WELCOME |
| `INVALID_ENVELOPE` | Envelope tidak lengkap/bertipe salah |
| `UNKNOWN_EVENT_TYPE` | `event_type` tidak dikenal |
| `INVALID_PAYLOAD` | Field payload wajib hilang/salah tipe/enum invalid |
| `DUPLICATE_EVENT` | `event_id` sudah pernah diterapkan |
| `STATE_REJECTED` | State pertandingan tidak mengizinkan aksi ini |
| `TARGET_NOT_FOUND` | Target pemain tidak aktif di arena |
| `ARENA_FULL` | Arena/tim penuh untuk join |
| `EFFECT_LIMIT` | 12 efek aktif sudah tercapai |
| `COOLDOWN` | Aksi ditolak cooldown (bila Godot yang menegakkan) |
| `INTERNAL_ERROR` | Kesalahan tak terduga penerima; detail hanya di log penerima |

`message` adalah penjelasan manusiawi singkat; logika penerima tidak boleh bergantung pada teks `message`, hanya pada `code`.

### 5.3 ACK

`ACK` payload:

```json
{
  "in_reply_to": "evt_01JXYZ...",
  "status": "applied"
}
```

`status`: `applied` (diterapkan), `duplicate` (sudah pernah diterapkan, tidak diulang), `ignored` (valid tetapi tidak relevan, mis. notifikasi cosmetic yang dilewati). Penolakan memakai `ERROR`, bukan ACK.

Pesan yang wajib di-ACK/ERROR oleh Godot: PLAYER_JOIN, PLAYER_LEAVE, TEAM_SELECT, PRANK_TRIGGER, COUNTER_TRIGGER, REVENGE_TRIGGER, GIFT_EFFECT, COMMUNITY_CHAOS, MATCH_STATE perintah bila ada. LIKE_METER bersifat update tampilan frekuensi tinggi: boleh tanpa ACK per pesan agar tidak membanjiri; aturan ini dicatat dan konsisten di kedua sisi.

### 5.4 Ping/Pong heartbeat

- Bridge mengirim `PING` berkala (usulan tiap 10 detik) dengan payload `{ "server_time": "..." }`.
- Godot membalas `PONG` dengan payload `{ "in_reply_to": "<event_id PING>", "client_time": "..." }`.
- Godot juga boleh mengirim PING dan Bridge membalas PONG dengan bentuk sama; arah utama adalah Bridge → Godot.
- Bila PONG tidak tiba dalam batas wajar (usulan 2x interval), Bridge menandai sesi mati dan menutupnya; Godot yang tidak menerima PING dalam batas serupa menganggap koneksi mati dan reconnect. Angka persis adalah keputusan implementasi yang diuji di kedua sisi agar tidak saling memutus saat frame game berat sesaat.

### 5.5 Reconnection backoff

- Godot reconnect dengan backoff eksponensial + jitter: usulan 1, 2, 4, 8, maks 15 detik.
- Setiap reconnect adalah sesi baru: HELLO baru, `session_id` baru, snapshot MATCH_STATE baru.
- Bridge tidak mengirim ulang pesan game lama yang belum di-ACK secara membabi buta. Pesan yang masih dalam queue dan belum kedaluwarsa (TTL 30 detik) boleh dikirim ke sesi baru; pesan yang sudah terkirim tetapi ACK-nya hilang tidak diterapkan ulang oleh Godot berkat deteksi duplikat `event_id` selama Godot yang sama masih hidup. Bila Godot restart, state dibangun ulang dari snapshot dan registry Bridge; prank lama tidak diputar ulang.
- Selama putus, Godot menampilkan RECONNECTING dan meneruskan pertandingan lokal sesuai dokumen 08.

### 5.6 Duplicate detection

- Pengirim menjamin `event_id` unik per pesan.
- Godot menyimpan `event_id` pesan pengubah permainan yang sudah diterapkan selama sesi/pertandingan berjalan (dengan batas ukuran wajar) dan menjawab duplikat dengan ACK `duplicate` atau ERROR `DUPLICATE_EVENT` secara konsisten.
- Bridge menyimpan `event_id` terkirim dan status ACK-nya untuk pencatatan; ACK duplikat diabaikan dengan log debug.
- Deteksi duplikat tidak menggantikan cooldown: dua gift berbeda adalah dua `event_id` berbeda dan diatur cooldown/rate limit.

### 5.7 Ordering

- Satu koneksi WebSocket di atas TCP menyampaikan pesan berurutan sesuai kirim per arah. Protokol mengandalkan urutan ini dan tidak menambahkan nomor urut wajib pada versi 1.0.
- Prioritas queue Bridge (SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC) berarti urutan kirim ke Godot adalah urutan prioritas, bukan urutan tiba dari TikFinity. Ini disengaja.
- Godot menerapkan pesan sesuai urutan terima; tidak menata ulang.
- Timestamp tidak dipakai untuk menata ulang pesan.

---

## 6. Tabel Seluruh Message Type

Kolom: nama, pengirim → penerima, tujuan, required/optional fields (payload), validation, expected response, failure behavior.

| Message type | Arah | Tujuan | Required fields | Optional fields | Validation | Expected response | Failure behavior |
|---|---|---|---|---|---|---|---|
| HELLO | Godot → Bridge | Memulai sesi, negosiasi versi | `client`, `client_version` | `capabilities` | Envelope, `protocol_version "1.0"`, `client=="godot"` | WELCOME + MATCH_STATE | ERROR + close bila versi salah |
| WELCOME | Bridge → Godot | Menerima sesi | `session_id`, `server`, `server_version`, `server_time`, `tikfinity_status` | — | Godot memeriksa envelope | MATCH_STATE snapshot menyusul | Godot tidak connected bila WELCOME invalid |
| PLAYER_JOIN | Bridge → Godot | Pemain masuk arena/antrean aktif | `user_id`, `username`, `team` | `is_rival_candidate` | Team RED/BLUE; username dibersihkan tampil | ACK applied / ERROR ARENA_FULL | Bridge menandai user tetap antre |
| PLAYER_LEAVE | Bridge → Godot | Pemain keluar arena | `user_id` | `reason` | User dikenal; tak dikenal = ACK ignored | ACK | Tidak crash untuk user tak dikenal |
| TEAM_SELECT | Bridge → Godot | Pemain memilih/berganti tim | `user_id`, `team` | — | Team RED/BLUE; fase mengizinkan; tim tidak penuh | ACK / ERROR STATE_REJECTED/ARENA_FULL | Tim lama dipertahankan |
| PRANK_TRIGGER | Bridge → Godot | Jalankan prank dari perintah TROLL | `prank_id`, `source_user_id`, `target_user_id` | `duration_ms` | Prank termasuk 12 kanonis; target aktif; efek < 12; fase mengizinkan | ACK applied / ERROR TARGET_NOT_FOUND/EFFECT_LIMIT/STATE_REJECTED | Prank tidak dialihkan ke target lain diam-diam |
| COUNTER_TRIGGER | Bridge → Godot | Counter dalam window 5 detik | `source_user_id`, `target_user_id` | `prank_id` balasan | Counter window terbuka; pengirim berhak | ACK / ERROR STATE_REJECTED | Counter hangus, tidak disimpan |
| REVENGE_TRIGGER | Bridge → Godot | Revenge fase REVENGE, 1x/fase/pemain | `source_user_id`, `target_user_id` | `prank_id` | Fase REVENGE; belum memakai revenge fase ini | ACK / ERROR STATE_REJECTED/COOLDOWN | Pemakaian tidak tercatat bila ditolak Godot |
| GIFT_EFFECT | Bridge → Godot | Efek gift tier 1–4 sebagai intervensi komedi | `tier`, `prank_id`, `source_user_id`, `source_username` | `target_user_id`, `gift_label` | Tier 1–4; prank kanonis; efek < 12; tidak ada field skor | ACK applied / ERROR EFFECT_LIMIT | Gift tidak mengubah skor dalam keadaan apa pun |
| LIKE_METER | Bridge → Godot | Update tampilan like meter | `current`, `target` | `cooldown_seconds_left` | Angka non-negatif; target default 500 dari config | Tanpa ACK per pesan (update tampilan) | Nilai invalid diabaikan, tampilan lama dipertahankan |
| COMMUNITY_CHAOS | Bridge → Godot | Like meter penuh, chaos komunitas | `trigger` | `prank_id` chaos | Cooldown chaos 60 dtk ditegakkan Bridge; fase mengizinkan | ACK / ERROR STATE_REJECTED | Chaos tidak memihak skor tim/pemain |
| MATCH_STATE | Dua arah* | Snapshot/laporan fase pertandingan | `state`, `match_id` | `phase_ends_at`, `seconds_left`, `tikfinity_status` | State termasuk daftar kanonis BOOT..ERROR | ACK bila snapshot perintah; laporan Godot dicatat Bridge | State tak dikenal tidak menimpa state baik terakhir |
| SCORE_UPDATE | Godot → Bridge | Laporan skor berjalan | `match_id`, `entries` | `team_scores` | Entries berisi user_id + komponen/total angka | ACK dicatat Bridge (opsional) | Bridge hanya mencatat; tidak menghitung ulang |
| RESULT | Godot → Bridge | Hasil akhir pertandingan | `match_id`, `winner_user_id`, `entries` | `winning_team`, `breakdown` | Breakdown konsisten Challenge/Voting/Counter/Activity | ACK dicatat Bridge (opsional) | Bridge mencatat untuk log/statistik |
| VOTE_CAST | Bridge → Godot | Suara voting penonton | `voter_user_id`, `target_user_id` | — | Target peserta valid; jendela voting terbuka | ACK / ERROR STATE_REJECTED | Vote invalid tidak dihitung |
| SYSTEM_NOTICE | Bridge → Godot | Pemberitahuan status integrasi/sistem | `notice`, `tikfinity_status` | `message` | Notice dikenal, mis. `tikfinity_disconnected` | Tanpa ACK wajib; indikator diperbarui | Notice tak dikenal dicatat dan diabaikan |
| PING | Dua arah (utama Bridge → Godot) | Heartbeat | `server_time` atau `client_time` sesuai arah | — | Envelope valid | PONG | Tanpa PONG = sesi mati (§5.4) |
| PONG | Dua arah | Balasan heartbeat | `in_reply_to` | `client_time`/`server_time` | `in_reply_to` merujuk PING terkirim | — | PONG tak dikenal dicatat debug |
| ACK | Dua arah (utama Godot → Bridge) | Konfirmasi penerapan | `in_reply_to`, `status` | `detail` | Status applied/duplicate/ignored | — | ACK untuk event tak dikenal dicatat debug |
| ERROR | Dua arah | Penolakan berkode | `code`, `message` | `in_reply_to` | Code termasuk daftar §5.2 | — (ERROR tidak dibalas ERROR) | Penerima mencatat dan tidak mengulang pesan yang sama membabi buta |

\* MATCH_STATE dua arah dengan kepemilikan jelas: Godot → Bridge adalah laporan kebenaran; Bridge → Godot sesudah handshake adalah snapshot sinkronisasi awal berdasarkan laporan terakhir yang Bridge miliki, dan Godot tetap menang bila berbeda. Bridge tidak memerintah Godot berganti fase lewat MATCH_STATE dalam versi 1.0; perintah operator mulai pertandingan adalah input lokal Godot kecuali kelak dispesifikasikan sebagai message type tersendiri.

Catatan VOTE_CAST dan SYSTEM_NOTICE: keduanya ditambahkan karena perintah VOTE dan status integrasi membutuhkan jalur eksplisit; keduanya bagian dari protokol internal kita, bukan klaim tentang TikFinity.

Nilai enum kanonis yang dirujuk tabel:

- State: BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR. MATCH = TROLL_BATTLE.
- Tim: RED, BLUE.
- Prank: GIANT_HEAD, TINY_BODY, CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET, WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL.
- Gift tier: 1 Small Prank, 2 Transformation, 3 Major Sabotage, 4 Ultimate Chaos.

---

## 7. Contoh JSON per Kategori

### 7.1 Handshake

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_hello_001",
  "event_type": "HELLO",
  "timestamp": "2026-12-26T11:31:57.000Z",
  "payload": { "client": "godot", "client_version": "0.1.0", "capabilities": ["prank", "scoring"] }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_welcome_001",
  "event_type": "WELCOME",
  "timestamp": "2026-12-26T11:31:57.100Z",
  "payload": {
    "session_id": "sess_001",
    "server": "troll-wars-bridge",
    "server_version": "0.1.0",
    "server_time": "2026-12-26T11:31:57.100Z",
    "tikfinity_status": "connected"
  }
}
```

### 7.2 Pemain dan tim

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_join_001",
  "event_type": "PLAYER_JOIN",
  "timestamp": "2026-12-26T11:32:10.000Z",
  "payload": { "user_id": "user_001", "username": "PenontonUji", "team": "RED" }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_team_001",
  "event_type": "TEAM_SELECT",
  "timestamp": "2026-12-26T11:32:12.000Z",
  "payload": { "user_id": "user_001", "team": "BLUE" }
}
```

### 7.3 Prank, counter, revenge, gift

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_prank_001",
  "event_type": "PRANK_TRIGGER",
  "timestamp": "2026-12-26T11:33:00.000Z",
  "payload": { "prank_id": "GIANT_HEAD", "source_user_id": "user_001", "target_user_id": "user_002" }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_counter_001",
  "event_type": "COUNTER_TRIGGER",
  "timestamp": "2026-12-26T11:33:03.000Z",
  "payload": { "source_user_id": "user_002", "target_user_id": "user_001" }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_revenge_001",
  "event_type": "REVENGE_TRIGGER",
  "timestamp": "2026-12-26T11:34:00.000Z",
  "payload": { "source_user_id": "user_002", "target_user_id": "user_001", "prank_id": "TOMATO_RAIN" }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_gift_001",
  "event_type": "GIFT_EFFECT",
  "timestamp": "2026-12-26T11:33:20.000Z",
  "payload": {
    "tier": 2,
    "prank_id": "CLOWN_TRANSFORM",
    "source_user_id": "user_003",
    "source_username": "PengirimGift",
    "target_user_id": "user_002"
  }
}
```

Perhatikan: GIFT_EFFECT tidak memiliki field skor, harga, atau gift ID platform. `gift_label` opsional hanya label tampil yang berasal dari config/pemetaan terbukti, bukan karangan.

### 7.4 Like meter dan community chaos

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_like_001",
  "event_type": "LIKE_METER",
  "timestamp": "2026-12-26T11:33:30.000Z",
  "payload": { "current": 320, "target": 500, "cooldown_seconds_left": 0 }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_chaos_001",
  "event_type": "COMMUNITY_CHAOS",
  "timestamp": "2026-12-26T11:33:45.000Z",
  "payload": { "trigger": "like_meter", "prank_id": "FOAM_EXPLOSION" }
}
```

### 7.5 State, skor, hasil

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_state_001",
  "event_type": "MATCH_STATE",
  "timestamp": "2026-12-26T11:32:00.000Z",
  "payload": { "state": "JOIN", "match_id": "match_001", "seconds_left": 12, "tikfinity_status": "connected" }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_score_001",
  "event_type": "SCORE_UPDATE",
  "timestamp": "2026-12-26T11:34:30.000Z",
  "payload": {
    "match_id": "match_001",
    "entries": [
      { "user_id": "user_001", "total": 42.5 },
      { "user_id": "user_002", "total": 38.0 }
    ],
    "team_scores": { "RED": 120.0, "BLUE": 110.0 }
  }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_result_001",
  "event_type": "RESULT",
  "timestamp": "2026-12-26T11:35:10.000Z",
  "payload": {
    "match_id": "match_001",
    "winner_user_id": "user_001",
    "winning_team": "RED",
    "entries": [
      { "user_id": "user_001", "total": 61.0 },
      { "user_id": "user_002", "total": 55.0 }
    ],
    "breakdown": { "challenge": 30, "voting": 30, "counter": 25, "activity": 15 }
  }
}
```

`breakdown` pada contoh menunjukkan bobot komponen kanonis; bentuk rincian per pemain final ditetapkan bersama ScoreManager dan dicatat di implementasi. Angka total contoh adalah ilustrasi format, bukan hasil pertandingan nyata.

### 7.6 Heartbeat, ACK, ERROR

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_ping_001",
  "event_type": "PING",
  "timestamp": "2026-12-26T11:33:40.000Z",
  "payload": { "server_time": "2026-12-26T11:33:40.000Z" }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_pong_001",
  "event_type": "PONG",
  "timestamp": "2026-12-26T11:33:40.050Z",
  "payload": { "in_reply_to": "evt_ping_001", "client_time": "2026-12-26T11:33:40.050Z" }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_ack_001",
  "event_type": "ACK",
  "timestamp": "2026-12-26T11:33:00.080Z",
  "payload": { "in_reply_to": "evt_prank_001", "status": "applied" }
}
```

```json
{
  "protocol_version": "1.0",
  "event_id": "evt_error_001",
  "event_type": "ERROR",
  "timestamp": "2026-12-26T11:33:01.000Z",
  "payload": {
    "in_reply_to": "evt_prank_002",
    "code": "TARGET_NOT_FOUND",
    "message": "target user is not active in arena"
  }
}
```

---

## 8. Versioning dan Kompatibilitas

- `protocol_version "1.0"` adalah versi pertama. Perubahan yang mematahkan kompatibilitas menaikkan versi mayor; penambahan message type/field opsional dapat tetap dalam versi yang sama selama penerima lama mengabaikannya dengan aman.
- Penerima mengabaikan field opsional tak dikenal; pengirim tidak mengandalkan field yang belum disepakati.
- Bridge dan Godot dirilis sebagai pasangan versi yang dicatat; handshake mencatat `client_version` dan `server_version` untuk diagnosis.
- Menambah message type baru wajib memperbarui tabel §6 dan validator kedua sisi bersamaan.

---

## 9. Acceptance Criteria

1. Handshake HELLO/WELCOME `protocol_version "1.0"` berhasil; versi salah ditolak dengan `UNSUPPORTED_PROTOCOL_VERSION` + close.
2. Semua message type §6 terimplementasi dengan required/optional fields sesuai tabel; contoh JSON §7 lulus validator kedua sisi.
3. Pesan invalid per kategori menghasilkan ERROR berkode benar dan tidak diterapkan.
4. Duplikat `event_id` tidak diterapkan dua kali.
5. Heartbeat PING/PONG berjalan; sesi mati terdeteksi dan reconnect backoff memulihkan sesi + snapshot.
6. Queue prioritas terlihat dalam urutan kirim: SYSTEM/MATCH_STATE tidak tertahan banjir COSMETIC.
7. Tidak ada payload TikFinity mentah, gift ID karangan, harga gift, atau field skor pada GIFT_EFFECT yang melintasi protokol.
8. Server hanya bind `127.0.0.1:8765`.

