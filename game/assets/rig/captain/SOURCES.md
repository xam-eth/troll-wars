# Sumber aset rig Captain America

- Gambar utuh pose samping: digenerate 27 Des 2026 dari foto referensi
  `prototype/assets/ref/captain.png` + sprite chibi lama
  `game/assets/chars-avengers/blue1.png`, disimpan di
  `game/assets/rig/captain-src/`. Bukan foto Marvel yang dipasang langsung.
- 11 potongan tubuh + perisai (`weapon_shield.png`, senjata di lengan dekat)
  dipotong dari gambar itu oleh `tools/cut-rig-captain.py`
  (mask poligon + overlap sendi; area di belakang perisai diisi warna kostum).
- Rig dan 9 animasi bersama dengan Iron Man: `game/scripts/fighter_rig.gd`.
- Risiko hak cipta Marvel tetap berlaku seperti dicatat di ROADMAP;
  set karakter orisinal di `game/assets/chars/` adalah fallback dan rig
  yang sama bisa memakai set itu.
