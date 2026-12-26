#!/bin/sh
# Decode file biner (38 gambar + 26 audio .wav) dari assets-b64/*.b64 ke path aslinya. Jalankan dari root repo.
set -e
find assets-b64 -name '*.b64' | while read f; do
  target="${f#assets-b64/}"; target="${target%.b64}"
  mkdir -p "$(dirname "$target")"
  base64 -d "$f" > "$target"
  echo "OK $target"
done
echo "Selesai. Folder assets-b64 boleh dihapus."
