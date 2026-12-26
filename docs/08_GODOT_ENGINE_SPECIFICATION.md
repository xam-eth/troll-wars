# 08 — Godot Engine Specification — TROLL WARS

> Spesifikasi Godot untuk TROLL WARS. Nilai mengikuti `CANONICAL-CONSTANTS.md`.
> Engine: **Godot 4.4 stable, GDScript, renderer Compatibility.**
> Bahasa dokumen: Indonesia. Identifier/class/file/API: Inggris.
> Belum terverifikasi dilabeli: `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
> Target performa adalah target awal yang wajib dibuktikan lewat profiling, bukan klaim hasil.

---

## 1. Purpose dan Batas

Godot adalah pemilik permainan: state machine pertandingan, Personal Rivalry (inti), Team RED/BLUE (pendukung), prank, counter, revenge, scoring, rendering arena dan UI portrait 1080x1920.

Godot **bukan** klien TikTok/TikFinity. Satu-satunya koneksi jaringan Godot adalah WebSocket client ke Node Bridge di `ws://127.0.0.1:8765`, JSON text frame, `protocol_version "1.0"` (detail: `11_WEBSOCKET_PROTOCOL.md`).

Prinsip:

- Satu sumber kebenaran game state (lihat §7).
- Gift = intervensi komedi; tidak menambah skor kemenangan.
- Skor: Challenge 30%, Voting 30%, Counter 25%, Activity 15%.
- Maks 24 karakter tampil (12 per tim), maks 12 efek aktif bersamaan.
- Fase: CHALLENGE 15, JOIN 15, TROLL_BATTLE 45, REVENGE 30, FINAL_CHAOS 15, RESULT 10 detik; total 130 detik. State MATCH = fase TROLL_BATTLE.

---

## 2. Instalasi dan Setup Project

### 2.1 Instalasi Godot 4.4

1. Unduh Godot **4.4 stable** (varian standar, bukan .NET, karena bahasa proyek GDScript) dari situs resmi Godot.
2. Catat versi persis editor yang dipakai (mis. hasil `Godot --version`) di catatan rilis proyek; semua anggota tim memakai versi sama.
3. Untuk export Windows, unduh export templates **versi yang sama persis** (4.4 stable) lewat menu editor `Editor > Manage Export Templates` atau manual dari situs resmi.
4. Jangan mencampur versi editor dan templates; ketidakcocokan adalah sumber error export yang umum.

> Catatan verifikasi: ketersediaan build 4.4 stable dan perilaku WebSocketPeer di bawah ini terverifikasi dari docs resmi Godot 4.4 sesuai CANONICAL-CONSTANTS. Langkah klik UI persis dapat berbeda antar build; bila berbeda, ikuti editor yang terinstal dan catat perbedaannya.

### 2.2 Membuat Project

1. Buat project baru bernama `troll-wars` (folder `game/` di repo).
2. Renderer: **Compatibility** (dipilih saat pembuatan project; dapat diperiksa di `Project Settings > Rendering > Renderer > Rendering Method = gl_compatibility`).
3. Bahasa script: GDScript untuk semua script proyek.
4. Main scene: `res://scenes/Main.tscn`.
5. Aktifkan version control ignore untuk folder `.godot/` hasil generate editor.

Alasan Compatibility: kebutuhan visual TROLL WARS adalah 2D/2.5D ringan portrait untuk capture OBS; Compatibility memberi beban GPU rendah dan kompatibilitas luas di PC streamer. Ini keputusan proyek kanonis, bukan klaim hasil benchmark.

### 2.3 Display Portrait dan Stretch

`Project Settings > Display > Window`:

| Setting | Nilai | Keterangan |
|---|---|---|
| Viewport Width | 1080 | Canvas portrait 9:16 |
| Viewport Height | 1920 | Canvas portrait 9:16 |
| Stretch Mode | `canvas_items` | Kanonis |
| Stretch Aspect | `keep` | Kanonis; aspect dipertahankan, tidak distorsi |
| Window Width/Height override (dev) | Mis. 540x960 | Hanya kenyamanan dev; bukan resolusi logika |
| Handheld Orientation | Portrait | Konsistensi metadata |

Konsekuensi desain UI:

- Semua layout dirancang pada kanvas logika 1080x1920.
- `aspect keep` berarti pada window yang aspect-nya berbeda akan ada area kosong (letterbox/pillarbox), bukan gambar melar. OBS capture harus diarahkan ke area game 9:16; operator memastikan tidak ada area kosong ikut tersiar.
- Elemen kritis (HUD, timer, skor) diberi margin aman dari tepi agar tidak tertutup UI TikTok LIVE di ponsel penonton. Margin persis adalah keputusan desain UI yang diuji di perangkat nyata; jangan mengarang angka aman universal.

### 2.4 Input

Input utama permainan berasal dari penonton lewat Bridge, bukan keyboard/mouse. Input lokal hanya untuk operator/streamer:

| Action (Input Map) | Usulan binding awal | Fungsi |
|---|---|---|
| `operator_start_match` | Enter | Mulai pertandingan dari IDLE |
| `operator_reset` | R | Reset ke IDLE (dengan konfirmasi UI) |
| `operator_toggle_debug` | F1 | Overlay debug dev |
| `operator_force_next_phase` | N | Paksa fase berikutnya (dev/pengujian saja) |

Aturan:

- Action dev (`force_next_phase`, debug) tidak boleh aktif pada build siaran kecuali operator sadar mengaktifkannya; pertimbangkan memisahkannya lewat feature tag / export preset.
- Tidak ada input penonton yang langsung menjadi `InputEvent` Godot; semua lewat protokol.
- Binding final adalah keputusan operator; tabel di atas adalah usulan awal, bukan kanonis.

### 2.5 Physics

- Gunakan physics 2D bawaan Godot hanya bila prank membutuhkannya (mis. SLIPPERY_FLOOR, WIND_BLAST, GRAVITY_FLIP, FOAM_EXPLOSION).
- Karakter utama sebaiknya digerakkan oleh animasi/tween terkontrol, bukan simulasi fisika bebas, agar hasil visual dapat diprediksi dan diulang.
- Collision layer/mask didokumentasikan di project settings dan dipakai konsisten:

| Layer | Nama usulan | Isi |
|---|---|---|
| 1 | `arena` | Lantai/dinding arena |
| 2 | `characters` | Karakter pemain |
| 3 | `effects` | Proyektil/partikel prank yang butuh tabrakan |
| 4 | `pickups` | Objek interaktif arena bila ada |

- Physics tick mengikuti default proyek kecuali profiling membuktikan perlu diubah; perubahan dicatat beserta alasannya.
- Tidak ada klaim performa fisika sebelum profiling dengan 24 karakter + 12 efek.

### 2.6 Audio

- Bus audio usulan: `Master`, `Music`, `SFX`, `UI`, `Voice` (bila ada announcer).
- Setiap prank memiliki SFX sendiri yang dipicu bersama efek visual; SFX tidak boleh menumpuk tanpa batas: batasi jumlah suara bersamaan per jenis dan total, mengikuti batas 12 efek aktif.
- Musik latar per fase (IDLE/MATCH/REVENGE/FINAL_CHAOS/RESULT) dengan transisi fade; volume musik di bawah SFX penting.
- Audio untuk siaran keluar lewat output yang ditangkap OBS/TikTok LIVE Studio; operator memverifikasi routing di mesin siaran. Godot tidak mengendalikan mixer OBS.
- Format file audio mengikuti dukungan Godot 4.4 (mis. OGG Vorbis/WAV); pilihan final dicatat saat aset dibuat. Jangan mengarang lisensi aset: hanya aset yang hak pakainya jelas.

### 2.7 Export Windows

1. Pasang export templates 4.4 stable yang cocok dengan editor.
2. Buat export preset `Windows Desktop`, arsitektur mengikuti mesin target streamer (umumnya x86_64; verifikasi di PC Sean).
3. Nama output usulan: `build/windows/TrollWars.exe` beserta file `.pck` pendamping bila tidak di-embed.
4. Uji hasil export di luar editor: jalankan `.exe`, hubungkan ke Bridge lokal, jalankan pertandingan simulasi penuh, capture di OBS pada 1080x1920.
5. Catat versi Godot, versi Bridge, dan `protocol_version "1.0"` pada catatan rilis; ketiganya harus cocok.
6. Code signing dan distribusi publik di luar cakupan dokumen ini; jangan mengklaim build siap distribusi sebelum diuji di PC Sean.

---

## 3. Struktur Folder Project (usulan)

```text
game/
  project.godot
  scenes/
    Main.tscn
    Arena.tscn
    Player.tscn
    CharacterBase.tscn
    effects/
      GiantHead.tscn
      TinyBody.tscn
      ClownTransform.tscn
      SlipperyFloor.tscn
      TomatoRain.tscn
      FoamExplosion.tscn
      StickyNet.tscn
      WindBlast.tscn
      GravityFlip.tscn
      FunnyFace.tscn
      SillyDance.tscn
      ReverseControl.tscn
    ui/
      HUD.tscn
      PlayerCard.tscn
      GiftNotification.tscn
      Leaderboard.tscn
      ResultScreen.tscn
      ConnectionIndicator.tscn
  scripts/
    core/
      GameStateMachine.gd
      MatchManager.gd
      ScoreManager.gd
      ConfigLoader.gd
      EventBus.gd
    players/
      PlayerRegistry.gd
      PlayerController.gd
      TeamManager.gd
    rivalry/
      RivalryManager.gd
      ChallengeManager.gd
      VotingManager.gd
    prank/
      PrankManager.gd
      PrankEffect.gd
    revenge/
      RevengeManager.gd
      CounterManager.gd
    scoring/
      ScoreCalculator.gd
    networking/
      BridgeClient.gd
      MessageValidator.gd
      MessageRouter.gd
    ui/
      HUDController.gd
      PlayerCardController.gd
      GiftNotificationController.gd
      LeaderboardController.gd
      ResultScreenController.gd
  assets/
    characters/
    effects/
    ui/
    audio/
      music/
      sfx/
    fonts/
```

Nama folder/file di atas adalah struktur yang dispesifikasikan dokumen ini untuk dibangun; ia bukan klaim file sudah ada.

---

## 4. Scene Architecture

Konvensi pembacaan tiap scene: fungsi, tanggung jawab, node utama/child, script, dependency, signal, method publik, data masuk/keluar.

### 4.1 Main (`scenes/Main.tscn`)

- **Fungsi:** Root aplikasi; merakit Arena + UI + networking; pemilik urutan boot.
- **Tanggung jawab:** Instansiasi komponen tingkat atas, menghubungkan signal antar komponen, memulai koneksi Bridge, menangani input operator global.
- **Node utama/child:** `Main (Node)` → `Arena`, `UILayer (CanvasLayer)` berisi HUD/Leaderboard/ResultScreen/GiftNotification stack/ConnectionIndicator, `BridgeClient (Node)`, `GameStateMachine (Node)`, `MatchManager (Node)`.
- **Script:** `scripts/core/Main.gd` (usulan) atau logika boot minimal di root.
- **Dependency:** Semua scene tingkat atas; config yang dimuat ConfigLoader.
- **Signal keluar:** `boot_completed`, `operator_action(action_name)`.
- **Method publik:** `start_match()`, `reset_to_idle()`.
- **Data masuk:** Input operator; status koneksi dari BridgeClient.
- **Data keluar:** Perintah mulai/reset ke MatchManager; tampilan gabungan untuk capture OBS.
- **Failure:** Scene anak gagal dimuat → masuk state ERROR dengan pesan jelas, bukan layar hitam diam.
- **Acceptance:** Boot dingin sampai IDLE/CONNECTING terlihat; tidak ada error merah di log pada alur normal.

### 4.2 Arena (`scenes/Arena.tscn`)

- **Fungsi:** Panggung pertandingan portrait tempat karakter RED/BLUE dan efek prank tampil.
- **Tanggung jawab:** Layout posisi 12 slot per tim, latar arena, batas area bermain, lapisan efek (depan/belakang karakter), kamera/view tetap portrait.
- **Node utama/child:** `Arena (Node2D)` → `Background`, `TeamRedSlots (Node2D)`, `TeamBlueSlots (Node2D)`, `Characters (Node2D)`, `EffectsBack (Node2D)`, `EffectsFront (Node2D)`, `ArenaBounds (StaticBody2D)` bila fisika dipakai.
- **Script:** `scripts/core/ArenaController.gd` (usulan).
- **Dependency:** Player scene, effect scenes, TeamManager untuk penempatan.
- **Signal:** `character_spawned(user_id)`, `character_removed(user_id)`, `effect_started(prank_id, target_user_id)`, `effect_finished(prank_id, target_user_id)`.
- **Method publik:** `spawn_character(player_data) -> bool`, `remove_character(user_id)`, `get_character(user_id)`, `play_effect(prank_id, target_user_id, source_user_id) -> bool`, `clear_arena()`.
- **Data masuk:** Data pemain aktif dari PlayerRegistry; permintaan efek dari PrankManager.
- **Data keluar:** Referensi node karakter; status berhasil/gagal spawn/efek.
- **Internal state:** Peta user_id → node karakter; slot terisi per tim; jumlah efek aktif.
- **Validation:** Spawn ditolak bila tim penuh (12) atau user sudah tampil; efek ditolak bila efek aktif = 12.
- **Edge:** Target keluar saat efek berjalan → efek dibersihkan aman, tidak error.
- **Acceptance:** 24 karakter tampil tanpa tumpang tindih tidak terbaca pada 1080x1920; 12 efek bersamaan tidak menjatuhkan FPS di bawah target setelah profiling.

### 4.3 Player (`scenes/Player.tscn`) dan CharacterBase (`scenes/CharacterBase.tscn`)

- **Fungsi:** Representasi visual satu pemain di arena.
- **Tanggung jawab:** Menampilkan karakter, nama/username, warna tim, indikator rival, animasi idle/kena prank/menang/kalah; menerima transformasi prank (kepala besar, badan kecil, badut, wajah lucu, tarian konyol).
- **Node utama/child:** `Player (Node2D)` mewarisi/menginstansiasi `CharacterBase` → `Body (Node2D)` berisi sprite/animasi, `HeadAnchor`, `NameLabel`, `TeamIndicator`, `RivalIndicator`, `StatusIcons`, `AnimationPlayer`, `AudioStreamPlayer2D` untuk SFX personal.
- **Script:** `scripts/players/PlayerController.gd`; basis bersama di CharacterBase script bila diperlukan.
- **Dependency:** Aset karakter; PrankEffect untuk transformasi.
- **Signal:** `animation_finished(anim_name)`, `transformation_applied(prank_id)`, `transformation_cleared(prank_id)`.
- **Method publik:** `setup(player_data)`, `set_team(team)`, `set_rival_highlight(enabled)`, `play_animation(anim_name)`, `apply_transformation(prank_id, duration)`, `clear_transformations()`, `set_display_name(username)`.
- **Data masuk:** `user_id`, `username`, `team`, status rival.
- **Data keluar:** Status animasi/transformasi untuk PrankManager.
- **Internal state:** Identitas pemain, tim, transformasi aktif beserta sisa durasi.
- **Validation:** Username dibatasi panjang tampil dan dibersihkan dari karakter kontrol sebelum masuk label.
- **Edge:** Transformasi bertumpuk: aturan tumpuk/timpa per prank didefinisikan di PrankManager; karakter tidak boleh berakhir dalam skala/rotasi rusak sesudah efek selesai (selalu kembali ke baseline).
- **Acceptance:** Setiap transformasi kembali persis ke tampilan baseline sesudah durasi habis, termasuk bila pertandingan berganti fase di tengah efek.

### 4.4 Effect Scenes (12 prank kanonis)

Setiap prank adalah scene efek mandiri yang mewarisi kontrak `PrankEffect` (§5.4). Daftar kanonis:

| Prank ID | Scene | Jenis | Catatan visual (usulan, bukan klaim aset) |
|---|---|---|---|
| GIANT_HEAD | `effects/GiantHead.tscn` | Transformasi target | Kepala target membesar sementara |
| TINY_BODY | `effects/TinyBody.tscn` | Transformasi target | Badan target mengecil sementara |
| CLOWN_TRANSFORM | `effects/ClownTransform.tscn` | Transformasi target | Kostum/rias badut sementara |
| SLIPPERY_FLOOR | `effects/SlipperyFloor.tscn` | Area | Lantai licin, karakter tergelincir |
| TOMATO_RAIN | `effects/TomatoRain.tscn` | Area/target | Hujan tomat ke area target |
| FOAM_EXPLOSION | `effects/FoamExplosion.tscn` | Area | Ledakan busa menutupi area |
| STICKY_NET | `effects/StickyNet.tscn` | Target | Jaring lengket menahan target |
| WIND_BLAST | `effects/WindBlast.tscn` | Area | Hembusan angin mendorong karakter |
| GRAVITY_FLIP | `effects/GravityFlip.tscn` | Area/global sesaat | Gravitasi/rotasi arena terbalik sesaat |
| FUNNY_FACE | `effects/FunnyFace.tscn` | Transformasi target | Wajah lucu sementara |
| SILLY_DANCE | `effects/SillyDance.tscn` | Target | Tarian konyol paksa |
| REVERSE_CONTROL | `effects/ReverseControl.tscn` | Target | Gerakan/arah target terbalik sementara |

Kontrak bersama tiap effect scene:

- **Fungsi:** Memainkan satu prank secara visual + SFX selama durasi terdefinisi, lalu membersihkan diri.
- **Tanggung jawab:** Animasi/partikel sendiri; tidak mengubah skor; tidak memutuskan target (target diputuskan sebelum efek dibuat).
- **Node utama/child:** Root `Node2D` dengan script turunan `PrankEffect`; child sesuai kebutuhan (`GPUParticles2D`/`CPUParticles2D`, `AnimatedSprite2D`, `AnimationPlayer`, `AudioStreamPlayer`, `Timer` durasi).
- **Dependency:** Node target (untuk efek target), Arena (untuk efek area), aset efek.
- **Signal:** `effect_finished(prank_id, target_user_id)` tepat satu kali.
- **Method publik:** `setup(context: Dictionary)`, `play()`, `stop_early()`.
- **Data masuk:** `prank_id`, `target_user_id` (boleh kosong untuk area/global), `source_user_id`, durasi dari config.
- **Data keluar:** Signal selesai; tidak ada perubahan skor.
- **Validation:** `setup` gagal bila target wajib tetapi tidak ada; PrankManager menangani kegagalan sebagai efek ditolak, bukan crash.
- **Failure/edge:** Target hilang di tengah efek → efek berhenti dan membersihkan partikel; `stop_early()` idempoten (aman dipanggil berkali-kali).
- **Performance:** Particle limit per efek ditetapkan dari profiling; efek memakai pooling bila spawn/despawn sering (§9).
- **Acceptance:** Tiap efek bisa dimainkan sendiri di scene uji, selesai tepat waktu, dan tidak meninggalkan node yatim.

### 4.5 UI: HUD (`scenes/ui/HUD.tscn`)

- **Fungsi:** Informasi pertandingan yang selalu terlihat.
- **Tanggung jawab:** Timer fase, nama fase, skor tim/rival, like meter, indikator Community Chaos cooldown, petunjuk perintah chat yang relevan dengan fase (mis. "Ketik JOIN", "Ketik COUNTER").
- **Node utama/child:** `HUD (Control)` → `PhaseLabel`, `TimerLabel`, `ScoreRed`, `ScoreBlue`, `LikeMeter (ProgressBar)`, `CommandHintLabel`, `RivalBanner`.
- **Script:** `scripts/ui/HUDController.gd`.
- **Dependency:** GameStateMachine (fase/timer), ScoreManager (skor), data LIKE_METER dari Bridge lewat MessageRouter.
- **Signal:** Tidak mengeluarkan signal gameplay; murni tampilan.
- **Method publik:** `set_phase(phase_name, seconds_left)`, `set_scores(red_score, blue_score)`, `set_like_meter(current, target)`, `set_command_hint(text)`, `set_rival_banner(left_name, right_name)`.
- **Data masuk:** Nilai tampilan siap pakai; HUD tidak menghitung skor/timer sendiri.
- **Validation:** Nilai negatif/NaN tidak ditampilkan mentah; clamp untuk tampilan.
- **Acceptance:** Semua teks terbaca pada pratinjau 360px lebar dan tidak tertutup area UI TikTok pada uji perangkat.

### 4.6 UI: PlayerCard (`scenes/ui/PlayerCard.tscn`)

- **Fungsi:** Kartu ringkas satu pemain (di daftar pemain/leaderboard/rival banner).
- **Tanggung jawab:** Username, warna tim, status (aktif/antre/rival), kontribusi/skor personal bila ditampilkan.
- **Node utama/child:** `PlayerCard (PanelContainer)` → `UsernameLabel`, `TeamStripe`, `StatusLabel`, `ScoreLabel`.
- **Script:** `scripts/ui/PlayerCardController.gd`.
- **Dependency:** Data pemain dari PlayerRegistry.
- **Signal:** `card_pressed(user_id)` hanya bila kartu interaktif untuk operator; default non-interaktif untuk siaran.
- **Method publik:** `setup(player_data)`, `update_score(value)`, `set_status(status)`.
- **Data masuk/keluar:** Data pemain masuk; tidak ada data gameplay keluar.
- **Edge:** Username sangat panjang dipotong dengan ellipsis, tidak merusak layout.

### 4.7 UI: GiftNotification (`scenes/ui/GiftNotification.tscn`)

- **Fungsi:** Pemberitahuan gift/prank yang baru terjadi.
- **Tanggung jawab:** Menampilkan pengirim, tier/prank, dan target secara komedi; antrean notifikasi agar tidak menumpuk menutupi arena; menegaskan gift adalah intervensi, bukan skor (mis. teks "prank masuk!", bukan "+skor").
- **Node utama/child:** `GiftNotification (Control)` → `MessageLabel`, `TierBadge`, `AnimationPlayer`.
- **Script:** `scripts/ui/GiftNotificationController.gd`.
- **Dependency:** Pesan GIFT_EFFECT/PRANK_TRIGGER yang sudah diterapkan.
- **Signal:** `notification_finished`.
- **Method publik:** `show_notification(source_username, prank_id, target_username, tier)`, `clear_notifications()`.
- **Internal state:** Antrean notifikasi maks terdefinisi; notifikasi lama dibuang bila antrean penuh.
- **Edge:** Banjir gift tidak menutupi arena: satu notifikasi tampil, sisanya antre/dibuang sesuai batas.
- **Acceptance:** Notifikasi tidak pernah menghalangi timer/skor dan hilang sendiri.

### 4.8 UI: Leaderboard (`scenes/ui/Leaderboard.tscn`)

- **Fungsi:** Peringkat pemain/tim selama dan sesudah pertandingan.
- **Tanggung jawab:** Menampilkan urutan skor personal dan/atau tim dari ScoreManager; menyorot rival utama.
- **Node utama/child:** `Leaderboard (Control)` → `TitleLabel`, `Rows (VBoxContainer)` berisi PlayerCard.
- **Script:** `scripts/ui/LeaderboardController.gd`.
- **Dependency:** ScoreManager, PlayerRegistry.
- **Signal:** Tidak ada signal gameplay keluar.
- **Method publik:** `refresh(entries: Array)`, `set_visible_for_phase(phase_name)`.
- **Data masuk:** Entri peringkat siap urut; Leaderboard tidak mengurutkan ulang dengan aturan berbeda.
- **Edge:** Seri (tie) ditampilkan sesuai urutan dari ScoreManager; UI tidak mengarang tie-breaker.

### 4.9 UI: ResultScreen (`scenes/ui/ResultScreen.tscn`)

- **Fungsi:** Layar hasil fase RESULT (10 detik).
- **Tanggung jawab:** Pemenang rivalitas personal, pemenang tim pendukung, rincian komponen skor (Challenge 30%, Voting 30%, Counter 25%, Activity 15%), momen prank terbaik bila datanya ada.
- **Node utama/child:** `ResultScreen (Control)` → `WinnerLabel`, `TeamResultLabel`, `ScoreBreakdown`, `RematchHintLabel`.
- **Script:** `scripts/ui/ResultScreenController.gd`.
- **Dependency:** Hasil final dari ScoreCalculator/MatchManager.
- **Signal:** `result_dismissed` saat fase RESULT selesai.
- **Method publik:** `show_result(result_data)`, `hide_result()`.
- **Data masuk:** `result_data` lengkap dari MatchManager; layar tidak menghitung ulang.
- **Acceptance:** Rincian komponen yang tampil menjumlah konsisten dengan total yang diumumkan ScoreManager.

### 4.10 UI: ConnectionIndicator (`scenes/ui/ConnectionIndicator.tscn`)

- **Fungsi:** Indikator status koneksi Bridge (dan status integrasi yang dilaporkan Bridge).
- **Tanggung jawab:** Menampilkan connected/connecting/reconnecting/error secara kecil dan jelas untuk streamer tanpa merusak tontonan.
- **Script:** controller UI sederhana.
- **Method publik:** `set_status(status)`.
- **Data masuk:** Status dari BridgeClient dan pesan status integrasi Bridge.
- **Edge:** Indikator tidak berkedip mengganggu; perubahan status juga dicatat di log.

---

## 5. Script Architecture

### 5.1 Core

#### GameStateMachine (`scripts/core/GameStateMachine.gd`)

- **Fungsi:** Satu sumber kebenaran state pertandingan.
- **Tanggung jawab:** Menyimpan state saat ini, memvalidasi transisi, menjalankan timer fase, mengumumkan perubahan state.
- **Dependency:** Config fase (durasi kanonis), EventBus.
- **Signal:** `state_changed(old_state, new_state)`, `phase_time_left(seconds)`, `phase_finished(state)`.
- **Method publik:** `get_state() -> String`, `request_transition(next_state) -> bool`, `start_match()`, `reset_to_idle()`, `force_error(reason)`.
- **Data masuk:** Permintaan transisi dari MatchManager/operator/BridgeClient (reconnecting/error).
- **Data keluar:** Signal perubahan state ke semua pendengar.
- **Validation:** Transisi ilegal ditolak dan dicatat (mis. IDLE langsung ke RESULT).
- **Acceptance:** Tidak ada script lain yang menyimpan salinan state pertandingan sebagai kebenaran; yang lain membaca dari sini.

#### MatchManager (`scripts/core/MatchManager.gd`)

- **Fungsi:** Orkestrator satu pertandingan 130 detik.
- **Tanggung jawab:** Urutan fase CHALLENGE→JOIN→MATCH(TROLL_BATTLE)→REVENGE→FINAL_CHAOS→RESULT→IDLE, memicu manajer lain per fase, menyusun result_data, melaporkan MATCH_STATE/SCORE_UPDATE/RESULT ke Bridge.
- **Dependency:** GameStateMachine, RivalryManager, TeamManager, ScoreManager, BridgeClient.
- **Signal:** `match_started(match_id)`, `match_finished(result_data)`.
- **Method publik:** `start_match()`, `abort_match(reason)`, `get_match_snapshot() -> Dictionary`.
- **Internal state:** `match_id`, waktu mulai fase, daftar peserta pertandingan.
- **Edge:** Abort di tengah fase membersihkan efek dan mengembalikan karakter ke baseline sebelum IDLE.

#### ScoreManager / ScoreCalculator (`scripts/core/ScoreManager.gd`, `scripts/scoring/ScoreCalculator.gd`)

- **Fungsi:** Menghitung dan menyimpan skor.
- **Tanggung jawab:** Komponen Challenge 30%, Voting 30%, Counter 25%, Activity 15%; skor personal rival dan agregat tim; tie-breaker terdefinisi dan terdokumentasi di kode/config.
- **Dependency:** ChallengeManager, VotingManager, CounterManager, data activity dari pesan Bridge.
- **Signal:** `score_changed(entries)`, `final_result_ready(result_data)`.
- **Method publik:** `add_challenge_result(...)`, `add_vote(...)`, `add_counter_result(...)`, `add_activity(...)`, `get_standings() -> Array`, `calculate_final() -> Dictionary`, `reset_scores()`.
- **Validation:** Gift tidak memiliki jalur masuk ke ScoreManager. Ini disengaja dan diaudit.
- **Acceptance:** Contoh hitung manual cocok dengan output untuk skenario uji yang diketahui.

#### ConfigLoader (`scripts/core/ConfigLoader.gd`)

- **Fungsi:** Memuat config game yang relevan untuk Godot (durasi fase, batas efek, durasi prank) dari nilai kanonis/default.
- **Tanggung jawab:** Validasi nilai, fallback aman bila config rusak, tidak crash.
- **Catatan:** Config gift/prank/cooldown utama milik Bridge (`config/*.json`, dokumen 13). Godot tidak menduplikasi pemetaan gift platform.
- **Method publik:** `load_config() -> bool`, `get_value(key, default_value)`.

#### EventBus (`scripts/core/EventBus.gd`, autoload)

- **Fungsi:** Saluran signal global untuk peristiwa lintas komponen (state berubah, prank diterapkan, skor berubah).
- **Aturan:** EventBus hanya untuk notifikasi, bukan tempat menyimpan state dan bukan jalur perintah yang menyembunyikan dependency. Pemakaian berlebihan dilarang; dependency langsung lebih diutamakan bila jelas.

### 5.2 Players

#### PlayerRegistry (`scripts/players/PlayerRegistry.gd`)

- **Fungsi:** Daftar pemain yang dikenal Godot: aktif di arena maks 24.
- **Tanggung jawab:** Tambah/hapus pemain aktif, peta user_id→data, promosi antrean sesuai pesan Bridge, status tim.
- **Dependency:** Arena untuk spawn/remove visual, TeamManager.
- **Signal:** `player_joined(player_data)`, `player_left(user_id)`, `player_team_changed(user_id, team)`.
- **Method publik:** `join_player(player_data) -> bool`, `leave_player(user_id)`, `get_player(user_id)`, `get_active_players() -> Array`, `is_active(user_id) -> bool`, `clear()`.
- **Validation:** Join ditolak bila arena penuh, tim penuh (12), atau user sudah aktif; penolakan dilaporkan agar Bridge bisa meng-ACK dengan benar.
- **Catatan:** Registry penonton tak terbatas milik Bridge; Godot hanya memegang yang aktif/tampil dan yang relevan untuk pertandingan.

#### TeamManager (`scripts/players/TeamManager.gd`)

- **Fungsi:** Keanggotaan RED/BLUE dan keseimbangan tim.
- **Method publik:** `assign_team(user_id, requested_team) -> String`, `get_team_count(team) -> int`, `get_team_members(team) -> Array`.
- **Validation:** Permintaan tim yang penuh diarahkan sesuai aturan config (tolak atau tim lain) secara eksplisit, tidak diam-diam.

#### PlayerController (`scripts/players/PlayerController.gd`)

- Script scene Player; lihat §4.3.

### 5.3 Rivalry, Challenge, Voting

#### RivalryManager (`scripts/rivalry/RivalryManager.gd`)

- **Fungsi:** Inti Personal Rivalry: memilih/memelihara pasangan rival utama pertandingan.
- **Tanggung jawab:** Penetapan rival dari peserta, penyorotan visual, pelacakan prank/counter antar rival, penentuan pemenang personal bersama ScoreManager.
- **Dependency:** PlayerRegistry, ScoreManager, HUD rival banner.
- **Signal:** `rivals_selected(left_user_id, right_user_id)`, `rivalry_event(kind, source_user_id, target_user_id)`.
- **Method publik:** `select_rivals() -> bool`, `get_rivals() -> Dictionary`, `is_rival(user_id) -> bool`, `record_prank(source_user_id, target_user_id)`.
- **Edge:** Peserta kurang dari dua → pertandingan tidak memaksakan rival palsu; alur menunggu/IDLE dengan petunjuk JOIN sesuai keputusan gameplay.

#### ChallengeManager (`scripts/rivalry/ChallengeManager.gd`)

- **Fungsi:** Fase CHALLENGE 15 detik dan penilaian komponen Challenge 30%.
- **Tanggung jawab:** Menampilkan tantangan, mengumpulkan hasil (dari mekanisme yang ditetapkan gameplay), menyerahkan nilai ke ScoreManager.
- **Catatan:** Mekanisme challenge persis (apa yang dilakukan pemain/penonton) adalah keputusan gameplay di dokumen gameplay; arsitektur ini hanya menyediakan tempat dan alur nilainya. Jangan mengarang mekanik di kode tanpa keputusan tersebut.

#### VotingManager (`scripts/rivalry/VotingManager.gd`)

- **Fungsi:** Voting penonton komponen 30% lewat perintah `VOTE <username>`.
- **Tanggung jawab:** Menerima vote yang sudah divalidasi Bridge, satu vote berlaku per penonton per jendela voting (aturan final di config/gameplay), tally, serahkan ke ScoreManager.
- **Method publik:** `open_voting()`, `close_voting()`, `record_vote(voter_user_id, target_user_id) -> bool`, `get_tally() -> Dictionary`.
- **Validation:** Target vote harus peserta valid; vote di luar jendela ditolak.

### 5.4 Prank, Counter, Revenge

#### PrankManager (`scripts/prank/PrankManager.gd`)

- **Fungsi:** Gerbang tunggal semua prank di Godot.
- **Tanggung jawab:** Menerima permintaan prank ternormalisasi, memeriksa state/target/batas 12 efek/aturan tumpuk, menginstansiasi effect scene, melacak efek aktif, melaporkan hasil untuk ACK.
- **Dependency:** Arena, PlayerRegistry, RivalryManager, config durasi prank.
- **Signal:** `prank_applied(prank_id, source_user_id, target_user_id)`, `prank_rejected(prank_id, reason)`, `prank_finished(prank_id, target_user_id)`.
- **Method publik:** `request_prank(prank_id, source_user_id, target_user_id) -> Dictionary` (hasil: applied/rejected + alasan), `get_active_effect_count() -> int`, `clear_all_effects()`.
- **Validation:** `prank_id` harus salah satu dari 12 prank kanonis; target wajib ada untuk prank target; efek aktif < 12; fase mengizinkan prank.
- **Edge:** Permintaan saat FINAL_CHAOS/RESULT mengikuti aturan fase; RESULT tidak menerima prank baru.

#### PrankEffect (`scripts/prank/PrankEffect.gd`, base class)

- **Fungsi:** Kontrak dasar semua effect scene (§4.4).
- **Method publik:** `setup(context)`, `play()`, `stop_early()`.
- **Signal:** `effect_finished(prank_id, target_user_id)`.
- **Aturan:** `effect_finished` dipancarkan tepat satu kali; pembersihan node adalah tanggung jawab PrankManager/pool, bukan efek yang menghapus dirinya tanpa koordinasi.

#### CounterManager (`scripts/revenge/CounterManager.gd`)

- **Fungsi:** Counter window 5 detik sesudah prank tertentu; komponen skor Counter 25%.
- **Tanggung jawab:** Membuka jendela counter untuk target/rival, menerima `COUNTER` yang lolos validasi, menilai keberhasilan, menyerahkan nilai ke ScoreManager, memicu visual balasan.
- **Signal:** `counter_window_opened(target_user_id, seconds)`, `counter_resolved(success, source_user_id, target_user_id)`.
- **Method publik:** `open_counter_window(target_user_id)`, `record_counter(user_id) -> bool`, `is_window_open() -> bool`.
- **Validation:** Counter di luar jendela atau dari user yang tidak berhak ditolak.

#### RevengeManager (`scripts/revenge/RevengeManager.gd`)

- **Fungsi:** Fase REVENGE 30 detik; revenge 1x/fase/pemain.
- **Tanggung jawab:** Menentukan siapa berhak revenge (mis. pihak yang paling banyak kena prank), menerima `REVENGE`, memicu prank balasan yang diperkuat secara visual, mencatat pemakaian per pemain.
- **Signal:** `revenge_used(user_id, target_user_id)`, `revenge_rejected(user_id, reason)`.
- **Method publik:** `begin_revenge_phase()`, `request_revenge(user_id) -> Dictionary`, `has_used_revenge(user_id) -> bool`.
- **Validation:** Pemakaian kedua dalam fase yang sama ditolak.

### 5.5 Networking

#### BridgeClient (`scripts/networking/BridgeClient.gd`)

- **Fungsi:** Klien WebSocketPeer ke Bridge; satu-satunya kode jaringan Godot.
- **Tanggung jawab:** Connect/reconnect dengan backoff, handshake HELLO, heartbeat PONG, menerima pesan, menyerahkan ke MessageValidator/Router, mengirim ACK/ERROR/laporan state.
- **Dependency:** MessageValidator, MessageRouter, GameStateMachine (status RECONNECTING/ERROR).
- **Signal:** `connection_status_changed(status)`, `message_received(message: Dictionary)`, `welcome_received(session_info)`.
- **Method publik:** `connect_to_bridge()`, `disconnect_from_bridge()`, `send_message(event_type, payload) -> bool`, `send_ack(event_id, status)`, `send_error(event_id, code, message)`, `is_connected() -> bool`.
- **Detail WebSocketPeer:** §6.

#### MessageValidator (`scripts/networking/MessageValidator.gd`)

- **Fungsi:** Memvalidasi pesan protokol masuk sebelum menyentuh game.
- **Tanggung jawab:** `protocol_version == "1.0"`, `event_id` ada, `event_type` dikenal, field payload wajib per tipe ada dan bertipe benar, deteksi duplikat `event_id` yang sudah diterapkan.
- **Method publik:** `validate(message) -> Dictionary` berisi `ok` dan `reason`.
- **Validation:** Pesan invalid tidak diteruskan ke Router; dibalas ERROR bila `event_id` tersedia.

#### MessageRouter (`scripts/networking/MessageRouter.gd`)

- **Fungsi:** Mengarahkan pesan valid ke manajer yang tepat.
- **Tanggung jawab:** Peta `event_type` → handler (PLAYER_JOIN→PlayerRegistry, PRANK_TRIGGER→PrankManager, dst), mengumpulkan hasil handler untuk ACK.
- **Method publik:** `route(message) -> Dictionary` berisi status ACK.
- **Aturan:** Router tidak mengandung logika gameplay; ia hanya mengantar.

### 5.6 UI Controllers

HUDController, PlayerCardController, GiftNotificationController, LeaderboardController, ResultScreenController: lihat scene masing-masing (§4.5–§4.10). Aturan bersama: UI menampilkan, tidak menghitung skor, tidak mengubah state pertandingan.

### 5.7 Assets

- `assets/characters/`: sprite/animasi karakter dan variasi tim RED/BLUE.
- `assets/effects/`: sprite/partikel 12 prank.
- `assets/ui/`: panel, ikon, badge tier.
- `assets/audio/music/`, `assets/audio/sfx/`: musik fase dan SFX prank/UI.
- `assets/fonts/`: font dengan lisensi jelas untuk siaran komersial; catat lisensi di repo.
- Aturan: tidak ada aset yang hak pakainya tidak jelas; nama file Inggris, konsisten, tanpa spasi.

---

## 6. WebSocketPeer (Terverifikasi Godot 4.4)

API berikut terverifikasi dari docs resmi Godot 4.4 sesuai CANONICAL-CONSTANTS:

- `WebSocketPeer.connect_to_url(url)` — memulai koneksi ke `ws://127.0.0.1:8765`.
- `WebSocketPeer.poll()` — **wajib dipanggil tiap `_process`** agar koneksi bergerak (menerima/mengirim, transisi state).
- `WebSocketPeer.get_ready_state()` — memeriksa state koneksi (connecting/open/closing/closed).
- `WebSocketPeer.get_packet()` — mengambil paket masuk berikutnya; untuk protokol kita paket adalah text frame JSON yang di-decode UTF-8 lalu di-parse.
- `WebSocketPeer.send(...)` — mengirim data; protokol kita memakai text frame JSON.

Pola implementasi yang dispesifikasikan (pseudocode GDScript, bukan klaim sudah teruji):

```gdscript
# BridgeClient.gd — pola, bukan kode final
var peer: WebSocketPeer
var bridge_url := "ws://127.0.0.1:8765"

func connect_to_bridge() -> void:
    peer = WebSocketPeer.new()
    var err := peer.connect_to_url(bridge_url)
    if err != OK:
        _schedule_reconnect()
        return
    _set_status("connecting")

func _process(_delta: float) -> void:
    if peer == null:
        return
    peer.poll()  # wajib tiap frame
    match peer.get_ready_state():
        WebSocketPeer.STATE_OPEN:
            while peer.get_available_packet_count() > 0:
                var packet := peer.get_packet()
                _handle_text(packet.get_string_from_utf8())
        WebSocketPeer.STATE_CLOSED:
            _on_connection_closed()
        # STATE_CONNECTING / STATE_CLOSING: tunggu, tetap poll

func send_message(event_type: String, payload: Dictionary) -> bool:
    if peer == null or peer.get_ready_state() != WebSocketPeer.STATE_OPEN:
        return false
    var message := {
        "protocol_version": "1.0",
        "event_id": _new_event_id(),
        "event_type": event_type,
        "timestamp": Time.get_datetime_string_from_system(true),
        "payload": payload,
    }
    var err := peer.send(JSON.stringify(message).to_utf8_buffer())
    return err == OK
```

Catatan ketelitian:

- Nama konstanta state dan method pendukung lain (mis. jumlah paket tersedia, penutupan koneksi) harus diperiksa terhadap docs resmi Godot 4.4 saat implementasi; dokumen ini hanya mengklaim terverifikasi lima API yang disebut kanonis: `connect_to_url()`, `poll()`, `get_ready_state()`, `get_packet()`, `send()` text frame.
- Mengirim text frame: pastikan mode kirim menghasilkan text frame, bukan binary, sesuai protokol dokumen 11; verifikasi di implementasi dengan menangkap frame di sisi Bridge.
- `poll()` tidak boleh hanya dipanggil saat ada pesan; ia adalah pompa koneksi dan harus jalan tiap `_process` selama peer ada, termasuk saat CONNECTING dan CLOSING.

### 6.1 Pola Reconnect

1. Koneksi tertutup/gagal → status RECONNECTING (bila pertandingan berjalan) atau tetap CONNECTING/IDLE dengan indikator, sesuai §7.
2. Backoff eksponensial dengan jitter: usulan awal 1, 2, 4, 8, lalu maks 15 detik antar percobaan. Nilai persis adalah keputusan implementasi yang dicatat; yang wajib adalah tidak membanjiri Bridge dengan percobaan rapat.
3. Setiap percobaan membuat `WebSocketPeer` baru; peer lama dibuang.
4. Sesudah STATE_OPEN: kirim `HELLO`, tunggu `WELCOME`, terima snapshot `MATCH_STATE`, baru nyatakan connected.
5. Pesan keluar selama putus: ACK/ERROR untuk event lama tidak diantrekan tanpa batas; laporan state terbaru dikirim sesudah handshake. Prank tidak pernah "dikirim balik" oleh Godot.
6. Bila Bridge menolak versi protokol: masuk ERROR dengan pesan jelas; jangan reconnect membabi buta tanpa mengubah apa pun.

---

## 7. Game State — Satu Sumber Kebenaran

State kanonis: **BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR.**
MATCH = fase TROLL_BATTLE.

| State | Arti | Durasi | Masuk dari | Keluar ke |
|---|---|---|---|---|
| BOOT | Aplikasi mulai, memuat config/aset awal | — | (awal) | CONNECTING, ERROR |
| CONNECTING | Menghubungi Bridge pertama kali | — | BOOT | IDLE (WELCOME diterima), ERROR |
| IDLE | Siap, menunggu pertandingan dimulai | — | CONNECTING, RESULT, RECONNECTING pulih tanpa pertandingan | CHALLENGE, RECONNECTING, ERROR |
| CHALLENGE | Fase tantangan | 15 dtk | IDLE | JOIN, RECONNECTING*, ERROR |
| JOIN | Penonton bergabung, pilih tim | 15 dtk | CHALLENGE | MATCH, RECONNECTING*, ERROR |
| MATCH | Fase TROLL_BATTLE: prank/counter utama | 45 dtk | JOIN | REVENGE, RECONNECTING*, ERROR |
| REVENGE | Fase balas dendam | 30 dtk | MATCH | FINAL_CHAOS, RECONNECTING*, ERROR |
| FINAL_CHAOS | Chaos penutup, voting akhir | 15 dtk | REVENGE | RESULT, RECONNECTING*, ERROR |
| RESULT | Hasil ditampilkan | 10 dtk | FINAL_CHAOS | IDLE, RECONNECTING*, ERROR |
| RECONNECTING | Koneksi Bridge putus | — | State aktif mana pun | State pertandingan yang dilanjutkan atau IDLE |
| ERROR | Kesalahan fatal yang butuh operator | — | State mana pun | BOOT/IDLE sesudah operator bertindak |

\* Keputusan yang harus ditetapkan saat implementasi dan dicatat: apakah timer fase terus berjalan selama RECONNECTING (pertandingan lokal diteruskan) atau dijeda. Rekomendasi dokumen ini: pertandingan yang sudah berjalan diteruskan secara lokal sampai RESULT agar siaran tidak membeku, sementara event penonton baru berhenti; indikator reconnecting ditampilkan. Bila Sean memilih jeda, ubah tabel ini dan dokumen 11 bersamaan.

Aturan satu sumber kebenaran:

- Hanya GameStateMachine yang mengubah state; komponen lain meminta transisi.
- UI, PrankManager, VotingManager, dll membaca state dari GameStateMachine; tidak menyimpan salinan yang bisa berbeda.
- Bridge menerima laporan MATCH_STATE dari Godot; salinan fase di Bridge hanya untuk menyaring perintah lebih awal, bukan kebenaran.
- Setiap transisi dicatat di log dengan state lama, state baru, dan alasan.

---

## 8. Rendering dan Performance

Target awal kanonis (wajib profiling, bukan klaim):

| Target | Nilai |
|---|---|
| Frame rate | 60 FPS pada 1080x1920 |
| Event-to-screen | < 500 ms lokal (dari Bridge mengirim sampai efek terlihat) |
| Karakter tampil | Maks 24 (12 per tim) |
| Efek aktif bersamaan | Maks 12 |
| Resolusi internal/logika | 1080x1920, stretch `canvas_items`, aspect `keep` |

Ketentuan:

- **Profiling wajib** di PC Sean dengan skenario terberat: 24 karakter + 12 efek + HUD + notifikasi. Gunakan profiler bawaan Godot dan overlay dev (FPS, frame time, jumlah node, jumlah efek).
- **Particle limit:** tiap efek memiliki batas partikel tertulis; total partikel semua efek aktif dibatasi dari hasil profiling. Angka batas final tidak dikarang di dokumen ini; ia lahir dari pengukuran.
- **Pooling:** effect scene dan notifikasi yang sering muncul memakai object pool agar spawn/despawn tidak menyebabkan hitch. Pool dibersihkan saat kembali IDLE.
- **Node lifecycle:** setiap node efek yang dibuat harus memiliki jalur pembersihan yang pasti (selesai normal, stop_early, abort pertandingan, target hilang). Node yatim adalah bug.
- **Tekstur:** ukuran tekstur disesuaikan kebutuhan tampil portrait; jangan memuat tekstur raksasa untuk ikon kecil. Kompresi mengikuti pengaturan import Godot untuk Compatibility.
- **Draw call:** gabungkan elemen statis arena; hindari material/shader berat; renderer Compatibility adalah batas yang disengaja.
- **Degradasi anggun:** bila FPS turun, urutan pengorbanan: kurangi partikel → batasi efek bersamaan di bawah 12 → sederhanakan latar. Gameplay dan keterbacaan HUD tidak dikorbankan.
- **Pencatatan hasil:** hasil profiling (mesin, versi Godot, FPS rata-rata/terendah, skenario) dicatat di dokumen pengujian; sebelum ada catatan itu, tidak ada klaim "60 FPS tercapai".

---

## 9. Validation, Failure, Edge Cases (Godot)

- Pesan protokol invalid → ERROR/abaikan + log; tidak crash.
- `event_id` duplikat yang sudah diterapkan → ACK duplicate, tidak diterapkan dua kali.
- Prank ke target yang sudah keluar → ditolak dengan alasan; tidak dialihkan diam-diam.
- Join saat arena/tim penuh → ditolak dengan alasan agar Bridge memberi tahu antrean.
- Efek ke-13 saat 12 efek aktif → ditolak/digabung sesuai aturan PrankManager; ACK menyatakan hasilnya.
- Username kosong/sangat panjang/berkarakter kontrol → dibersihkan/dipotong untuk tampilan; identitas tetap `user_id`.
- Bridge mengirim fase yang bertentangan dengan state Godot → Godot menang; Bridge disinkronkan ulang lewat MATCH_STATE.
- Pertandingan diabort operator → efek dibersihkan, karakter baseline, state IDLE, laporan ke Bridge.
- Window di-resize operator → stretch `canvas_items` + aspect `keep` menjaga proporsi; layout tidak rusak.

---

## 10. Acceptance Criteria

1. Project Godot 4.4 Compatibility terbuka tanpa error; main scene Main; display 1080x1920, stretch `canvas_items`, aspect `keep` terverifikasi di Project Settings.
2. Semua scene §4 dan script §5 ada dengan kontrak signal/method sesuai dokumen.
3. BridgeClient connect ke `ws://127.0.0.1:8765`, handshake HELLO/WELCOME `protocol_version "1.0"`, heartbeat PONG, reconnect backoff terbukti saat Bridge dimatikan/dinyalakan.
4. Pertandingan simulasi penuh 130 detik berjalan melewati CHALLENGE 15 → JOIN 15 → MATCH 45 → REVENGE 30 → FINAL_CHAOS 15 → RESULT 10 → IDLE.
5. 24 karakter (12 RED + 12 BLUE) tampil; join ke-25 ditolak dengan alasan.
6. 12 prank kanonis masing-masing dapat dimainkan dan bersih sesudah selesai; efek ke-13 ditolak/ditangani sesuai aturan.
7. Skor akhir menjumlah dari Challenge 30% + Voting 30% + Counter 25% + Activity 15%; gift tidak mengubah skor.
8. Export Windows berjalan di luar editor dan tertangkap OBS portrait tanpa distorsi.
9. Profiling tercatat di mesin target; target 60 FPS dan event-to-screen < 500 ms dinilai dari data itu, bukan asumsi.

