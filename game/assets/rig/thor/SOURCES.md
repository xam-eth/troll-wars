# Sumber aset rig Thor

- Gambar utuh pose samping: digenerate 27 Des 2026 dari foto referensi
  `prototype/assets/ref/thor.png` + sprite chibi lama
  `game/assets/chars-avengers/red2.png`, disimpan di
  `game/assets/rig/thor-src/`. Bukan foto Marvel yang dipasang langsung.
- 11 potongan tubuh + palu dipotong dari gambar itu oleh
  `tools/cut-rig-red.py` (mask poligon + overlap sendi). Lengan depan
  pemegang palu = `arm_near_*` (lengan senjata), lengan besar kiri =
  `arm_far_*`. Senjata `weapon_hammer`, mode usulan "shield" (selalu di
  tangan, pivot_rig = titik genggam), widen usulan 1.15 (cape+palu sudah lebar).
- Risiko hak cipta Marvel tetap berlaku seperti dicatat di ROADMAP;
  set karakter orisinal di `game/assets/chars/` adalah fallback dan rig
  yang sama bisa memakai set itu.
