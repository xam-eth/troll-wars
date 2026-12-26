# 12 — Event Normalization — TROLL WARS

> Format event internal Bridge dan pemetaannya dari payload TikFinity yang teramati.
> Payload teramati komunitas: JSON `{event: string, data: object}`; contoh event `chat`, `gift`, `subscribe`.
> **Nama field di dalam `data` adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai fixture aktual direkam** (dokumen 10).
> Dokumen ini tidak mengarang field sumber. Ia menetapkan bentuk tujuan dan aturan pemetaan yang diisi dari bukti.

---

## 1. Purpose

Normalisasi memisahkan kekacauan platform dari logika game:

- TikFinity boleh berubah bentuk; hanya Validator + Normalizer yang perlu berubah.
- CommandParser, GiftProcessor, UserRegistry, queue, dan protokol Godot bekerja di atas satu format internal yang stabil.
- Identitas user, timestamp, dan isi event memiliki arti yang sama untuk semua tipe event.

Prinsip:

1. **Bentuk tujuan milik kita, bentuk sumber milik bukti.** Schema internal di bawah adalah keputusan proyek. Field sumber yang mengisinya hanya boleh berasal dari fixture aktual.
2. **Tidak menebak identitas.** Bila identitas user tidak dapat ditentukan dari field terbukti, event yang membutuhkan user di-drop, bukan diberi user palsu.
3. **Tidak mengasumsikan struktur user/timestamp sama antar event.** Chat, gift, dan like dapat membawa identitas/waktu dengan bentuk berbeda; pemetaan per tipe dibuktikan per tipe.
4. **Field tak dikenal tidak bocor.** Format internal hanya memuat field yang dispesifikasikan; sisanya tinggal di raw fixture/log debug.

---

## 2. Format Internal Normalized Event

```json
{
  "event_id": "evt_01JXYZ...",
  "source": "tikfinity",
  "type": "chat",
  "received_at": "2026-12-26T11:31:57.000Z",
  "user": {
    "id": "user-id-ternormalisasi",
    "username": "NamaTampil"
  },
  "data": {}
}
```

| Field | Tipe | Wajib | Aturan |
|---|---|---|---|
| `event_id` | string | Ya | Dibuat Bridge saat penerimaan; unik; dipakai sampai ACK Godot |
| `source` | string | Ya | `"tikfinity"` untuk event platform; `"system"` untuk event internal Bridge bila ada |
| `type` | string | Ya | Salah satu: `chat`, `gift`, `like`, `follow`, `share`, `subscribe`, `room_user` |
| `received_at` | string ISO 8601 UTC | Ya | Waktu Bridge menerima, bukan waktu platform (lihat §6) |
| `user` | object | Ya untuk event beruser | `{ id, username }`; lihat §6 |
| `user.id` | string | Ya | Identitas ternormalisasi; kunci registry/cooldown |
| `user.username` | string | Ya | Label tampil terakhir; boleh berubah antar event |
| `data` | object | Ya | Isi per tipe, schema §3 |

Catatan tipe: `like`, `follow`, `share`, `room_user` adalah kategori tujuan yang disiapkan. Keberadaan event sumbernya adalah `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Menyiapkan schema tujuan tidak berarti mengklaim event sumber ada.

---

## 3. Schema per Tipe Event

Untuk tiap tipe: purpose, data structure tujuan, required/optional, validation, contoh JSON. Contoh memakai nilai samaran dan hanya menunjukkan bentuk internal kita.

### 3.1 Chat

- **Purpose:** Komentar penonton; sumber perintah JOIN/RED/BLUE/TROLL/COUNTER/REVENGE/VOTE dan aktivitas chat.
- **Status sumber:** Event `chat` teramati komunitas; field `data` sumber `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

```json
{
  "event_id": "evt_chat_001",
  "source": "tikfinity",
  "type": "chat",
  "received_at": "2026-12-26T11:31:57.000Z",
  "user": { "id": "user_001", "username": "PenontonUji" },
  "data": { "text": "JOIN" }
}
```

| Field data | Tipe | Wajib | Aturan |
|---|---|---|---|
| `text` | string | Ya | Teks chat apa adanya dari field terbukti; pemotongan hanya untuk tampilan/log, bukan mengubah parse perintah secara diam-diam |

Validation: `text` harus string; kosong sesudah trim berarti bukan perintah (boleh di-drop sebagai chat kosong). Panjang ekstrem dibatasi untuk keamanan log/UI; perintah yang sah pendek, jadi teks sangat panjang tidak perlu diproses sebagai perintah.

### 3.2 Gift

- **Purpose:** Gift penonton; dipetakan GiftProcessor ke tier 1–4 + prank intervensi komedi.
- **Status sumber:** Event `gift` teramati komunitas; field `data` sumber, termasuk identitas gift dan hitungan/streak, `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Jangan mengarang gift ID atau harga.

```json
{
  "event_id": "evt_gift_001",
  "source": "tikfinity",
  "type": "gift",
  "received_at": "2026-12-26T11:33:20.000Z",
  "user": { "id": "user_003", "username": "PengirimGift" },
  "data": {
    "gift_key": "gift-key-dari-field-terbukti",
    "count": 1
  }
}
```

| Field data | Tipe | Wajib | Aturan |
|---|---|---|---|
| `gift_key` | string | Ya untuk pemetaan | Kunci stabil gift yang diturunkan dari field terbukti di fixture; bentuknya (ID/nama/kombinasi) ditentukan bukti, bukan tebakan |
| `count` | number | Opsional | Hanya diisi bila fixture membuktikan field hitungan/repeat; tanpa bukti, field ini tidak ada dan tiap pesan dihitung satu kejadian |
| `gift_label` | string | Opsional | Label tampil bila terbukti ada di payload atau berasal dari config pemetaan |

Validation: tanpa `gift_key` yang dapat diturunkan, gift tidak dapat dipetakan: catat sebagai unknown/unmappable, tidak crash, tidak ada efek. Nilai `count` invalid (negatif, bukan angka) membuat field itu diabaikan atau event di-drop sesuai aturan yang dicatat dari fixture.

### 3.3 Like

- **Purpose:** Like penonton untuk like meter 500 = Community Chaos (config), reset sesudah trigger, cooldown 60 detik.
- **Status sumber:** Keberadaan event, namanya, dan cara hitungnya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

```json
{
  "event_id": "evt_like_001",
  "source": "tikfinity",
  "type": "like",
  "received_at": "2026-12-26T11:33:30.000Z",
  "user": { "id": "user_004", "username": "PenontonLike" },
  "data": { "count": 1 }
}
```

| Field data | Tipe | Wajib | Aturan |
|---|---|---|---|
| `count` | number | Tergantung bukti | Arti persis (per ketukan/per batch/total kumulatif) ditentukan fixture langkah 11 dokumen 10; normalizer mengubahnya menjadi **delta** like yang ditambahkan ke meter |

Aturan delta: format internal menyimpan pertambahan like, bukan total platform, agar meter Bridge sederhana. Bila sumber terbukti kumulatif, normalizer menghitung selisih dari total terakhir per sesi dan menangani reset total (sesi baru) secara eksplisit. Bila sumber tidak terbukti ada, like meter tidak dibangun di atas karangan; desain dievaluasi ulang.

Validation: delta negatif/NaN diabaikan + log; banjir like diringkas oleh rate limiter sebelum queue.

### 3.4 Follow

- **Purpose:** Penonton mengikuti akun; notifikasi cosmetic/community.
- **Status sumber:** `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

```json
{
  "event_id": "evt_follow_001",
  "source": "tikfinity",
  "type": "follow",
  "received_at": "2026-12-26T11:33:35.000Z",
  "user": { "id": "user_005", "username": "PengikutBaru" },
  "data": {}
}
```

`data` boleh kosong; identitas user adalah isi utamanya. Validation: user wajib dapat ditentukan.

### 3.5 Share

- **Purpose:** Penonton membagikan LIVE; notifikasi cosmetic/community.
- **Status sumber:** `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

```json
{
  "event_id": "evt_share_001",
  "source": "tikfinity",
  "type": "share",
  "received_at": "2026-12-26T11:33:36.000Z",
  "user": { "id": "user_006", "username": "PembagiLive" },
  "data": {}
}
```

Sama seperti follow: `data` boleh kosong, user wajib.

### 3.6 Subscribe

- **Purpose:** Langganan penonton; notifikasi community.
- **Status sumber:** Event `subscribe` teramati komunitas; field `data` `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

```json
{
  "event_id": "evt_sub_001",
  "source": "tikfinity",
  "type": "subscribe",
  "received_at": "2026-12-26T11:33:37.000Z",
  "user": { "id": "user_007", "username": "PelangganBaru" },
  "data": {}
}
```

Field tambahan (mis. durasi/tingkat langganan) hanya ditambah bila fixture membuktikannya.

### 3.7 RoomUser

- **Purpose:** Penonton masuk/keluar room; kehadiran untuk registry dan jumlah penonton.
- **Status sumber:** `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.

```json
{
  "event_id": "evt_room_001",
  "source": "tikfinity",
  "type": "room_user",
  "received_at": "2026-12-26T11:33:38.000Z",
  "user": { "id": "user_008", "username": "PenontonMasuk" },
  "data": { "action": "join" }
}
```

| Field data | Tipe | Wajib | Aturan |
|---|---|---|---|
| `action` | string | Ya bila event terbukti | `join` / `leave`; nilai sumber dipetakan dari bukti |
| `viewer_count` | number | Opsional | Hanya bila fixture membuktikan field jumlah penonton |

Validation: `action` di luar join/leave sesudah pemetaan adalah invalid. Tanpa event ini, registry hanya belajar dari chat/gift dan pemain dianggap tetap hadir sampai aturan timeout gameplay; ketiadaan room_user tidak meruntuhkan permainan.

---

## 4. Field Mapping dari Payload Teramati

Bentuk sumber yang boleh diasumsikan untuk pengujian hanyalah envelope teramati:

```json
{ "event": "chat", "data": { } }
```

Pemetaan tingkat envelope:

| Sumber | Tujuan internal | Aturan |
|---|---|---|
| `event` | `type` | Dipetakan lewat tabel nama event terbukti; nama tak dikenal = drop `unknown_event` |
| (dibuat Bridge) | `event_id` | Unik per penerimaan |
| (konstanta) | `source` | `"tikfinity"` |
| (jam Bridge) | `received_at` | ISO 8601 UTC saat diterima |
| `data.<field terbukti>` | `user.id`, `user.username`, `data.*` | Hanya field yang dibuktikan fixture per tipe |

Tabel pemetaan per tipe **diisi sesudah fixture**, dengan format pencatatan berikut (contoh baris adalah templat, bukan klaim field):

| Tipe | Field tujuan | Field sumber (dari fixture) | Bukti | Catatan |
|---|---|---|---|---|
| chat | `user.id` | _diisi dari fixture_ | `fixtures/chat/...` | `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` sampai terisi |
| chat | `user.username` | _diisi dari fixture_ | `fixtures/chat/...` | Sama |
| chat | `data.text` | _diisi dari fixture_ | `fixtures/chat/...` | Sama |
| gift | `user.id` / `user.username` | _diisi dari fixture_ | `fixtures/gift/...` | Jangan asumsikan sama dengan chat |
| gift | `data.gift_key` | _diisi dari fixture_ | `fixtures/gift/...` | Jangan karang gift ID |
| gift | `data.count` | _diisi bila terbukti_ | `fixtures/gift/...` | Streak belum diketahui |
| like | `data.count` (delta) | _diisi bila event terbukti_ | `fixtures/like/...` | Cara hitung belum diketahui |
| follow/share/subscribe/room_user | `user.*`, `data.*` | _diisi bila event terbukti_ | fixture kategori | Keberadaan event belum diketahui |

Aturan pengisian tabel:

- Satu baris hanya boleh dinyatakan terbukti dengan menunjuk file fixture tersanitasi yang menunjukkannya, diamati berulang, bukan sekali.
- Struktur user pada satu tipe tidak boleh disalin ke tipe lain tanpa fixture tipe itu.
- Bila field sumber bersarang (objek di dalam `data`), jalur persisnya dicatat; normalizer mengikuti jalur itu dan tidak mencari-cari field dengan nama mirip secara longgar.

---

## 5. Required, Missing, Invalid, Unknown, Duplicate

### 5.1 Required dan missing

| Keadaan | Perilaku |
|---|---|
| Envelope tanpa `event` atau `event` bukan string | Drop, alasan `missing_event`/`event_not_string` |
| Envelope tanpa `data` atau `data` bukan object | Drop, alasan `missing_data`/`data_not_object` |
| Field wajib tipe hilang (mis. teks chat, identitas user, gift_key) | Drop, alasan `missing_field:<tujuan>`; statistik naik |
| Field opsional hilang | Event diteruskan tanpa field itu |
| Username hilang tetapi id ada | Username diisi label cadangan dari id secara eksplisit atau event di-drop; pilihan dicatat dan konsisten. Rekomendasi: pakai id sebagai label sementara agar permainan jalan, tandai di log |
| Id hilang tetapi username ada | Hanya boleh memakai username sebagai id bila fixture membuktikan tidak ada id stabil dan keputusan itu dicatat beserta risikonya (username dapat berubah/bertabrakan). Sebelum keputusan itu, drop `missing_user_identity` |

### 5.2 Invalid

- Tipe salah (teks berupa angka, count berupa string tak numerik): drop atau abaikan field opsional sesuai tabel tipe; tidak melakukan konversi longgar yang menyembunyikan perubahan schema.
- Nilai enum tak dikenal sesudah pemetaan (action room_user selain join/leave): drop.
- Angka negatif/NaN/Infinity untuk count: invalid.
- String berisi karakter kontrol: dibersihkan untuk tampilan/log; identitas tidak diubah diam-diam.
- Payload sangat besar: drop di receiver sebelum normalisasi.

### 5.3 Unknown

- Nama `event` tak dikenal: drop `unknown_event`, catat namanya untuk evaluasi. Event baru tidak diproses sebelum schema dan perilakunya dispesifikasikan.
- Field tak dikenal di dalam `data`: diabaikan dari format internal; boleh dicatat pada log debug/fixture agar perubahan platform terlihat.
- Gift dengan `gift_key` tak terpetakan config: bukan error normalisasi; diteruskan ke GiftProcessor yang menanganinya sebagai unknown gift tanpa crash (dokumen 13).

### 5.4 Duplicate

- Platform/TikFinity dapat saja mengirim ulang; perilakunya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- Bridge memberi `event_id` baru per penerimaan, jadi duplikat sumber tidak otomatis terdeteksi oleh `event_id`.
- Deduplikasi isi hanya diterapkan bila fixture membuktikan pola kirim ulang dan ada kunci stabil dari payload terbukti (mis. id pesan platform bila terbukti ada). Tanpa kunci terbukti, jangan mengarang deduplikasi yang dapat membuang gift/chat sah yang memang berulang.
- Perlindungan yang selalu berlaku: cooldown, rate limiter, dan deteksi duplikat `event_id` di protokol Godot (dokumen 11).

---

## 6. Timestamp dan Identity Normalization

### 6.1 Timestamp

- `received_at` selalu waktu Bridge menerima event, ISO 8601 UTC. Ini satu-satunya timestamp yang dipercaya pipeline.
- Timestamp dari payload platform, bila terbukti ada, boleh disimpan sebagai `data.platform_timestamp` untuk diagnosis, dengan format sumber dicatat dari fixture. Ia tidak dipakai untuk TTL, cooldown, urutan, atau timer fase karena format/zona/keakuratannya belum tentu konsisten antar tipe.
- Jangan mengasumsikan semua tipe membawa timestamp, atau formatnya sama.
- Perhitungan durasi internal (TTL 30 detik, cooldown) memakai jam monotonik proses, bukan selisih `received_at`.

### 6.2 Identity

- `user.id`: string stabil sejauh field terbukti memungkinkannya; angka id dari sumber diubah menjadi string secara konsisten agar `123` dan `"123"` tidak menjadi dua user.
- `user.username`: label tampil; spasi tepi dibuang; panjang tampilan dibatasi di UI, nilai registry disimpan utuh dalam batas wajar.
- Username berubah: entry registry yang sama diperbarui labelnya; riwayat pertandingan memakai `user_id`.
- Dua username sama dengan id berbeda adalah dua user berbeda.
- Identitas tidak digabungkan antar sesi LIVE secara persisten dalam spesifikasi ini; registry adalah memori sesi Bridge. Persistensi lintas sesi adalah keputusan terpisah yang membutuhkan pertimbangan privasi.
- Jangan mengasumsikan struktur user sama antar tipe event: pemetaan identitas dibuktikan per tipe (§4).

---

## 7. Processing Flow Normalizer

1. Terima payload lolos Validator + `received_at` + `event_id` dari EventReceiver.
2. Petakan `event` → `type` lewat tabel terbukti; tak dikenal sudah di-drop Validator.
3. Ekstrak identitas user memakai pemetaan tipe tersebut; gagal → drop `missing_user_identity`.
4. Ekstrak `data` tujuan memakai pemetaan tipe; field wajib hilang → drop; field opsional invalid → abaikan field.
5. Bersihkan string tampil dari karakter kontrol; normalisasi id menjadi string.
6. Kembalikan normalized event; tidak ada field sumber mentah yang ikut.
7. Catat statistik per tipe dan per alasan drop.

Normalizer murni: tanpa jaringan, tanpa timer, tanpa mengubah registry. Kemurnian ini membuatnya mudah diuji dengan fixture.

---

## 8. Contoh Schema JSON (ringkasan tujuan)

Schema tujuan dalam bentuk JSON Schema ringkas untuk validator internal/test. Ini schema **format kita**, bukan schema TikFinity:

```json
{
  "$id": "troll-wars/normalized-event/1.0",
  "type": "object",
  "required": ["event_id", "source", "type", "received_at", "user", "data"],
  "properties": {
    "event_id": { "type": "string", "minLength": 1 },
    "source": { "const": "tikfinity" },
    "type": {
      "enum": ["chat", "gift", "like", "follow", "share", "subscribe", "room_user"]
    },
    "received_at": { "type": "string", "format": "date-time" },
    "user": {
      "type": "object",
      "required": ["id", "username"],
      "properties": {
        "id": { "type": "string", "minLength": 1 },
        "username": { "type": "string" }
      }
    },
    "data": { "type": "object" }
  }
}
```

Schema `data` per tipe mengikuti §3: chat mewajibkan `text` string; gift mewajibkan `gift_key` string; room_user mewajibkan `action` enum join/leave; follow/share/subscribe mengizinkan `data` kosong; like `count` mengikuti bukti cara hitung.

---

## 9. Edge Cases

- Chat perintah dengan huruf campuran dan prefix `!`: normalisasi tidak mengubah teks; CommandParser yang menangani case/prefix.
- Gift dari user yang belum pernah chat: registry membuat entry dari event gift; pemain gift tidak otomatis masuk arena.
- Like dari user tanpa identitas terbukti: bila fixture membuktikan like anonim/agregat, schema like disesuaikan secara eksplisit (user opsional untuk like) dan dicatat; jangan memaksa identitas palsu.
- Event tiba sesudah pertandingan selesai: normalisasi tetap sah; penyaringan fase terjadi di pipeline sesudah normalisasi.
- Perubahan schema platform di tengah LIVE: lonjakan drop `missing_field` terlihat di Health Monitor; operator merekam fixture baru dan memperbarui pemetaan; permainan tidak crash.

---

## 10. Acceptance Criteria

1. Setiap tipe §3 memiliki contoh normalized yang lulus schema §8 dalam unit test `node:test`.
2. Tabel pemetaan §4 terisi hanya dari fixture tersanitasi, dengan rujukan file per baris; baris belum terbukti tetap berlabel `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
3. Input missing/invalid/unknown menghasilkan drop beralasan stabil, bukan crash dan bukan user palsu.
4. `received_at` selalu dari Bridge; tidak ada logika yang bergantung pada timestamp platform.
5. Identitas konsisten: id angka/string menyatu, username berubah tidak menggandakan user.
6. Tidak ada field sumber karangan, gift ID karangan, atau asumsi struktur user/timestamp yang sama antar tipe.

