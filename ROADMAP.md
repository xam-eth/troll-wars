# ROADMAP — TROLL WARS

Checklist yang sudah dan belum dikerjakan, mengikuti fase
`docs/27_IMPLEMENTATION_ROADMAP.md` dan keadaan nyata repo.

**Update terakhir: 28 Desember 2026.**
Penanda: ⏳ = menunggu Sean · ⚠️ = belum terverifikasi, jangan dianggap beres.
Persentase per fase adalah perkiraan kasar dari checklist fase itu, bukan
klaim terukur.

## Keputusan visual Sean — 27 Des 2026

- [x] Tampilan battle lama DITOLAK Sean dari screenshot HP
  27 Des 2026 08:02 WITA (karakter terlalu besar, tidak jelas main
  apa, goyang tanpa rig). Perencanaan ulang `PLAN-BATTLE-RIG.md`.
  Sean memilih **Duel 5 Jalur, uji rig Iron Man dulu** (27 Des 2026).
- [x] Gerbang 1 rig Iron Man: Sean bilang "Rig proper, lanjut battle 1v1"
  (27 Des 2026).
- [x] Gerbang 2 battle 1v1: Sean bilang "Battle sudah benar, lanjut 5v5"
  (27 Des 2026).
- [x] Gerbang 3 Duel 5 Jalur: Sean setuju 5v5 jelas, lanjut TikFinity
  (28 Des 2026). Rig 8 karakter lengkap, 5 jalur 5v5 petarung 150px +
  10 pendukung 100px = 20 karakter, ronde Masuk 15/Duel 60/Balas Dendam
  30/Final Chaos Boss Doom 20/Hasil 10 + leaderboard, demo AI vs AI,
  panel host tersembunyi (`game/scenes/Battle5Lane.tscn`).
- [x] Gerbang TikFinity sisi bridge SELESAI, siap uji di PC Sean
  (28 Des 2026): mode battle (`--battle`) registry Duel 5 Jalur
  (JOIN/RED/BLUE slot main+support, SERANG alias TROLL / TAHAN alias
  COUNTER cooldown 2/5 dtk, auto-join saat SERANG, follow = support,
  like 500 chaos, gift tier 1–4 `adds_win_score:false`, gift tak dikenal
  efek generik tier 1 ber-cap), protokol aditif `BATTLE_*` 1.0 +
  snapshot `battle_players`/`tikfinity_status`, perekam fixture
  tersanitasi (`npm run record`), replay fixture, simulator battle,
  `PANDUAN-TIKFINITY.md`, test 69/69 hijau. ⚠️ Fixture asli TikFinity
  BELUM direkam: endpoint/payload/gift tetap UNVERIFIED sampai uji LIVE
  Sean + fixture terkirim (Phase 0/4 di bawah).
- [x] Gerbang 2 battle 1v1 (detail):
  rig Captain America (perisai di lengan) memakai rig/animasi bersama
  `game/scripts/fighter_rig.gd`, satu jalur portrait, kristal merah kiri /
  biru kanan, SERANG dash+pukul/proyektil, TAHAN perisai jadi serangan
  balik, KO/respawn 5 dtk, serang kristal, demo AI vs AI + kontrol host
  keyboard (A/S/K/L, panel H tidak di layar siaran)
  (`game/scenes/Battle1v1.tscn`). 5 jalur/20 karakter/HUD ronde penuh/
  TikFinity TIDAK dibangun sebelum Sean bilang battle ini benar.

- [x] Garis rivalry visual DIHILANGKAN dari prototype + Godot atas
  keputusan Sean sesudah melihat live (27 Des 2026). Sistem personal
  rivalry di bridge tidak berubah: pairing, prank, counter, revenge
  tetap jalan, hanya garis penghubungnya yang tidak digambar.

## Fondasi & riset — selesai

- [x] Master prompt + keputusan desain dikunci Sean (Personal Rivalry utama,
  RED vs BLUE pendukung, gift = intervensi komedi bukan kemenangan)
- [x] Riset + verifikasi teknis: Godot 4.4 `WebSocketPeer` dan Node.js 24 LTS
  dari dokumentasi resmi; endpoint TikFinity dari proyek komunitas
  (⚠️ resmi UNVERIFIED)
- [x] Dokumentasi 32 dokumen (`docs/00`–`docs/31`) + `CANONICAL-CONSTANTS.md`
  + `PROGRESS.md`, saling konsisten (audit lintas dokumen)
- [x] 6 config JSON valid: gifts, pranks, game_rules, cooldowns, teams,
  performance (gift masih placeholder `UNVERIFIED_GIFT_ID`, `enabled:false`)
- [x] Git lokal rapi (branch `main`, `.gitignore`, commit per tahap)
- [x] `SETUP.md` — cara jalan di PC Windows dari nol
- [x] Push ke GitHub 2026-12-26: https://github.com/xam-eth/troll-wars
  (90 file teks + 20 gambar sebagai `assets-b64/*.b64`; connector Muse
  menolak file biner dan workflow, jadi gambar asli hasil decode
  `tools/decode-assets.ps1` — lihat SETUP.md langkah 2)

## Prototype design web — selesai (validasi design)

- [x] Arena party merah/biru + 8 sprite avatar karakter proper (4 RED, 4 BLUE)
- [x] 12 prank tampil sebagai efek visual (kepala raksasa, badut, hujan tomat,
  busa, jaring, gravitasi terbalik, dll.)
- [x] Fase pertandingan jalan otomatis + panel simulasi + mode siaran `?live=1`
- [x] Live di https://troll-wars-xam10.vercel.app/ + QA visual (safe area,
  banner, like meter, anti-tumpuk avatar)
- [ ] Verdict visual final Sean atas sprite avatar ⏳
- [x] Tema karakter mirip Avengers ⚠️ — selesai 26 Des 2026 malam atas
  keputusan Sean: sprite chibi digenerate memakai foto referensi
  (Merah: Iron Man, Thor, Hulk, Black Widow; Biru: Captain America,
  Spider-Man, Doctor Strange, Black Panther), dipasang sebagai default
  prototype web + Godot (`assets/chars-avengers/`), set orisinal tetap
  di `assets/chars/` sebagai fallback. Risiko dicatat terbuka: karakter
  Marvel berhak cipta, pemakaian di game monetisasi gift berisiko klaim
  hak cipta/takedown — Sean memutuskan lanjut dengan risiko ini
  (lihat `prototype/assets/SOURCES.md`). Foto referensi mentah
  (`prototype/assets/ref/`, ±6 MB) di-gitignore agar repo tidak bengkak;
  sheet hasil generate disimpan di `prototype/assets/raw-avengers/`.
- [x] Skor prototype formula 30/30/25/15 + voting (tombol VOTE + demo vote,
  gift tanpa skor) — live 26 Des 2026 malam

## Phase 0 — Environment Validation (±40%)

- [x] Toolchain terbukti di mesin build: Node 24, Godot 4.4 headless jalan
- [x] Perekam fixture tersanitasi + replay + panduan uji siap
  (28 Des 2026: `bridge/src/fixture.js`, `PANDUAN-TIKFINITY.md`)
- [ ] Fixture TikFinity aktual direkam di PC Sean saat LIVE test ⏳⚠️
  (prosedur: `PANDUAN-TIKFINITY.md`, `docs/10_TIKFINITY_INTEGRATION.md`)
- [ ] Schema payload TikFinity dikunci dari fixture nyata (nama field,
  gift ID/nama/harga, streak, autentikasi) ⚠️
- [ ] Dokumen 10/12/13 direvisi dari fixture, label UNVERIFIED dicabut
  hanya untuk yang terbukti
- [ ] Toolchain terpasang + terbukti di PC Windows Sean ⏳

## Phase 1 — Technical Foundation (±95%)

- [x] Skeleton bridge Node: server `ws://127.0.0.1:8765`, HELLO/WELCOME
  `protocol_version "1.0"`, heartbeat PING/PONG
- [x] Queue prioritas maks 500 / TTL 30 dtk / dedup `event_id` / rate limiting dasar
- [x] Pipeline perintah chat (JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE),
  gift tier, like meter 500 → Community Chaos
- [x] Simulator event tanpa TikFinity (`npm run simulate`)
- [x] Client TikFinity defensif + reconnect backoff (parser ⚠️ UNVERIFIED)
- [x] Skeleton Godot 4.4 portrait 1080x1920 tersambung ke bridge,
  state BOOT/CONNECTING/IDLE/RECONNECTING/ERROR
- [x] Test `node:test` 69/69 hijau (skor/voting/match + config/challenge/audio +
  anti-abuse/beban + regresi balancing simulasi) +
  Godot headless end-to-end satu match penuh SMOKE_OK (TW_SPEED=20)
- [x] Config loader penuh dari `config/*.json` di bridge
  (`bridge/src/config.js`: fase, cooldown, bobot skor, like meter, maks
  pemain, durasi prank, queue, gift tier mapping; file rusak/hilang =
  fallback konstanta kanonis + log peringatan, tidak crash; gift
  placeholder `enabled:false`/`UNVERIFIED_GIFT_ID` tidak pernah jalan).
  Godot menerima nilai lewat payload bridge (satu sumber kebenaran).
- [ ] Logging sesi lengkap sesuai `docs/21_LOGGING_AND_ANALYTICS.md`

## Phase 2 — Core Game (±95%)

- [x] Arena portrait + avatar sprite + label username muncul saat PLAYER_JOIN
- [x] Banner event + like meter tampil di Godot
- [x] Registry pemain penuh (maks 24 aktif, 12/tim, antrean, keluar/masuk)
- [x] Pembagian tim RED/BLUE + pasangan rivalry otomatis
- [x] Fase match otomatis lengkap di Godot: CHALLENGE 15 → JOIN 15 →
  TROLL_BATTLE 45 → REVENGE 30 → FINAL_CHAOS 15 → RESULT 10 → reset
- [x] State machine penuh (CHALLENGE/JOIN/MATCH/REVENGE/FINAL_CHAOS/RESULT)

## Phase 3 — Gameplay (±85% di Godot+bridge; balancing butuh LIVE)

- [x] 12 prank terimplementasi di Godot (GIANT_HEAD, TINY_BODY,
  CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET,
  WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL)
- [x] Counter + revenge dengan cooldown kanonis
- [x] Voting penonton (`VOTE <username>`)
- [x] Skor 30/30/25/15 (Challenge/Voting/Counter/Activity), gift tanpa
  skor kemenangan
- [x] Leaderboard + result screen + reset otomatis antar-match
- [x] Balancing berbasis simulasi (26 Des 2026, TW-DEC-013): harness
  `tools/balance-sim.js` 2000 match × 8 skenario memakai MatchEngine
  nyata — gift tidak menaikkan win-rate material setara-skill
  (H2H 49,7–51,4%), whale malas kalah dari aktif gratis (13,3%),
  late-join netral 30, gift tier 1/2 tidak membuka counter; bobot
  30/30/25/15 tidak diubah. Laporan: `BALANCING-REPORT.md`.
  Balancing final tetap wajib diuji dari data LIVE nyata.

## Phase 4 — TikTok Integration (bridge siap uji, gerbangnya fixture Phase 0)

- [x] Sisi bridge Duel 5 Jalur: event ternormalisasi → registry battle →
  queue prioritas → protokol `BATTLE_*` Godot, simulator + replay +
  perekam fixture teruji (28 Des 2026)
- [ ] Event nyata TikFinity → normalisasi → queue → game, end-to-end di
  PC Sean ⚠️ (menunggu fixture asli + uji LIVE)
- [ ] Mapping gift nyata ke tier/aksi di `config/gifts.json` ⚠️
  (sementara gift tak dikenal = efek generik tier 1 ber-cap di mode battle)
- [x] Dedup + rate limiting teruji beban simulasi (100 gift bersamaan,
  50 JOIN, spam TROLL, prank menumpuk, fase berganti saat gift antre);
  bukti beban event nyata menunggu fixture Phase 0
- [x] Anti-abuse multi-akun + moderasi username terimplementasi
  (TW-DEC-014, `config/anti_abuse.json`, docs/22 §13): bobot vote
  burst/nama-mirip menurun + cap efektif, join burst antre, shield
  korban beruntun (revenge menembus), sensor username + tanda
  impersonation host, dedup gift + cooldown tier arena-wide.
  Batas jujur: multi-akun sabar tidak bisa dicegah sempurna.
- [ ] Recovery: TikFinity putus di tengah match, queue tidak hilang

## Phase 5 — UI/Effects (±45%)

- [ ] UI final portrait + safe area + keterbacaan layar kecil
- [ ] Efek prank final + polish visual
- [ ] Aset 3D final (sekarang sprite 2D dari prototype)
- [x] Audio **diegetic** (SFX 12 prank, sorak penonton, gift masuk,
  chaos, sting counter/revenge) — sintesis prosedural orisinal:
  WebAudio prototype + 26 `.wav` Godot dari `tools/generate-audio.py`
  (26 Des 2026, Sean bilang "next"; pemetaan `docs/06` §9.4)
- [x] Audio **non-diegetic** (musik latar loop party-game orisinal +
  varian chaos, announcer Bahasa Indonesia santai TTS id-ID/DisplayServer
  fallback banner, countdown, jingle pemenang, ducking, mute) —
  verdict dengar Sean di perangkat nyata ⏳

## Phase 6 — Testing (±20%)

- [x] Test otomatis bridge 69/69 (handshake, queue, normalizer, match,
  config/challenge/audio, anti-abuse/beban, balancing simulasi)
- [x] Smoke test Godot headless melawan simulator
- [x] Simulasi beban event (burst, spam, fase berganti saat gift) di
  `tests/antiabuse.test.js`; soak test durasi panjang belum
- [ ] Uji di Windows Sean (jendela Godot, performa, firewall) ⏳
- [ ] LIVE test terkendali dengan penonton nyata ⏳⚠️

## Phase 7 — Production (0%)

- [ ] Build rilis Godot untuk Windows
- [ ] Setup OBS / TikTok LIVE Studio 1080x1920 terbukti ⏳
- [ ] Runbook operasional LIVE (urutan start, pemulihan, pemantauan)
- [ ] Uji LIVE nyata penuh + evaluasi retention/gift, lalu iterasi balancing

## Urutan berikutnya yang disarankan

1. ✅ Repo GitHub `troll-wars` dibuat Sean + terpush 2026-12-26 (gambar via assets-b64 + script decode).
2. ⏳ Uji LIVE TikFinity + fixture di PC Sean mengikuti
   `PANDUAN-TIKFINITY.md` (Phase 0) — bridge battle sudah siap uji,
   fixture asli yang membuka penguncian schema/mapping gift Phase 4.
3. ✅ Phase 2–3: gameplay penuh (fase match, 12 prank, skor 30/30/25/15,
   voting, counter, revenge, gift tier, leaderboard/result, reset) —
   sumber kebenaran bridge MatchEngine, Godot renderer. Challenge final
   TEBAK KATA KILAT (3 petunjuk/ronde, ketik jawaban di komen, anti-spam
   1 poin/pemain/ronde) menggantikan tap race 26 Des 2026. Sisa: verdict
   visual Sean, balancing dari data LIVE.
4. ✅ Audio diegetic + non-diegetic prosedural orisinal (26 Des 2026).
5. ✅ Balancing simulasi + anti-abuse (26 Des 2026, TW-DEC-013/014,
   `BALANCING-REPORT.md`); prototype announcer anti-repeat nama sama.
6. Phase 6–7: uji Windows/OBS, LIVE test, balancing ulang dari data nyata.
