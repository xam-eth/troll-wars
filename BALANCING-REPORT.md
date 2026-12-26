# BALANCING REPORT — TROLL WARS (26 Desember 2026)

Balancing berbasis simulasi, bukan tebakan. Harness `tools/balance-sim.js`
menjalankan **MatchEngine bridge nyata** (`bridge/src/match.js`) dengan jam
virtual dan agen berprofil bervariasi: skill TEBAK KATA KILAT, kecepatan
counter, aktivitas, popularitas voting, gifter tier 1/2/4 (termasuk whale
spam), pasif, spam komen, join telat, plus penonton pemilih/gifter/like.
Skor tidak dihitung ulang di harness — semua angka keluar dari leaderboard
engine, jadi tuning `config/*.json` terukur apa adanya.

Reproduksi:

```bash
node tools/balance-sim.js --matches 2000 --seed 42 --json hasil.json
```

Tiga tahap diukur dengan seed sama (42), 2000 match × 8 skenario:

1. **Baseline** — engine sebelum anti-abuse (commit `125ec62`, worktree).
2. **Anti-abuse** — guard `bridge/src/antiabuse.js` + `config/anti_abuse.json`.
3. **Final** — anti-abuse + tuning config (keputusan TW-DEC-013/014).

Data mentah: `tools/balance-results/{baseline,antiabuse,final}-2000-seed42.json`.
Regresi prinsip dikunci di `tests/balance-sim.test.js` (seeded, 200 match).

Prinsip terkunci Sean yang diuji: personal rivalry utama, team pendukung,
semua bisa join gratis, **gift = intervensi komedi BUKAN kemenangan**,
non-gifter bisa menang, humor target avatar/situasi.

## Hasil utama (baseline → anti-abuse → final)

| Ukuran | Baseline | Anti-abuse | Final | Target |
|---|---|---|---|---|
| Gifter tier2 setara-skill vs kembaran non-gifter (H2H) | 46,0% (−1,75) | 41,8% (−3,12) | **51,4% (+0,64)** | ≈50%, tidak material |
| Whale tier4 setara-skill vs kembaran (H2H) | 50,2% (+0,41) | 50,1% | **50,1% (+0,36)** | ≈50% |
| Whale tier1 spam (17 gift/match) vs kembaran (H2H) | 47,1% (−1,24) | 42,6% (−3,77) | **49,7% (+0,11)** | ≈50% |
| Whale malas (19 gift, aktivitas rendah) vs aktif gratis (H2H) | 12,7% | 10,0% | **13,3%** (win 1,7% vs 27,8%) | aktivitas+skill ≫ uang |
| Korelasi gift↔menang (mixed) | 0,01 | 0,01 | **0,00** | ≈0 |
| Farmer 20 akun alt vs surge legit 20 fans (win / H2H) | 20,0% / 26,2% | 7,3% / 11,6% | **7,3% / 11,6%** | farming tidak worth it |
| Join telat vs kembaran tepat waktu (H2H) | 20,5% (−12,81, win 0,0%) | 20,1% | **41,5% (−3,77)** | dirugikan tapi hidup |
| Bias tim RED menang (8 skenario) | 48,7–51,4% | — | **48,8–50,4%** | ≈50% |
| Pemimpin sesudah MATCH tetap menang | 51,7–68,6% | 54,4–69,2% | **53,4–69,7%** | pemimpin diuntungkan, tidak terkunci |
| Comeback dari separuh bawah | 0,6–9,3% | 0,5–8,5% | **0,5–8,8%** | nyata tapi jarang |

## Temuan baseline

1. **Gift tidak membeli kemenangan — bahkan sedikit merugikan pengirim.**
   Gift tier 1/2 memberi korban kesempatan counter + hak revenge, jadi
   gifter setara-skill kalah H2H 46–47%. Sesudah guard anti-abuse
   (cap kesempatan counter + shield) kerugian malah membesar (41,8%),
   karena rasio counter korban naik saat penyebutnya menyusut.
   Perbaikan terukur: gift tier 1/2 tidak membuka counter window
   (`counterable_tier_1_2=false`, korban tetap dapat revenge) →
   H2H 49,7–51,4%, selisih total ≈0. Gift kini netral dua arah.
2. **Uang kalah telak dari aktivitas+skill.** Whale malas win 1,7–2,3%
   vs aktif gratis 26,7–31,6% di lobby yang sama.
3. **Join telat = mati.** Challenge 0 (A-15.2) membuat late joiner
   win 0,0% dan −12,8 poin dari kembarannya — hampir seluruhnya dari
   komponen challenge. Penonton baru yang masuk di tengah ronde adalah
   corong LIVE, jadi knob config `late_join_challenge_points=30` memberi
   komponen netral hanya untuk yang join sesudah fase CHALLENGE (yang
   hadir dan skor 0 tetap 0). Hasil: H2H 41,5%, masih dirugikan
   (join awal tetap dihargai) tapi bisa menang, terutama lobby kecil
   (win late 2,3% → 13,2%).
4. **Challenge komponen paling menentukan** (korelasi↔menang 0,42–0,49;
   pemenang adalah top challenge di 59–68% match), disusul voting
   (0,18–0,25), counter (0,13–0,27), activity (0,05–0,19). Ini dominasi
   skill gratis, bukan uang/popularitas, jadi bobot kanonis 30/30/25/15
   **tidak diubah** — tidak ada bukti kuat untuk mengubahnya, dan tidak
   ada komponen penentu tunggal yang selalu menang (top voting hanya
   menang 26–32% match di lobby 12; top activity 30–50%).
5. **Popularitas kuat tapi tidak mutlak:** profil popular (bobot vote
   4×) win 24,4% di mixed baseline, turun ke 20,3% final (decay burst
   vote menekan surge), di bawah skilled 20,0% yang setara. Pasif win
   0,0% — harus main untuk menang, sesuai desain.
6. **Comeback:** pemimpin sesudah MATCH berubah di 30–47% match
   (REVENGE/FINAL_CHAOS + revote), tetapi pemenang dari separuh bawah
   hanya 0,5–2,6% di lobby 12 (8,8% lobby kecil). Pemimpin diuntungkan
   nyata; comeback papan tengah hidup, comeback juru kunci langka.
   Dicatat sebagai karakter game saat ini, bukan cacat: challenge 30%
   membeku di awal ronde.
7. **Lobby kecil (2v2) varians tinggi:** margin menang rata-rata 13,3
   poin, pemimpin bertahan 69,7%. Penyebut vote minimum 3 (A-15.3)
   sudah menahan ledakan 1 vote = 100; menaikkannya tidak diuji sebagai
   kebutuhan karena voting lobby kecil tetap di bawah challenge.

## Anti-abuse terimplementasi (semua ambang di `config/anti_abuse.json`)

- **Multi-akun/vote farming:** bobot vote menurun untuk burst
  (5 vote bebas/5 dtk, lalu `1/(1+0,45×kelebihan)`, lantai 0,15) dan
  cluster nama-mirip (base nama sama ≥3 dalam 30 dtk → bobot ×0,5);
  cap vote efektif 12 per target per jendela 10 dtk. Vote legit terpacu
  (20 fans/60 dtk) tetap efektif 20,0; 20 akun alt burst efektif ±6,2.
- **Join farming:** burst join di atas kapasitas arena antre ronde
  berikut; base nama sama maks 12 aktif, sisanya antre. Tidak ada yang
  ditolak permanen — join tetap gratis.
- **Spam/flood:** rate-limit chat per pemain (6, isi 1/dtk) + global
  (120, isi 40/dtk), coalescing perintah identik 1 dtk. Teruji:
  100 gift bersamaan (skor tidak bergerak, shield mengikat >50%),
  50 JOIN burst (24 aktif, 26 antre), spam TROLL 100× (≤2 lolos),
  prank menumpuk satu target (≥5/10 diminished), fase berganti saat
  gift antre (MATCH_STATE melompati antrean gift, TTL membuang basi).
- **Targeting:** shield korban beruntun (3 hit/10 dtk → shield 8 dtk:
  efek visual diminished 0,4×, tanpa kesempatan counter baru, tanpa
  refresh revenge). **Revenge menembus shield** dan hak revenge korban
  tidak pernah dicabut. Announcer tidak mengejek nama yang sama dalam
  25 dtk (prototype + Godot); notice berulang ke orang sama
  di-throttle 10 dtk di bridge.
- **Username:** kata toxic pada daftar config disensor di nama tampil
  (pemain tetap main; `VOTE <nama asli>` tetap cocok), nama mirip host
  ditandai akhiran "(fans)" + `name_flag` di payload, karakter
  kontrol/bidi dibuang, panjang tampil maks 24.
- **Gift abuse:** dedup `event_id` (replay diabaikan), cooldown tier
  per pengirim kanonis 5/10/20/45, cooldown arena-wide tier 3 (8 dtk)
  dan tier 4 (20 dtk) anti chain-ultimate, cap kesempatan counter
  4 per pengirim→target per match.

## Batas jujur

- **Multi-akun tidak bisa dicegah sempurna.** Farmer sabar dengan nama
  berbeda yang vote pelan tidak bisa dibedakan dari fans asli hanya
  dari event chat. Guard membuat farming burst/spam tidak worth it;
  identitas pengirim TikFinity masih UNVERIFIED sampai fixture Phase 0.
- **Profil agen adalah model, bukan data LIVE.** Angka absolut (win-rate
  per profil) bergantung asumsi knowProb/popularitas/kecepatan counter;
  yang kokoh adalah perbandingan berpasangan setara-skill dan arah
  perubahan antar-tahap dengan seed sama. Balancing wajib diuji ulang
  dari data LIVE nyata (Phase 6/7 roadmap).
- **Surge legit yang sangat burst ikut tertekan** (20 fans nama beda
  dalam 2 dtk efektif ±9,2). Trade-off diterima: semua target kena
  aturan sama, surge tetap jadi lonjakan terbesar di match, dan vote
  terpacu tidak dihukum sama sekali.
- Block list manual host dan stop manual host (docs/22 §9.5/§9.7)
  belum terimplementasi.
