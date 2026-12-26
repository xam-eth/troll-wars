# TROLL WARS

Game interaktif TikTok LIVE portrait: penonton bergabung jadi avatar tim **RED vs BLUE**, saling mengerjai dengan prank komedi, membalas lewat counter dan revenge, dan menentukan pemenang lewat challenge, voting, counter, dan activity. **Gift membeli intervensi komedi — bukan kemenangan.**

Poros game adalah **Personal Rivalry** (rivalitas antar-pemain), didukung **Team Rivalry** RED vs BLUE. Satu match ±130 detik: CHALLENGE 15 → JOIN 15 → TROLL_BATTLE 45 → REVENGE 30 → FINAL_CHAOS 15 → RESULT 10, lalu reset otomatis dan match berikutnya mulai.

## Status

- **Dokumentasi:** 32 dokumen (00–31) + `CANONICAL-CONSTANTS.md` + `PROGRESS.md` selesai 2026-12-26, plus 7 config JSON valid di `config/` (termasuk `anti_abuse.json`). Status per file lihat `docs/PROGRESS.md`; checklist yang sudah/belum dikerjakan lihat `ROADMAP.md`; cara jalan di PC Windows lihat `SETUP.md`.
- **Prototype design web (live):** https://troll-wars-xam10.vercel.app/ (mode siaran bersih: `?live=1`) — arena party merah/biru, sprite Avengers (keputusan Sean, risiko IP tercatat di ROADMAP), 12 prank visual + SFX, fase otomatis, skor 30/30/25/15 + voting, challenge TEBAK KATA KILAT, audio diegetic/non-diegetic prosedural WebAudio + announcer TTS id-ID + mute, panel simulasi JOIN/TROLL/COUNTER/REVENGE/VOTE/JAWAB/LIKE/gift tier 1–4.
- **Bridge (Node.js 24):** `bridge/` — MatchEngine sumber kebenaran (fase 15/15/45/30/15/10, registry 24, rivalry, skor 30/30/25/15, voting, counter/revenge, gift tier, like meter, TEBAK KATA KILAT), config loader `config/*.json` dengan fallback kanonis, queue prioritas 500/TTL 30/dedup, simulator satu match penuh, client TikFinity defensif (UNVERIFIED).
- **Game (Godot 4.4):** `game/` — renderer portrait 1080x1920, 11 state, 12 prank, panel challenge petunjuk, leaderboard/result, audio diegetic (26 `.wav` sintesis orisinal `tools/generate-audio.py`) + musik loop + announcer TTS fallback banner + mute (tombol/key M).
- **Balancing + anti-abuse (26 Des 2026, TW-DEC-013/014):** simulasi headless `tools/balance-sim.js` 2000 match × 8 skenario memakai MatchEngine nyata membuktikan gift tidak membeli kemenangan (gifter setara-skill H2H 49,7–51,4%; whale malas vs aktif gratis 13,3%); tuning hanya via config (late-join netral 30, gift tier 1/2 tidak membuka counter; bobot 30/30/25/15 tetap). Guard anti-abuse mitigasi lunak di `bridge/src/antiabuse.js` + `config/anti_abuse.json`: bobot vote farming menurun + cap efektif, shield korban beruntun (revenge menembus), rate-limit/coalescing chat, dedup gift + cooldown tier arena-wide, sensor username + tanda impersonation. Laporan: `BALANCING-REPORT.md`.
- **Teruji nyata 2026-12-26:** test `node:test` 54/54 hijau; Godot 4.4 headless smoke satu match penuh simulator sampai RESULT exit 0 (`SMOKE_OK ... challenge=6 winner=BestiMerah`).
- **Belum:** fixture TikFinity aktual di PC Sean (Phase 0, gerbang LIVE nyata), uji Windows + OBS/TikTok LIVE Studio, aset 3D final, balancing ulang dari data LIVE (simulasi selesai, lihat BALANCING-REPORT.md), verdict visual/audio Sean.
- **Peringatan terpenting:** endpoint TikFinity `ws://127.0.0.1:21213/` teramati konsisten di proyek komunitas, tetapi **tidak terdokumentasi resmi oleh TikFinity**. Statusnya: COMMUNITY-VERIFIED, OFFICIALLY `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Nama field payload, gift ID, dan harga gift **tidak boleh dikarang** — semuanya menunggu fixture nyata dari PC Sean (Phase 0).

## Arsitektur singkat

```mermaid
flowchart LR
    Penonton["Penonton TikTok LIVE<br/>chat JOIN/TROLL/VOTE, gift, like"] --> TikTok["TikTok LIVE"]
    TikTok --> TikFinity["TikFinity Desktop<br/>ws://127.0.0.1:21213/<br/>UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION"]
    TikFinity --> Bridge["Node.js 24 LTS Event Bridge<br/>normalisasi, queue 500/TTL 30,<br/>dedup, rate limiting"]
    Bridge -->|"ws://127.0.0.1:8765<br/>JSON protocol_version 1.0"| Game["Godot 4.4 Game<br/>GDScript, Compatibility<br/>1080x1920 portrait"]
    Config["config/*.json"] --> Bridge
    Config --> Game
    Game --> Broadcast["OBS / TikTok LIVE Studio"]
    Broadcast --> Penonton
```

Nilai kanonis (sumber kebenaran: `docs/CANONICAL-CONSTANTS.md`):

- Godot 4.4 stable, GDScript, renderer Compatibility; Node.js 24 LTS, library `ws`, tes `node:test`.
- Bridge → Godot: `ws://127.0.0.1:8765`, JSON text frame, `protocol_version: "1.0"`.
- Fase 15/15/45/30/15/10 detik (total 130). State: BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR (MATCH = TROLL_BATTLE).
- Maks 24 pemain aktif (12 per tim), antrean registry tak terbatas.
- Skor: Challenge 30%, Voting 30%, Counter 25%, Activity 15%. Gift tidak menambah skor kemenangan.
- 12 prank: GIANT_HEAD, TINY_BODY, CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET, WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL.
- Perintah chat: JOIN, RED, BLUE, TROLL, COUNTER, REVENGE, VOTE &lt;username&gt; — case-insensitive, prefix `!` opsional.
- Queue maks 500, TTL 30 detik, prioritas SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC.
- Cooldown: join 5 dtk/pemain, prank 8 dtk/pengirim, counter window 5 dtk, revenge 1x/fase/pemain, gift tier 5/10/20/45 dtk. Like meter: 500 like = Community Chaos, cooldown 60 dtk.
- Target performa (target awal, wajib profiling): 60 FPS, event-to-screen < 500 ms lokal, maks 24 karakter, maks 12 efek aktif.

## Cara mulai

### Urutan baca

1. README ini.
2. `docs/CANONICAL-CONSTANTS.md` — nilai yang mengikat semua dokumen.
3. `docs/PROGRESS.md` — status pekerjaan.
4. `docs/00_PROJECT_OVERVIEW.md` dan `docs/01_GAME_DESIGN_DOCUMENT.md`.
5. `docs/27_IMPLEMENTATION_ROADMAP.md` — fase dan gerbangnya.
6. `docs/28_CODING_AGENT_INSTRUCTIONS.md` — aturan wajib coding agent.
7. `docs/29_ACCEPTANCE_CRITERIA.md` dan `docs/30_DECISION_LOG.md`.
8. Dokumen sistem sesuai tugas (02–26), `docs/31_GLOSSARY.md` untuk istilah.

### Prasyarat

- **Godot 4.4 stable** (GDScript, renderer Compatibility).
- **Node.js 24 LTS** (bridge; library `ws`).
- **TikFinity Desktop** di PC yang sama, akun TikTok yang bisa LIVE/LIVE test.
- **OBS atau TikTok LIVE Studio**, canvas 1080x1920 portrait 9:16.

### FIRST TASK (sebelum kode gameplay apa pun)

1. **Validasi TikFinity fixture di PC Sean** — BELUM, menunggu Sean. Konek script uji Node ke `ws://127.0.0.1:21213/` saat LIVE test, rekam mentah pesan chat/gift/like ke `bridge/fixtures/raw/` tanpa menebak nama field. Hasilnya menentukan revisi dokumen 10/12/13 dan mengunci schema payload.
2. **Skeleton bridge + Godot handshake** — SELESAI 2026-12-26. Bridge `ws` di port 8765 dan klien Godot `WebSocketPeer` handshake `protocol_version: "1.0"` + heartbeat, reconnect otomatis, teruji headless end-to-end (lihat Status di atas).

Detail dan gerbang antar-fase: `docs/27_IMPLEMENTATION_ROADMAP.md`. Jangan lanjut fase sebelum acceptance fase sebelumnya terbukti.

## Struktur folder

```text
troll-wars/
├── README.md                  # dokumen ini
├── SETUP.md                   # cara jalan di PC Windows (prasyarat s.d. troubleshooting)
├── ROADMAP.md                 # checklist sudah/belum dikerjakan per fase
├── docs/                      # 32 dokumen + CANONICAL-CONSTANTS + PROGRESS
├── config/                    # gifts, pranks, game_rules, cooldowns, teams, performance (.json)
├── prototype/                 # prototype design web (live di troll-wars-xam10.vercel.app)
├── game/                      # proyek Godot 4.4 (scene, script GDScript)
├── bridge/                    # Node.js 24 LTS event bridge
│   └── fixtures/              # raw, chat, gift, like, connection, normalized
├── assets/                    # sprite, audio, font
└── tests/                     # tes bridge (node:test) dan game
```

## Indeks dokumen

| File | Isi |
|---|---|
| `docs/CANONICAL-CONSTANTS.md` | Sumber kebenaran nilai lintas dokumen |
| `docs/PROGRESS.md` | Status tiap dokumen/pekerjaan |
| `docs/00_PROJECT_OVERVIEW.md` | Gambaran proyek, tujuan, batas |
| `docs/01_GAME_DESIGN_DOCUMENT.md` | Desain game utuh |
| `docs/02_GAMEPLAY_SYSTEMS.md` | Sistem gameplay |
| `docs/03_GAME_FLOW_AND_STATE_MACHINE.md` | Alur fase dan state machine |
| `docs/04_GAME_ECONOMY_AND_MONETIZATION.md` | Ekonomi gift dan monetisasi |
| `docs/05_UI_UX_SPECIFICATION.md` | Spesifikasi UI/UX portrait |
| `docs/06_VISUAL_AND_AUDIO_DIRECTION.md` | Arah visual dan audio |
| `docs/07_TECHNICAL_ARCHITECTURE.md` | Arsitektur teknis |
| `docs/08_GODOT_ENGINE_SPECIFICATION.md` | Spesifikasi Godot 4.4 |
| `docs/09_NODEJS_EVENT_BRIDGE.md` | Spesifikasi bridge Node.js 24 LTS |
| `docs/10_TIKFINITY_INTEGRATION.md` | Integrasi TikFinity (unverified) |
| `docs/11_WEBSOCKET_PROTOCOL.md` | Protocol bridge↔Godot 1.0, port 8765 |
| `docs/12_EVENT_NORMALIZATION.md` | Normalisasi event |
| `docs/13_GIFT_MAPPING_SYSTEM.md` | Pemetaan gift ke tier/aksi |
| `docs/14_PLAYER_AND_SESSION_MANAGEMENT.md` | Pemain, registry, sesi |
| `docs/15_SCORING_AND_LEADERBOARD.md` | Skor 30/30/25/15 dan leaderboard |
| `docs/16_QUEUE_AND_RATE_LIMITING.md` | Queue 500/TTL 30, prioritas, rate limiting |
| `docs/17_ERROR_HANDLING_AND_RECOVERY.md` | Error, graceful degradation, recovery |
| `docs/18_CONFIGURATION_AND_ENVIRONMENT.md` | Config dan environment |
| `docs/19_PROJECT_FOLDER_STRUCTURE.md` | Struktur folder proyek |
| `docs/20_DATABASE_AND_DATA_MODELS.md` | Data model (MVP tanpa database) |
| `docs/21_LOGGING_AND_ANALYTICS.md` | Logging dan analitik sesi |
| `docs/22_SECURITY_AND_ABUSE_PREVENTION.md` | Keamanan dan anti-abuse |
| `docs/23_PERFORMANCE_REQUIREMENTS.md` | Target performa dan profiling |
| `docs/24_TESTING_AND_QA.md` | Testing dan QA |
| `docs/25_BUILD_AND_DEPLOYMENT.md` | Build dan deployment |
| `docs/26_TROUBLESHOOTING.md` | Troubleshooting operasional |
| `docs/27_IMPLEMENTATION_ROADMAP.md` | Roadmap Phase 0–7 dan gerbang fase |
| `docs/28_CODING_AGENT_INSTRUCTIONS.md` | 15 aturan coding agent, format TASK |
| `docs/29_ACCEPTANCE_CRITERIA.md` | 19 acceptance MVP + per fase |
| `docs/30_DECISION_LOG.md` | Catatan keputusan desain/teknis |
| `docs/31_GLOSSARY.md` | Glossary istilah proyek |

## Aturan ringkas

- Bahasa dokumen Indonesia; identifier/class/file/API Inggris.
- Asumsi belum terverifikasi dilabeli persis: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Jangan mengarang field payload TikFinity, gift ID, atau harga gift. Contoh di `config/gifts.json` memakai `UNVERIFIED_GIFT_ID` dan `enabled: false`.
- Perubahan desain wajib entri `docs/30_DECISION_LOG.md`.
- Gift tidak pernah menambah skor kemenangan.
