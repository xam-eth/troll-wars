# Sumber aset rig Spider-Man

- Gambar utuh pose samping: digenerate 27 Des 2026 dari foto referensi
  `prototype/assets/ref/spidey.jpg` + sprite chibi lama
  `game/assets/chars-avengers/blue2.png` (pose/gaya mengikuti sumber rig
  Iron Man), disimpan di `game/assets/rig/spiderman-src/`. Bukan foto
  Marvel yang dipasang langsung.
- 11 potongan tubuh dipotong dari gambar itu oleh
  `tools/cut-rig-blue.py` (mask poligon + overlap sendi).
- `weapon_web.png` bola jaring digambar prosedural oleh script yang sama.
  Mode senjata di battle: `weapon_web`, glow, widen 1.2.
- Risiko hak cipta Marvel tetap berlaku seperti dicatat di ROADMAP;
  set karakter orisinal di `game/assets/chars/` adalah fallback dan rig
  yang sama bisa memakai set itu.
