# Decode file biner (38 gambar + 26 audio .wav) dari assets-b64/*.b64 ke path aslinya.
# Jalankan dari root repo:  powershell -ExecutionPolicy Bypass -File tools\decode-assets.ps1
$ErrorActionPreference = "Stop"
Get-ChildItem -Recurse assets-b64 -Filter *.b64 | ForEach-Object {
  $rel = $_.FullName.Substring((Resolve-Path assets-b64).Path.Length + 1) -replace '\.b64$',''
  $target = Join-Path (Get-Location) $rel
  New-Item -ItemType Directory -Force (Split-Path $target) | Out-Null
  [IO.File]::WriteAllBytes($target, [Convert]::FromBase64String((Get-Content $_.FullName -Raw)))
  Write-Host "OK $rel"
}
Write-Host "Selesai. Folder assets-b64 boleh dihapus."
