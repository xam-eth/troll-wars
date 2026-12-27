# Sumber aset rig Black Panther

- Gambar utuh pose samping: digenerate 27 Des 2026 dari foto referensi
  `prototype/assets/ref/panther.png` + sprite chibi lama
  `game/assets/chars-avengers/blue4.png` (pose/gaya mengikuti sumber rig
  Iron Man), disimpan di `game/assets/rig/panther-src/`. Bukan foto
  Marvel yang dipasang langsung.
- 11 potongan tubuh dipotong dari gambar itu oleh
  `tools/cut-rig-blue.py` (mask poligon + overlap sendi).
- `weapon_claw.png` cakar perak digambar prosedural oleh script yang
  sama. Mode senjata di battle: `weapon_claw`, shield (selalu menempel
  tangan dekat, pivot di buku jari), widen 1.2.
- Risiko hak cipta Marvel tetap berlaku seperti dicatat di ROADMAP;
  set karakter orisinal di `game/assets/chars/` adalah fallback dan rig
  yang sama bisa memakai set itu.
