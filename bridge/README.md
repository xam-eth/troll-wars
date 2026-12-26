# TROLL WARS Bridge (Node.js 24 LTS)

Bridge adalah satu-satunya komponen yang berbicara dengan TikFinity Desktop
dan satu-satunya server yang berbicara dengan Godot (docs/09).

- Keluar ke Godot: `ws://127.0.0.1:8765`, JSON text frame, `protocol_version "1.0"` (docs/11).
- Masuk dari TikFinity: `ws://127.0.0.1:21213/` — **COMMUNITY-VERIFIED,
  OFFICIALLY UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION** di PC Sean.
  Field payload di dalam `data` juga UNVERIFIED; parser di
  `src/normalizer.js` bersifat defensif best-effort dan wajib diganti dari
  fixture aktual (docs/10 Phase 0) sebelum LIVE. Event tak dikenal/malformed
  dilog dan di-drop, tidak crash. Gift nyata yang belum terpetakan di
  `config/gifts.json` (semua masih `enabled:false`) diabaikan + dilog;
  gift tidak pernah menambah skor kemenangan.

## Cara jalan (urutan: bridge dulu, lalu Godot)

Butuh Node.js **24 LTS** (`node --version` harus 24.x).

```text
cd bridge
npm install        # sekali saja; memasang ws
npm test           # node:test di ../tests/
npm run simulate   # TANPA TikFinity: event contoh dimainkan saat Godot connect
```

Mode simulator mengirim 6 pemain JOIN (RED/BLUE), TROLL, COUNTER, gift
simulasi tier 1–4, LIKE sampai Community Chaos, REVENGE, dan VOTE — cukup
untuk melihat Godot skeleton hidup tanpa TikTok LIVE.

Mode normal (TikFinity Desktop harus jalan di PC yang sama):

```text
npm start          # bridge + klien TikFinity (reconnect backoff otomatis)
```

Lalu buka project `../game/` di Godot 4.4 dan tekan Play. Godot connect,
kirim HELLO, bridge membalas WELCOME + snapshot MATCH_STATE.

Flag/env: `--simulate`, `--no-tikfinity`, `TW_BRIDGE_HOST`,
`TW_BRIDGE_PORT` (default 8765), `TW_TIKFINITY_URL`, `TW_LOG_LEVEL`.
Log terstruktur satu baris JSON per catatan.

## Struktur

```text
src/index.js       CLI
src/bridge.js      perakitan queue+server+pipeline+tikfinity
src/server.js      server WebSocket Godot: HELLO/WELCOME, PING/PONG, 1 sesi
src/queue.js       antrean prioritas maks 500, TTL 30 dtk, dedup event_id
src/pipeline.js    perintah chat/gift/like -> pesan protokol docs/11
src/normalizer.js  TikFinity -> event ternormalisasi (UNVERIFIED, defensif)
src/tikfinity.js   klien TikFinity, reconnect exponential backoff
src/simulator.js   event contoh tanpa TikFinity
src/protocol.js    envelope protocol_version 1.0 + validasi
src/constants.js   nilai kanonis (docs/CANONICAL-CONSTANTS.md)
src/logger.js      log JSON terstruktur
```
