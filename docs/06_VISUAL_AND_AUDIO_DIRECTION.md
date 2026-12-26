# 06 — VISUAL AND AUDIO DIRECTION — TROLL WARS

> Nilai kanonis bersumber dari `CANONICAL-CONSTANTS.md`. Konflik berarti
> dokumen ini yang salah. Dokumen ini tidak mengasumsikan aset apa pun
> sudah tersedia; §11 mendaftar aset yang harus dibuat, dibeli, atau
> dilisensi. Target performa adalah target awal wajib profiling, bukan
> hasil pengukuran.

## 1. Arah visual keseluruhan

TROLL WARS memakai **stylized 3D low-poly/cartoon**: bentuk sederhana,
warna cerah, ekspresi berlebihan, siluet terbaca dari jauh di layar
smartphone portrait 1080x1920. Dunia terlihat seperti panggung permainan
televisi kartun yang kacau tetapi ramah: arena terang, avatar imut,
efek prank besar dan jelas, tidak ada realisme, tidak ada horor, tidak
ada kekerasan grafis.

Kata kunci gaya: **konyol, cerah, terbaca, berlebihan, ramah**.

Yang dihindari:

- Realisme/fotorealistik (mahal, lambat, humor prank terasa kejam).
- Gelap/suram/cyberpunk yang membuat avatar dan label sulit dibaca.
- Detail kecil yang hilang di layar smartphone.
- Humor visual yang menghina identitas; kekonyolan menempel pada avatar
  dan situasi, sesuai batas humor `01` §1.2.

## 2. Siluet dan keterbacaan

- Setiap avatar terbaca sebagai satu siluet utuh pada ukuran arena penuh
  24 pemain. Kepala relatif besar (**Asumsi** proporsi §4) agar ekspresi
  dan prank kepala/wajah terlihat.
- Penanda tim RED/BLUE terlihat dari siluet: syal/topi/lencana berwarna
  tim + posisi sisi arena + label teks. Warna bukan satu-satunya pembeda.
- Efek prank mengubah siluet secara nyata (kepala raksasa, tubuh mungil,
  kostum badut, jaring, busa) agar penonton tanpa suara pun paham.
- Label username berada di lapisan yang tidak ikut skala/putaran prank,
  dengan outline kontras (lihat `05`).

## 3. Arena

- Panggung arena dua sisi: RED di kiri, BLUE di kanan, garis tengah
  jelas, lantai yang dapat berubah (licin, busa, tomat) tanpa kehilangan
  keterbacaan posisi pemain.
- Latar sederhana berlapis: penonton kartun/ lampu panggung sebagai
  dekorasi statis atau animasi sangat ringan. Latar tidak bersaing dengan
  avatar.
- Properti arena pendukung prank: meriam busa, awan hujan tomat, kipas
  angin, lampu sorot tari. Properti muncul saat prank terkait, bukan
  memenuhi layar terus-menerus.
- Arena mendukung keadaan: normal, chaos global, RESULT podium, IDLE
  pemanggil. Perubahan keadaan memakai pencahayaan/properti, bukan
  mengganti seluruh level tiap fase.
- Batas performa: geometri low-poly, tekstur kecil, jumlah lampu dinamis
  dibatasi; renderer Compatibility Godot 4.4.

## 4. Character design dan proporsi

- Satu rig avatar dasar dengan varian kosmetik: warna kulit/bentuk wajah
  beragam secara netral, rambut, aksesori, dan aksen tim. Varian tidak
  boleh menjadi karikatur identitas/atribut sensitif.
- Proporsi **Asumsi desain**: kepala besar (chibi ringan), tubuh pendek,
  tangan/kaki sederhana. Proporsi ini membuat `GIANT_HEAD`, `TINY_BODY`,
  `FUNNY_FACE`, dan kostum badut terbaca.
- Ekspresi dasar: netral ceria, terkejut, tertawa, pusing, bertekad
  (revenge), menang, kalah konyol. Ekspresi berlebihan dan berganti cepat.
- Avatar ditetapkan per pemain saat join dan konsisten selama sesi agar
  pemain mengenali dirinya (lihat `02` §2.7). Foto profil penonton tidak
  diasumsikan tersedia; ketersediaannya
  `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Maksimum 24 avatar aktif; varian dibangkitkan dari kombinasi kosmetik,
  bukan 24 model unik terpisah.

## 5. Animation states

State animasi avatar minimum:

| Kelompok | State |
|---|---|
| Dasar | `idle`, `join_enter`, `wave`, `cheer`, `sad_funny`, `win`, `lose_funny` |
| Serang/balas | `troll_cast`, `counter_success`, `revenge_cast` |
| Kena prank | `giant_head`, `tiny_walk`, `clown_idle`, `slip_loop`, `tomato_duck`, `foam_surprise`, `struggle_loop`, `wind_resist`, `float_gravity`, `funny_face_cycle`, `silly_dance`, `walk_reversed` |
| Sistem | `waiting_rival`, `left_fade`, `paused` |

Aturan animasi:

- Animasi prank mengikuti katalog `02` §5, termasuk konflik kelompok
  `SCALE`/`MOVEMENT`/`PHYSICS`: satu animasi gerak pemenang pada satu waktu.
- Transisi antar-state cepat dan jelas; tidak ada avatar membeku tanpa
  alasan state.
- Animasi terpandu (keyframe/tween) lebih diutamakan daripada physics
  ragdoll agar hasil deterministik, ringan, dan mudah diakhiri tepat waktu.
- Setiap animasi prank punya jalan keluar ke `idle` pada expiration.

## 6. Lighting dan camera

### 6.1 Lighting

- Pencahayaan panggung cerah dan rata; wajah avatar selalu terbaca.
- Warna cahaya aksen RED/BLUE pada sisi arena secukupnya, tidak mewarnai
  seluruh avatar sampai label/ekspresi hilang.
- Lampu sorot khusus momen (revenge, tier 4, pemenang) dibatasi jumlah
  dan durasi demi performa dan keterbacaan.
- FINAL_CHAOS boleh lebih dramatis, tetapi tidak gelap dan tidak strobo.

### 6.2 Camera

- Kamera utama tetap portrait membingkai seluruh arena 24 pemain dan UI
  aman. Penonton tidak kehilangan pemain karena kamera bergerak.
- Gerakan kamera hanya aksen kecil: dorong halus saat pengumuman besar,
  goyangan sangat ringan saat chaos global. Tidak ada putaran/zoom yang
  membuat label tidak terbaca atau memicu mual.
- RESULT dapat membingkai podium lebih dekat selama leaderboard tetap
  terbaca.
- Kamera tidak mengikuti satu pemain dengan mengorbankan konteks tim/rival.

## 7. Particles dan VFX hierarchy

Hierarki VFX, dari paling penting:

1. **VFX aturan:** penanda target, counter window, hak revenge — selalu
   terlihat, tidak boleh tertutup VFX kosmetik.
2. **VFX prank utama:** transformasi, hujan tomat, busa, jaring, angin,
   gravitasi — besar, jelas, terbatas durasi.
3. **VFX pengakuan:** gift tier, Community Chaos, kemenangan — meriah
   sesaat.
4. **VFX suasana:** konfeti ringan, kilau meter, debu panggung — pertama
   dikurangi saat performa turun.

Aturan partikel:

- Maksimum 12 efek aktif bersamaan (target kanonis); anggaran partikel
  per efek ditetapkan config dan diprofiling pada PC target.
- Partikel tidak menutupi label username dan prompt perintah.
- Efek global memakai intensitas yang tetap membiarkan avatar dikenali.
- Kualitas partikel dapat diturunkan bertahap (config host) sebelum
  mengorbankan frame rate siaran.

## 8. UI animation

Mengikuti `05` §6: banner fase singkat, notifikasi meluncur, meter
bergerak halus, leaderboard bergeser, RESULT masuk berurutan. Gaya gerak
UI kartun elastis secukupnya (overshoot kecil), cepat, dan tidak
menghalangi pembacaan timer/prompt. Animasi UI tidak menentukan aturan;
`MatchClock` tunggal yang menentukan fase.

## 9. Audio direction

### 9.1 Kategori audio

| Kategori | Contoh | Peran |
|---|---|---|
| Music | Tema arena ceria, varian FINAL_CHAOS, jingle RESULT | Suasana dan penanda fase |
| Prank SFX | Pop kepala, selip, splat tomat, busa, jaring elastis, angin, tari konyol | Akibat prank terbaca tanpa melihat |
| Notification | Join, gift tier 1–4, revenge ready, chaos | Pengakuan dan panggilan perhatian |
| UI | Prompt counter, hitung mundur akhir fase, klik host | Panduan waktu |
| Crowd | Sorakan, tawa, "oooh" saat counter/revenge | Reaksi sosial |
| Voice/host | Suara host dari mikrofon siaran | Komentator utama; game tidak menenggelamkannya |

### 9.2 Prioritas dan mixing

Prioritas tertinggi ke terendah saat bunyi bersamaan:

1. Prompt counter/revenge dan pengumuman fase penting.
2. Notifikasi gift tier tinggi dan Community Chaos.
3. Prank SFX utama yang sedang mengenai target.
4. Crowd reaction.
5. Music latar.

Aturan mixing (**Asumsi/Tuning** nilai persisnya diuji di siaran):

- Satu bunyi utama dominan pada satu momen; bunyi lain meredup (ducking).
- Music selalu di bawah SFX penting dan suara host.
- Bunyi prank berulang divariasikan pitch/versi agar tidak melelahkan.
- Tidak ada bunyi yang sangat keras/mengejutkan sebagai hukuman.
- Batas jumlah suara bersamaan ditetapkan config; kelebihan bunyi
  kosmetik dibuang, bunyi aturan tidak dibuang.

### 9.3 Music, notification, prank, result

- Music: loop ceria ringan selama MATCH; tegang-konyol di REVENGE;
  cepat di FINAL_CHAOS; jingle kemenangan singkat di RESULT; tenang di
  IDLE/CHALLENGE. Perpindahan musik mengikuti state machine, bukan timer
  musik sendiri.
- Notification: bunyi join ramah; gift makin meriah menurut tier 1–4;
  revenge ready memakai motif khas yang mudah dikenali; unknown/unmapped
  gift tetap bunyi terima kasih umum.
- Prank: tiap prank katalog punya SFX khas yang cocok visualnya (§5 `02`).
- Result: jingle pemenang, sorakan, lalu musik turun untuk prompt ronde
  berikut. Seri/batal memakai bunyi netral, bukan jingle kemenangan palsu.

Lisensi musik/SFX wajib jelas (§11); tidak memakai musik berhak cipta
tanpa lisensi siaran.

### 9.4 Implementasi audio 26 Des 2026 (diegetic vs non-diegetic)

Sean bilang "next" sesudah tema Avengers: audio yang dulu ditunda kini
dikerjakan. **Semua orisinal sintesis prosedural** — WebAudio di prototype,
`.wav` hasil `tools/generate-audio.py` di `game/assets/audio/` untuk Godot.
Tidak ada musik/SFX berhak cipta dari internet. Pemetaan kanonis di
`bridge/src/audio.js` (diuji `tests/config-challenge-audio.test.js`).

| Kategori | Isi | Contoh cue |
|---|---|---|
| **Diegetic** (suara di dalam dunia arena) | SFX tiap 12 prank, sorak/`oooh` penonton arena, bunyi gift masuk, chaos, sting counter/revenge, pop join/vote/challenge-correct | `sfx_prank_tomato_rain` (splat), `sfx_prank_slippery_floor` (tergelincir), `sfx_prank_foam_explosion` (meriam busa), `sfx_prank_sticky_net` (jaring lengket), `sfx_prank_wind_blast` (angin), `sfx_prank_giant_head` (boing), `sfx_prank_clown_transform` (klakson badut), `sfx_prank_gravity_flip` (whoosh), `sfx_prank_silly_dance` (dansa konyol), `sfx_crowd_cheer`, `sfx_gift_in`, `sfx_chaos`, `sfx_counter_sting`, `sfx_revenge_sting` |
| **Non-diegetic** (hanya penonton siaran yang dengar) | Musik latar loop party-game orisinal (+ varian FINAL_CHAOS lebih cepat), announcer Bahasa Indonesia santai, beep countdown 3-2-1, sting fase, jingle pemenang | `music_party_loop`, `music_chaos_loop`, `jingle_winner`, `sfx_countdown_beep`, `sfx_phase_sting`, announcer TTS |

Announcer menyebut nama pemain, mengumumkan fase/countdown/pemenang, dan
mengejek **avatar/situasi** korban troll — bukan identitas pribadi.
Prototype: `speechSynthesis` suara `id-ID` bila tersedia, fallback diam +
banner. Godot: `DisplayServer` TTS bahasa `id` bila tersedia, fallback
banner (headless/smoke selalu banner, tidak crash). Mixing sesuai §9.2:
satu suara utama per momen, musik di-duck saat announcer/SFX besar,
announcer rate-limit (ejekan paling mudah di-drop), cooldown SFX sejenis
0,35 dtk, tombol mute di prototype + Godot (tombol 🔊/🔇 dan key `M`).

## 10. Standar aset

### 10.1 Format dan resolusi (**Asumsi standar awal**, diuji import Godot)

| Jenis aset | Format usulan | Catatan |
|---|---|---|
| Model 3D | glTF binary `.glb` | Low-poly, satu rig avatar dasar |
| Tekstur | PNG | Ukuran kecil secukupnya, atlas kosmetik bila perlu |
| Animasi | Di dalam `.glb` / AnimationPlayer Godot | Nama state §5 |
| UI | PNG/SVG yang dirender sesuai kebutuhan Godot | Ikon prank/tim/meter |
| Audio | OGG Vorbis untuk musik, WAV/OGG untuk SFX | Loop musik mulus |
| Font | TTF/OTF berlisensi | Mendukung Bahasa Indonesia + username umum |

Resolusi tekstur dan jumlah poligon ditetapkan sesudah profiling 24
avatar + 12 efek + OBS pada PC Sean. Dokumen ini tidak mengklaim angka
poligon/tekstur teruji.

### 10.2 Naming

Identifier Inggris, huruf kecil, pemisah `_`:

```text
avatar_base.glb
avatar_costume_clown.glb
arena_stage.glb
prop_foam_cannon.glb
vfx_tomato_rain.png
sfx_prank_giant_head.ogg
music_match_loop.ogg
ui_icon_counter.png
```

Nama prank pada aset memakai ID kanonis versi kecil:
`giant_head`, `tiny_body`, `clown_transform`, `slippery_floor`,
`tomato_rain`, `foam_explosion`, `sticky_net`, `wind_blast`,
`gravity_flip`, `funny_face`, `silly_dance`, `reverse_control`.

### 10.3 Folder

Mengikuti struktur repositori awal (`00` §2); rincian folder final di
dokumen struktur proyek. Usulan pengelompokan di bawah `assets/`:

```text
assets/
├── characters/   # avatar dasar, kostum, ekspresi
├── arena/        # panggung, properti
├── vfx/          # tekstur/partikel
├── ui/           # ikon, panel, font
├── audio/
│   ├── music/
│   ├── sfx/
│   └── crowd/
└── licenses/     # bukti lisensi tiap aset pihak ketiga
```

### 10.4 Import Godot

- Import settings konsisten per jenis aset dan dicatat di proyek Godot,
  bukan diubah per file tanpa alasan.
- Skala model konsisten terhadap arena; pivot avatar di kaki; label
  username bukan bagian mesh.
- Material memakai renderer Compatibility; hindari shader berat tanpa
  kebutuhan dan profiling.
- Aset besar tidak dimuat di tengah ronde; preload saat BOOT/IDLE.

## 11. Daftar aset yang harus dibuat/dibeli/dilisensi

Tidak ada aset di daftar ini yang diasumsikan sudah tersedia. Status
semua: **belum tersedia sampai dibuktikan ada di repositori beserta
lisensinya**.

| # | Aset | Buat / beli / lisensi | Prioritas |
|---:|---|---|---|
| 1 | Rig avatar dasar stylized low-poly + varian kosmetik netral | Buat/beli, lisensi siaran komersial | Wajib |
| 2 | Ekspresi wajah (dasar, terkejut, tertawa, pusing, bertekad, menang, kalah, funny face) | Buat pada rig | Wajib |
| 3 | Kostum badut `CLOWN_TRANSFORM` | Buat/beli | Wajib |
| 4 | Arena panggung RED vs BLUE + podium RESULT | Buat/beli | Wajib |
| 5 | Properti: meriam busa, awan tomat, kipas angin, lampu sorot | Buat/beli | Tinggi |
| 6 | Mesh/tekstur jaring lengket, busa, tomat, lantai licin | Buat | Wajib |
| 7 | Animasi dasar + 12 animasi prank + counter/revenge/win/lose | Buat/beli, retarget rig | Wajib |
| 8 | Ikon UI 12 prank, tim RED/BLUE, counter, revenge, gift tier, meter | Buat/beli | Wajib |
| 9 | Panel/banner UI portrait dan latar IDLE/CHALLENGE/RESULT | Buat | Wajib |
| 10 | Font tebal terbaca + lisensi | Lisensi | Wajib |
| 11 | Musik loop IDLE/MATCH/REVENGE/FINAL_CHAOS + jingle RESULT | Buat/beli/lisensi siaran | Wajib |
| 12 | SFX 12 prank + join/gift tier/revenge/chaos/counter/UI | Buat/beli/lisensi | Wajib |
| 13 | Crowd reaction (sorak, tawa, oooh) | Rekam/beli/lisensi | Tinggi |
| 14 | Partikel tekstur: konfeti, kilau, garis angin, gelembung busa | Buat | Tinggi |
| 15 | Logo/identitas TROLL WARS untuk IDLE/RESULT | Buat | Tinggi |

Setiap aset pihak ketiga wajib menyimpan bukti lisensi di
`assets/licenses/` dan dicatat sumbernya. Aset tanpa lisensi jelas tidak
dipakai di siaran publik.

## 12. Sistem: inputs, outputs, state, validation, failure

- **Purpose:** membuat permainan terbaca, lucu, dan ringan di siaran portrait.
- **Responsibilities:** gaya visual, arena, karakter, animasi, lighting,
  camera, VFX, UI animation, audio, standar aset.
- **Inputs:** state/fase, event prank/gift/counter/revenge/chaos, pemain/
  tim, config kualitas.
- **Outputs:** tampilan dan bunyi siaran; tidak ada keputusan aturan.
- **Internal state:** animasi/VFX/audio aktif (maks 12 efek), kualitas
  partikel, musik fase saat ini.
- **Validation:** siluet terbaca, label tidak tertutup, lisensi aset,
  batas efek, tidak ada strobo, audio tidak menenggelamkan host.
- **Failure cases:** aset hilang → placeholder jelas untuk host dan error
  tercatat, bukan crash di tengah LIVE; audio gagal → game visual tetap
  berjalan; performa turun → kurangi VFX suasana/partikel lebih dulu.
- **Edge cases:** 24 avatar + chaos global + gift tier 4 bersamaan;
  username panjang; penonton tanpa suara tetap paham dari visual/teks.
- **Acceptance criteria:** §13.

## 13. Acceptance criteria

- [ ] Gaya stylized 3D low-poly/cartoon, ekspresi berlebihan, siluet
      terbaca pada 24 avatar portrait.
- [ ] Arena, proporsi karakter, animation states, lighting, camera,
      particles, UI animation, dan VFX hierarchy dispesifikasikan.
- [x] Audio categories, priority, mixing, music, notification, prank,
      dan result dispesifikasikan; host tidak tenggelam. Terimplementasi
      26 Des 2026 prosedural orisinal (§9.4); verdict dengar Sean di
      perangkat/siaran nyata masih menunggu.
- [ ] Standar format/resolusi/naming/folder/import Godot tertulis sebagai
      asumsi awal yang wajib diuji, bukan klaim teruji.
- [ ] Daftar aset §11 lengkap dan tidak mengasumsikan aset tersedia.
- [ ] Target 60 FPS / 12 efek aktif diperlakukan sebagai target profiling.
