# Sumber aset rig Iron Man

- Gambar utuh pose samping: digenerate 27 Des 2026 dari foto referensi
  `prototype/assets/ref/ironman.jpg` + sprite chibi lama
  `game/assets/chars-avengers/red1.png`, disimpan di
  `game/assets/rig/ironman-src/`. Bukan foto Marvel yang dipasang langsung.
- 11 potongan tubuh dipotong dari gambar itu oleh
  `tools/cut-rig-ironman.py` (mask poligon + overlap sendi).
- `weapon_repulsor.png` glow digambar prosedural oleh script yang sama.
- Risiko hak cipta Marvel tetap berlaku seperti dicatat di ROADMAP;
  set karakter orisinal di `game/assets/chars/` adalah fallback dan rig
  yang sama bisa memakai set itu.
