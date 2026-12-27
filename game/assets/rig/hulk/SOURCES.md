# Sumber aset rig Hulk

- Gambar utuh pose samping: digenerate 27 Des 2026 dari foto referensi
  `prototype/assets/ref/hulk.jpg` + sprite chibi lama
  `game/assets/chars-avengers/red3.png`, disimpan di
  `game/assets/rig/hulk-src/`. Bukan foto Marvel yang dipasang langsung.
- 11 potongan tubuh + tinju dipotong dari gambar itu oleh
  `tools/cut-rig-red.py` (mask poligon + overlap sendi). Lengan besar
  kiri = `arm_near_*` (lengan senjata, tinju asli tetap di
  `arm_near_fore`), tinju depan = `arm_far_*`. Senjata `weapon_fist`
  (potongan tinju besar yang sama), mode usulan "glow" (muncul saat
  ranged/win sebagai pukulan besar, tanpa tinju dobel saat idle),
  widen usulan 1.4.
- Risiko hak cipta Marvel tetap berlaku seperti dicatat di ROADMAP;
  set karakter orisinal di `game/assets/chars/` adalah fallback dan rig
  yang sama bisa memakai set itu.
