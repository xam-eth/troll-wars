# TROLL WARS Game (Godot 4.4)

Skeleton Tahap 2: arena portrait 1080x1920 (stretch `canvas_items`, aspect
`keep`, renderer Compatibility), connect ke bridge `ws://127.0.0.1:8765`,
handshake HELLO/WELCOME `protocol_version "1.0"`, avatar muncul saat
PLAYER_JOIN, banner event, like meter. State: BOOT → CONNECTING → IDLE,
RECONNECTING bila bridge putus (backoff 1/2/4/8/15 dtk), ERROR bila versi
protokol ditolak. Fase pertandingan penuh menyusul (docs/27).

## Cara jalan (urutan: bridge dulu, lalu Godot)

1. Bridge: `cd ../bridge && npm install && npm run simulate`
   (simulator tanpa TikFinity; atau `npm start` bila TikFinity jalan).
2. Godot: unduh **Godot 4.4 stable** (varian standar, bukan .NET) dari
   godotengine.org, buka/import folder `game/` ini, tekan Play (F5).
   Window dev tampil 540x960; kanvas logika tetap 1080x1920.
3. Begitu Godot connect, simulator memainkan JOIN/TROLL/gift tier 1–4/like:
   avatar + label username muncul di arena, banner event tampil di atas,
   like meter bergerak di bawah.

Tanpa editor (validasi otomatis):

```text
Godot --headless --path game --import
Godot --headless --path game -- --tw-smoke
# TW_SMOKE_OK state=IDLE joins=6 gifts=4 players=6  (bridge simulator harus jalan)
```

Aset `assets/arena.jpg` + `assets/chars/*.png` disalin dari `prototype/`
(Tahap 1). Scene utama `scenes/Main.tscn` tipis; semua node dibangun dari
`scripts/main.gd` agar aman ditulis tangan.
