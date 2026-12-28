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
npm install           # sekali saja; memasang ws
npm test              # node:test di ../tests/
npm run simulate      # TANPA TikFinity: event contoh legacy saat Godot connect
npm run simulate:battle # simulator Duel 5 Jalur tanpa TikFinity
npm run start:battle  # LIVE Duel 5 Jalur + client TikFinity (UNVERIFIED)
npm run record        # mode battle + rekam fixture tersanitasi ke fixtures/raw/*.private.jsonl
npm run replay        # replay fixtures/battle-example.jsonl saat Godot connect (offline)
```

**Sumber kebenaran tunggal logika match ada di bridge** (`src/match.js`
MatchEngine): state machine fase 15/15/45/30/15/10 (total 130 dtk, siklus
otomatis mulai saat Godot connect, reset sendiri antar-ronde), registry
maks 24 aktif (12/tim) + antrean, personal rivalry pairing, skor
Challenge 30 / Voting 30 / Counter 25 / Activity 15 (gift TIDAK menambah
skor, juga bukan activity), voting 1 suara/viewer (revote mengganti,
self-vote ditolak), counter window 5 dtk, revenge 1x/fase REVENGE,
cooldown kanonis, gift tier 1–4 (T1–2 satu target, T3–4 tim lawan),
like meter 500 → Community Chaos. Godot me-render dari event protokol 1.0;
payload hanya bertambah field (mis. `MATCH_STATE` membawa snapshot roster/
rivalry/`seconds_left`, `SCORE_UPDATE`/`RESULT` kini juga Bridge→Godot).
Challenge final **TEBAK KATA KILAT** (`src/challenge.js`): 3 petunjuk +
huruf acak per ronde, penonton mengetik kata jawaban langsung di komen;
benar pertama per soal 6–10 poin (kecepatan+ketepatan), berikutnya 5/3/2,
maks 10/ronde, satu jawaban berpoin per pemain per ronde + cooldown
tebakan salah (anti-spam), menjawab sekaligus auto-join. Nilai tunable
dibaca dari `../config/*.json` oleh `src/config.js` (fase, cooldown,
bobot skor, like meter, maks pemain, gift tier mapping) dengan fallback
konstanta kanonis per-field bila file rusak/hilang; mapping gift hanya
jalan bila `enabled:true` + gift_id nyata (placeholder UNVERIFIED tidak
pernah jalan). Pemetaan audio diegetic/non-diegetic: `src/audio.js`.

Mode simulator memainkan SATU MATCH PENUH terjadwal dalam detik-match
(sinkron fase di speed berapa pun): 6 join awal + TEBAK KATA (TOMAT/BADUT/BUSA), 8 join lagi
(14 pemain 7v7), 12 prank beruntun ke rival masing-masing, counter
berhasil + gagal, vote + revote, gift tier 1–4, revenge 3x, like sampai
Community Chaos, RESULT, lalu ronde 2. Perintah chat juga menerima prank
eksplisit opsional: `TROLL GIANT_HEAD` (TROLL polos tetap jalan, prank
bergiliran).

Mode normal (TikFinity Desktop harus jalan di PC yang sama):

```text
npm start          # bridge legacy + klien TikFinity (reconnect backoff otomatis)
npm run start:battle # bridge Duel 5 Jalur + klien TikFinity (mode LIVE utama)
```

Mode battle (`--battle`, `src/battle.js`): registry 5 jalur — JOIN tanpa
tim ke tim paling sedikit, RED/BLUE preferensi, 5 main + 5 support per
tim, SERANG (alias TROLL)/TAHAN (alias COUNTER) cooldown 2/5 dtk,
auto-join saat SERANG, follow = slot support, like 500 = chaos, gift
tier 1–4 efek `tomato_rain`/`foam`/`sticky_net`/`chaos` dengan
`adds_win_score:false` selalu (gift tak dikenal = efek generik tier 1
`unknown_gift:true` ber-cap 10 dtk/pengirim + 3 dtk global demi uji
LIVE). Keluar ke Godot sebagai `BATTLE_PLAYER_JOIN`/`BATTLE_COMMAND`/
`BATTLE_GIFT`/`BATTLE_LIKE` + `SYSTEM_NOTICE`, envelope tetap 1.0,
snapshot WELCOME/MATCH_STATE membawa `battle_players` +
`tikfinity_status` (docs/11 §6.1). Perekam fixture (`--record-fixtures`
/ `TW_RECORD_FIXTURES=1`, `src/fixture.js`) menyimpan setiap frame mentah
TikFinity tersanitasi ke `fixtures/raw/tikfinity-*.private.jsonl`
(gitignored); replay (`--replay-fixture=<path> [--replay-speed=N]`)
memutarnya lagi lewat normalizer+pipeline saat Godot connect. Panduan
uji LIVE untuk Sean: `../PANDUAN-TIKFINITY.md`.

Lalu buka project `../game/` di Godot 4.4 dan tekan Play. Godot connect,
kirim HELLO, bridge membalas WELCOME + snapshot MATCH_STATE.

Flag/env: `--battle`, `--simulate`, `--no-tikfinity`,
`--record-fixtures`, `--replay-fixture=<path>`, `--replay-speed=N`,
`TW_RECORD_FIXTURES=1`, `TW_BRIDGE_HOST`,
`TW_BRIDGE_PORT` (default 8765), `TW_TIKFINITY_URL`, `TW_LOG_LEVEL`,
`TW_SPEED` (pengali kecepatan match; 20 = match 6,5 dtk buat smoke test),
`TW_SIM_SPEED` (kecepatan simulator, default ikut `TW_SPEED`; samakan
keduanya agar script dan fase tetap sinkron), `TW_CONFIG_DIR`.
Log terstruktur satu baris JSON per catatan.

Smoke end-to-end: `TW_SPEED=20 TW_SIM_SPEED=20 npm run simulate`, lalu
`TW_SPEED=20 Godot --headless --path ../game -- --tw-smoke` →
`# SMOKE_OK players=14 pranks=12 gift_tiers=4 counters=4 revenges=3 votes=14 chaos=1 challenge=5 winner=BestiMerah.

## Struktur

```text
src/index.js       CLI
src/bridge.js      perakitan queue+server+pipeline+tikfinity
src/server.js      server WebSocket Godot: HELLO/WELCOME, PING/PONG, 1 sesi
src/queue.js       antrean prioritas maks 500, TTL 30 dtk, dedup event_id
src/match.js       MatchEngine: SUMBER KEBENARAN state/skor/voting/counter/revenge
src/config.js      config loader config/*.json + fallback kanonis
src/challenge.js   TEBAK KATA KILAT: bank kata, poin, anti-spam
src/audio.js       pemetaan audio diegetic vs non-diegetic
src/pipeline.js    parse perintah chat/gift/like -> MatchEngine (legacy) / battle registry
src/battle.js      registry Duel 5 Jalur: slot/cooldown/cap, BATTLE_* ke Godot
src/fixture.js     perekam fixture tersanitasi + replay .jsonl
src/normalizer.js  TikFinity -> event ternormalisasi (UNVERIFIED, defensif)
src/tikfinity.js   klien TikFinity, reconnect exponential backoff
src/simulator.js   script satu match penuh + script Duel 5 Jalur, tanpa TikFinity
src/protocol.js    envelope protocol_version 1.0 + validasi
src/constants.js   nilai kanonis (docs/CANONICAL-CONSTANTS.md)
src/logger.js      log JSON terstruktur
```
