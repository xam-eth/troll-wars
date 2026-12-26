# TROLL WARS Game (Godot 4.4)

Match penuh Phase 2–3: arena portrait 1080x1920 (stretch `canvas_items`,
aspect `keep`, renderer Compatibility), connect ke bridge
`ws://127.0.0.1:8765`, handshake HELLO/WELCOME `protocol_version "1.0"`.

**Sumber kebenaran tunggal: bridge `MatchEngine`** (`../bridge/src/match.js`)
memiliki state machine + timing fase, registry, rivalry, skor, voting,
counter window, dan hak revenge. Godot adalah renderer: formasi maks 24
pemain (12/tim, sprite `assets/chars/*.png` + username + skor), garis
personal rivalry, 12 prank visual prosedural (kepala raksasa crop sprite,
badan mini, badut wig+hidung, lantai licin, hujan tomat, busa, jaring,
angin, gravitasi terbalik, muka lucu, joget konyol, kontrol terbalik),
indikator counter window + revenge ready, gift tier 1–4 (T4 chaos +
confetti + screen shake), like meter 500 → Community Chaos, panel voting,
leaderboard, result screen, reset otomatis ronde berikut. HUD timer fase
dicerminkan dari `MATCH_STATE.seconds_left` (bridge yang menghitung).
Keputusan ini menyimpang dari docs/03 §4 (MatchClock di Godot) dan arah
SCORE_UPDATE/RESULT docs/11 §6 — alasannya di `bridge/src/constants.js`:
satu clock di bridge bisa di-unit-test dan tidak bisa divergen dari pipeline.

State: BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH (TROLL_BATTLE),
REVENGE, FINAL_CHAOS, RESULT, RECONNECTING (backoff 1/2/4/8/15 dtk,
timer HUD jeda, snapshot resync saat reconnect), ERROR (versi protokol
ditolak). Fase 15/15/45/30/15/10 = 130 dtk, siklus otomatis terus berjalan
selama bridge hidup.

## Cara jalan (urutan: bridge dulu, lalu Godot)

1. Bridge: `cd ../bridge && npm install && npm run simulate`
   (simulator satu match penuh tanpa TikFinity; atau `npm start` bila
   TikFinity jalan).
2. Godot: unduh **Godot 4.4 stable** (varian standar, bukan .NET) dari
   godotengine.org, buka/import folder `game/` ini, tekan Play (F5).
   Window dev tampil 540x960; kanvas logika tetap 1080x1920.
3. Begitu Godot connect, match + simulator mulai dari t0 yang sama:
   CHALLENGE TEBAK KATA → JOIN 14 pemain → 12 prank beruntun ke rival →
   counter/revenge/vote/gift tier 1–4 → like chaos → RESULT → ronde 2.

## Smoke test + mode cepat

`TW_SPEED` (env) atau `--tw-speed=N` mempercepat match; pakai nilai sama
di bridge dan Godot. Bridge: `TW_SPEED=20 TW_SIM_SPEED=20 npm run simulate`
(match 130 dtk jadi 6,5 dtk). Godot:

```text
Godot --headless --path game --import
TW_SPEED=20 Godot --headless --path game -- --tw-smoke
# SMOKE_OK players=14 pranks=12 gift_tiers=4 counters=4 revenges=3 votes=14 chaos=1 challenge=5 winner=BestiMerah
```

`--tw-screenshot=/path/abs.png` menyimpan screenshot result screen lalu
quit. Catatan jujur: rendering headless Godot memakai dummy driver,
`get_image()` null (dilog `TW_SCREENSHOT_FAILED`), jadi screenshot butuh
window nyata/Xvfb, mis.
`xvfb-run Godot --path game --resolution 720x1280 -- --tw-smoke --tw-screenshot=...`
di speed lebih rendah (8) agar frame RESULT sempat ter-render.
Bridge URL bisa diganti: `TW_BRIDGE_URL` env atau `--tw-url=ws://...`.

Aset `assets/arena.jpg` + sprite `assets/chars-avengers/*.png` (default,
keputusan Sean; `assets/chars/` orisinal sebagai fallback). Scene utama
`scenes/Main.tscn` tipis; semua node dibangun dari `scripts/main.gd`
agar aman ditulis tangan.

Audio (26 Des 2026): diegetic SFX 12 prank + sorak penonton + gift/chaos
+ sting counter/revenge dari `assets/audio/*.wav` (26 file sintesis
prosedural orisinal, regenerate `python3 ../tools/generate-audio.py`);
non-diegetic musik latar loop party-game (+ varian chaos), announcer
Bahasa Indonesia via DisplayServer TTS bahasa `id` bila tersedia
(fallback banner; headless/smoke tidak crash), countdown beep, jingle
pemenang. Ducking musik saat announcer/SFX besar, cooldown SFX sejenis,
mute tombol 🔊/🔇 atau key `M`. Panel TEBAK KATA KILAT menampilkan
petunjuk + huruf acak selama fase CHALLENGE.
