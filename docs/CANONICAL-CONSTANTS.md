# CANONICAL CONSTANTS — TROLL WARS (sumber kebenaran lintas dokumen)

Semua dokumen WAJIB memakai nilai ini. Konflik = dokumen lain yang salah.

## Teknologi
- Godot 4.4 stable, GDScript, renderer Compatibility. WebSocketPeer terverifikasi dari docs resmi Godot 4.4: connect_to_url(), poll() tiap _process, get_ready_state(), get_packet(), send() text frame.
- Node.js 24 LTS (Maintenance LTS, dukungan s.d. 30 Apr 2028; terverifikasi nodejs.org). Library WebSocket: `ws` (npm). Test runner: node:test bawaan.
- TikFinity Desktop Event API: ws://127.0.0.1:21213/ — teramati konsisten di banyak proyek komunitas (Des 2026), TETAPI dokumentasi resmi TikFinity tidak mendokumentasikan alamat ini. Status: COMMUNITY-VERIFIED, OFFICIALLY UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION di PC Sean.
- Payload TikFinity teramati komunitas: JSON {event: string, data: object}, event contoh: chat, gift, subscribe. Nama field di dalam data: UNVERIFIED sampai fixture aktual direkam.
- Bridge -> Godot: ws://127.0.0.1:8765, JSON text frame, protocol_version "1.0".
- Broadcast: OBS / TikTok LIVE Studio, canvas 1080x1920 portrait 9:16, Godot stretch mode canvas_items, aspect keep.

## Game
- Fase (detik): CHALLENGE 15, JOIN 15, TROLL_BATTLE 45, REVENGE 30, FINAL_CHAOS 15, RESULT 10. Total 130.
- State: BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR. MATCH = fase TROLL_BATTLE.
- Pemain aktif maks 24 (12 per tim), antrean penonton tak terbatas di registry, yang tampil di arena maks 24.
- Tim: RED vs BLUE. Personal Rivalry utama, Team Rivalry pendukung.
- Skor: Challenge 30%, Voting 30%, Counter 25%, Activity 15%. Gift TIDAK menambah skor kemenangan.
- Gift tier 1-4: Small Prank, Transformation, Major Sabotage, Ultimate Chaos. Gift membeli intervensi komedi, bukan kemenangan.
- 12 prank: GIANT_HEAD, TINY_BODY, CLOWN_TRANSFORM, SLIPPERY_FLOOR, TOMATO_RAIN, FOAM_EXPLOSION, STICKY_NET, WIND_BLAST, GRAVITY_FLIP, FUNNY_FACE, SILLY_DANCE, REVERSE_CONTROL.
- Perintah chat: JOIN, RED, BLUE, TROLL, COUNTER, REVENGE, VOTE <username>. Case-insensitive, tanpa prefix wajib; prefix "!" diterima.
- Challenge final: TEBAK KATA KILAT — 3 petunjuk + huruf acak per ronde (jendela 5 dtk/soal), jawaban diketik langsung di komen; benar pertama per soal 6–10 poin, berikutnya 5/3/2, maks 10/ronde, 1 jawaban berpoin/pemain/ronde + cooldown tebakan salah 2 dtk (anti-spam).
- Config: `config/*.json` sumber nilai tunable (fase/cooldown/bobot/like/maks pemain/gift tier) via bridge config loader; file rusak/hilang = fallback nilai kanonis ini + log peringatan. Gift mapping hanya jalan bila enabled + gift_id nyata.
- Audio: diegetic (SFX 12 prank, sorak penonton, gift, chaos, sting counter/revenge) + non-diegetic (musik loop orisinal, announcer TTS Bahasa Indonesia fallback banner, countdown, jingle) — semua sintesis prosedural orisinal, tanpa musik/SFX berhak cipta; ducking + rate-limit announcer + cooldown SFX + mute.
- Queue maks 500 event, TTL 30 detik, prioritas: SYSTEM > MATCH_STATE > GIFT > PLAYER_COMMAND > COMMUNITY > COSMETIC.
- Cooldown: join 5 dtk/pemain, prank 8 dtk/pengirim, counter window 5 dtk, revenge 1x/fase/pemain, gift tier cooldown 5/10/20/45 dtk.
- Like meter: 500 like = Community Chaos (config), reset sesudah trigger, cooldown 60 dtk.
- Target performa (target awal, wajib profiling): 60 FPS, event-to-screen < 500 ms lokal, maks 24 karakter, maks 12 efek aktif bersamaan.
- Balancing terukur simulasi (26 Des 2026, TW-DEC-013, `BALANCING-REPORT.md`): harness `tools/balance-sim.js` 2000 match x 8 skenario memakai MatchEngine nyata; gift tidak menaikkan win-rate material pada skill setara; late joiner (join sesudah CHALLENGE) komponen challenge netral 30 via config; gift tier 1/2 tidak membuka counter window (`counterable_tier_1_2=false`), korban tetap dapat revenge.
- Anti-abuse mitigasi lunak (TW-DEC-014, `config/anti_abuse.json`): bobot vote burst/nama-mirip menurun + cap efektif per target/jendela, join burst antre, rate-limit chat per pemain+global + coalescing, shield korban beruntun (revenge menembus), dedup gift + cooldown tier 3/4 arena-wide, sensor username tampil + tanda impersonation host, throttle notice/announcer nama sama. Multi-akun sabar tidak bisa dicegah sempurna dari event chat saja.

## Aturan penulisan
- Bahasa dokumen: Indonesia. Identifier/class/file/API: Inggris.
- Setiap asumsi dilabeli. Yang belum terverifikasi: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Jangan mengarang field payload TikFinity, gift ID, atau harga gift.
