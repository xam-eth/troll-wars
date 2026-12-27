# Sumber aset rig Doctor Strange

- Gambar utuh pose samping: digenerate 27 Des 2026 dari foto referensi
  `prototype/assets/ref/strange.png` + sprite chibi lama
  `game/assets/chars-avengers/blue3.png` (pose/gaya mengikuti sumber rig
  Iron Man), disimpan di `game/assets/rig/strange-src/`. Bukan foto
  Marvel yang dipasang langsung.
- 11 potongan tubuh dipotong dari gambar itu oleh
  `tools/cut-rig-blue.py` (mask poligon + overlap sendi); cape merah +
  kerah tinggi masuk potongan torso.
- `weapon_magic.png` lingkaran sihir oranye digambar prosedural oleh
  script yang sama. Mode senjata di battle: `weapon_magic`, glow,
  widen 1.25.
- Risiko hak cipta Marvel tetap berlaku seperti dicatat di ROADMAP;
  set karakter orisinal di `game/assets/chars/` adalah fallback dan rig
  yang sama bisa memakai set itu.
