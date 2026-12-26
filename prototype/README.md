# TROLL WARS — Prototype Design (web)

Prototype visual untuk validasi design sebelum implementasi Godot 4.
Bukan pengganti Godot; sumber kebenaran tetap `../docs/`.

## Jalan lokal
```bash
node server.js
# buka http://127.0.0.1:3000/        (panel simulasi tampil)
# mode siaran bersih: http://127.0.0.1:3000/?live=1
```

## Isi
- Canvas portrait 540x960 (9:16), font container-relative (cqw).
- Fase kanonis dipercepat x3 untuk demo: CHALLENGE 15, JOIN 15,
  TROLL BATTLE 45, REVENGE 30, FINAL CHAOS 15, RESULT 10 detik.
- Demo otomatis jalan sendiri: join, tebak kata, troll, counter, revenge, like, gift.
- 12 prank visual + SFX, skor 30/30/25/15 + voting, like meter 500 =
  Community Chaos, gift tier 1-4 (intervensi komedi, bukan kemenangan),
  result + leaderboard.
- Challenge TEBAK KATA KILAT: 3 petunjuk + huruf acak per ronde, demo
  pemain menjawab; poin pertama per pemain per ronde (anti-spam).
- Audio diegetic (SFX prank/sorak/gift/chaos) + non-diegetic (musik loop
  party-game, announcer TTS id-ID fallback banner, countdown, jingle)
  sintesis prosedural WebAudio orisinal, mulai sesudah klik pertama;
  ducking + rate-limit announcer + tombol mute 🔊/🔇.
- Panel simulasi: JOIN, TROLL, COUNTER, REVENGE, VOTE, JAWAB, LIKE x100,
  GIFT T1-T4, DEMO on/off.
