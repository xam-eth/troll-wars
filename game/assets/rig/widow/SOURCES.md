# Sumber aset rig Black Widow

- Gambar utuh pose samping: digenerate 27 Des 2026 dari foto referensi
  `prototype/assets/ref/widow.png` (suit) + sprite chibi lama
  `game/assets/chars-avengers/red4.png` (rambut merah), disimpan di
  `game/assets/rig/widow-src/`. Bukan foto Marvel yang dipasang langsung.
- 11 potongan tubuh + baton dipotong dari gambar itu oleh
  `tools/cut-rig-red.py` (mask poligon + overlap sendi). Lengan depan
  pemegang baton = `arm_near_*` (lengan senjata), lengan besar kiri =
  `arm_far_*`. Senjata `weapon_baton`, mode usulan "shield" (selalu di
  tangan, pivot_rig = titik genggam; aset juga jalan sebagai "glow"),
  widen usulan 1.2.
- Risiko hak cipta Marvel tetap berlaku seperti dicatat di ROADMAP;
  set karakter orisinal di `game/assets/chars/` adalah fallback dan rig
  yang sama bisa memakai set itu.
