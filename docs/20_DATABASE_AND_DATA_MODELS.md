# 20 — DATABASE AND DATA MODELS

> Acuan nilai: `CANONICAL-CONSTANTS.md`. Fase 15/15/45/30/15/10 detik (total 130); state `BOOT, CONNECTING, IDLE, CHALLENGE, JOIN, MATCH, REVENGE, FINAL_CHAOS, RESULT, RECONNECTING, ERROR` (`MATCH` = fase `TROLL_BATTLE`); pemain aktif maks 24 (12/tim RED vs BLUE); skor Challenge 30% + Voting 30% + Counter 25% + Activity 15%, gift tidak menambah skor kemenangan; queue maks 500, TTL 30 detik; cooldown kanonis; like meter 500 = Community Chaos, cooldown 60 detik.

## 1. Keputusan MVP: tanpa database

**Keputusan: MVP tidak memakai database.** Data hidup di memori proses bridge (Node.js 24 LTS) selama sesi LIVE, konfigurasi di file JSON `config/`, dan catatan sesudah sesi di file log/analytics JSON lines (lihat `21_LOGGING_AND_ANALYTICS.md`).

Alasan:

1. **Skala kecil dan sesaat.** Maks 24 pemain aktif, satu match 130 detik, satu host, satu PC. State pertandingan memang harus hilang/reset antar-match; persistensi justru berisiko membawa state basi ke match berikutnya.
2. **Sumber data tidak stabil.** Payload TikFinity `{event, data}` dengan field di dalam `data` berstatus `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`. Mengunci skema database di atas field yang belum terverifikasi = migrasi paksa nanti.
3. **Biaya operasional.** Database menambah proses yang harus hidup di PC Windows Sean saat LIVE, titik gagal baru, dan kebutuhan backup — tanpa kebutuhan query yang menuntutnya.
4. **Analitik cukup dari file.** Metrik evaluasi (dokumen 21) dihitung dari JSON lines sesudah LIVE; tidak butuh query online saat pertandingan berjalan.

Yang tetap persisten pada MVP:

| Data | Media | Umur |
|---|---|---|
| Konfigurasi game/gift/prank | `config/*.json` di repo | sampai diubah manual |
| Block/report list manual host | file JSON lokal ter-ignore (lihat 22) | lintas sesi, diedit host |
| Log operasional + analytics event | file JSON lines lokal | retensi per dokumen 21/22 |
| Ringkasan sesi | file JSON per sesi | untuk perbandingan antar-LIVE |
| State match/pemain/queue/cooldown | memori saja | hilang saat proses mati — diterima, lihat §7 |

Jangan menambah database, ORM, atau layanan cloud "untuk jaga-jaga". Penambahan hanya lewat pemicu §3.

## 2. Konsekuensi yang diterima sadar

- Bridge crash/restart di tengah LIVE = match berjalan hilang; sistem kembali ke `BOOT` → `CONNECTING` → `IDLE`, pemain JOIN ulang. Ini perilaku yang dirancang, bukan bug (lihat 26).
- Riwayat lintas sesi (pemain kembali, repeat gifter lintas LIVE) hanya bisa dihitung dari file analytics, bukan query langsung.
- Tidak ada transaksi; konsistensi skor dijaga satu proses tunggal yang menulis state (bridge otoritatif — ASUMSI arsitektur, kunci di dokumen arsitektur).

## 3. Kapan database mulai diperlukan

Evaluasi ulang hanya bila satu atau lebih pemicu ini terbukti dari data, bukan dugaan:

1. Butuh riwayat pemain lintas sesi yang ditampilkan saat LIVE (leaderboard musim, level, inventaris) — bukan sekadar laporan sesudahnya.
2. Volume analytics membuat pemindaian file JSON lines terasa lambat untuk laporan rutin (ASUMSI ambang: laporan yang sama dijalankan mingguan dan memindai >1 juta baris — label ASUMSI, ukur dulu).
3. Lebih dari satu proses/mesin harus membaca-menulis state yang sama (mis. dashboard terpisah yang mengubah state, bukan hanya membaca log).
4. Kebutuhan audit/keuangan resmi yang menuntut catatan tak bisa diubah diam-diam. Catatan: gift count bukan pendapatan (dokumen 21); jangan bangun "database keuangan" dari data gift yang belum terverifikasi.
5. Block list / data moderasi tumbuh sampai pencarian manual di file tidak lagi aman.

## 4. Pilihan bila kelak diperlukan (belum diputuskan)

Urutan pertimbangan, dari paling ringan:

| Pilihan | Cocok bila | Catatan |
|---|---|---|
| SQLite (file lokal) | satu PC, riwayat pemain/leaderboard, query laporan | tanpa server; backup = salin file; tetap satu penulis |
| PostgreSQL | multi-proses/multi-mesin, audit serius | biaya operasional tertinggi; hanya bila SQLite terbukti kurang |
| JSON lines + indeks manual | hanya laporan sesudah LIVE | ini keadaan MVP; pertahankan selama cukup |

Dilarang memilih database cloud hanya karena mudah; data username penonton yang keluar dari PC Sean menaikkan kewajiban privasi (dokumen 22).

### 4.1 Skema awal bila SQLite dipilih (rancangan, belum dibangun)

```sql
CREATE TABLE sessions (
  session_id TEXT PRIMARY KEY,
  started_at TEXT NOT NULL,          -- ISO 8601 UTC
  ended_at TEXT,
  host_note TEXT
);
CREATE TABLE players (
  player_id TEXT PRIMARY KEY,        -- kunci internal stabil, bukan username mentah bila bisa dihindari
  username_display TEXT NOT NULL,    -- hasil sanitasi, lihat 22
  first_seen_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE TABLE matches (
  match_id TEXT PRIMARY KEY,
  session_id TEXT NOT NULL REFERENCES sessions(session_id),
  started_at TEXT NOT NULL,
  ended_at TEXT,
  winner_team TEXT CHECK (winner_team IN ('RED','BLUE','DRAW')),
  score_json TEXT NOT NULL           -- rincian 30/30/25/15 apa adanya
);
CREATE TABLE gift_events (
  gift_event_id TEXT PRIMARY KEY,    -- idempotency key internal, lihat §6
  session_id TEXT NOT NULL REFERENCES sessions(session_id),
  match_id TEXT REFERENCES matches(match_id),
  sender_player_id TEXT,
  tier INTEGER CHECK (tier BETWEEN 1 AND 4),
  prank_id TEXT,
  received_at TEXT NOT NULL
);
CREATE INDEX idx_matches_session ON matches(session_id, started_at);
CREATE INDEX idx_gift_session_sender ON gift_events(session_id, sender_player_id);
CREATE INDEX idx_players_last_seen ON players(last_seen_at);
```

- **Indexing:** hanya pada kolom yang benar-benar dipakai query laporan (session, sender, waktu). Index spekulatif dilarang.
- **Backup:** salin file database sebelum LIVE dan sesudah LIVE ke folder terpisah bertanggal; uji restore berkala — backup yang belum pernah di-restore dianggap tidak ada.
- **Migration:** file migrasi bernomor urut (`001_*.sql`, `002_*.sql`), tidak mengedit migrasi lama, setiap migrasi punya pasangan rollback atau catatan mengapa tidak bisa di-rollback. Skema versi dicatat di tabel `schema_migrations`.
- **Retensi:** baris data pribadi mengikuti retensi dokumen 22; menghapus pemain harus menghapus/menganonimkan baris terkait.

## 5. Model data MVP (in-memory + JSON)

Konvensi: identifier Inggris, field JSON `snake_case`, waktu ISO 8601 UTC string, durasi detik angka. Contoh JSON di bawah adalah bentuk internal TROLL WARS (bukan payload TikFinity — field payload mentah tetap `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`).

### 5.1 Player

| Field | Tipe | Keterangan |
|---|---|---|
| `player_id` | string | kunci internal sesi; ASUMSI diturunkan dari identitas pengirim yang tersedia — sumber persisnya `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| `username_display` | string | hasil sanitasi (22), maks panjang dibatasi config |
| `team` | `"RED" \| "BLUE" \| null` | null sebelum masuk tim |
| `status` | `"QUEUED" \| "ACTIVE" \| "LEFT"` | ACTIVE maks 24 total, 12/tim |
| `joined_at` | string ISO | waktu JOIN diterima |
| `last_activity_at` | string ISO | untuk Activity 15% dan pembersihan pemain diam |
| `rival_player_id` | string \| null | personal rivalry utama; null bila belum berpasangan |
| `counters_used` | integer ≥0 | statistik match berjalan |
| `revenge_used_in_phase` | boolean | revenge maks 1x/fase/pemain |

```json
{
  "player_id": "p_01JXYZ",
  "username_display": "user_alpha",
  "team": "RED",
  "status": "ACTIVE",
  "joined_at": "2026-12-26T11:31:57.000Z",
  "last_activity_at": "2026-12-26T11:33:02.000Z",
  "rival_player_id": "p_01JXZA",
  "counters_used": 2,
  "revenge_used_in_phase": false
}
```

### 5.2 Match

| Field | Tipe | Keterangan |
|---|---|---|
| `match_id` | string | unik per match dalam sesi |
| `session_id` | string | induk sesi LIVE |
| `state` | enum state kanonis | `BOOT..ERROR`; fase battle = `MATCH` |
| `phase` | `"CHALLENGE"\|"JOIN"\|"TROLL_BATTLE"\|"REVENGE"\|"FINAL_CHAOS"\|"RESULT"\|null` | label fase tampilan |
| `phase_started_at` / `phase_ends_at` | string ISO | durasi fase 15/15/45/30/15/10 |
| `team_scores` | object | rincian per komponen, lihat Score |
| `winner_team` | `"RED"\|"BLUE"\|"DRAW"\|null` | null sebelum RESULT |

```json
{
  "match_id": "m_20261226_003",
  "session_id": "s_20261226_01",
  "state": "MATCH",
  "phase": "TROLL_BATTLE",
  "phase_started_at": "2026-12-26T11:32:27.000Z",
  "phase_ends_at": "2026-12-26T11:33:12.000Z",
  "winner_team": null
}
```

### 5.3 Team

| Field | Tipe | Keterangan |
|---|---|---|
| `team_id` | `"RED" \| "BLUE"` | hanya dua nilai ini |
| `player_ids` | string[] maks 12 | pemain ACTIVE tim ini |
| `score` | Score | lihat §5.6 |

```json
{ "team_id": "RED", "player_ids": ["p_01JXYZ"], "score": { "challenge": 18, "voting": 12, "counter": 10, "activity": 6, "total": 46 } }
```

### 5.4 Prank

| Field | Tipe | Keterangan |
|---|---|---|
| `prank_id` | enum 12 prank kanonis | `GIANT_HEAD` … `REVERSE_CONTROL` |
| `tier` | integer 1–4 | Small Prank / Transformation / Major Sabotage / Ultimate Chaos |
| `target_player_id` | string | pemain yang kena |
| `source_player_id` | string \| null | pengirim gift/pemicu; null untuk Community Chaos |
| `started_at` / `ends_at` | string ISO | durasi dari `config/prank_config.json` |
| `status` | `"QUEUED"\|"ACTIVE"\|"DONE"\|"REJECTED"` | ACTIVE bersamaan maks 12 |

```json
{
  "prank_id": "TOMATO_RAIN",
  "tier": 2,
  "target_player_id": "p_01JXZA",
  "source_player_id": "p_01JXYZ",
  "started_at": "2026-12-26T11:32:40.000Z",
  "ends_at": "2026-12-26T11:32:46.000Z",
  "status": "ACTIVE"
}
```

### 5.5 GiftEvent

| Field | Tipe | Keterangan |
|---|---|---|
| `gift_event_id` | string | kunci idempotensi internal (dedup, lihat 22) |
| `sender_player_id` | string \| null | null bila pengirim belum terdaftar sebagai pemain |
| `sender_username_display` | string | tersanitasi |
| `tier` | integer 1–4 \| null | null = belum terpetakan; jangan menebak tier |
| `prank_id` | enum \| null | hasil pemetaan; null bila ditolak/belum terpetakan |
| `repeat_count` | integer ≥1 \| null | hanya bila sumbernya terverifikasi; selain itu null. `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION` |
| `received_at` | string ISO | waktu diterima bridge |
| `disposition` | `"APPLIED"\|"QUEUED"\|"REJECTED_COOLDOWN"\|"REJECTED_UNMAPPED"\|"DUPLICATE"` | nasib event |

Dilarang menambah field `gift_id`, `price`, `coin_value`, atau sejenisnya sebelum sumbernya terverifikasi dari fixture/pengamatan aktual. Gift tidak menambah skor kemenangan — tidak ada field skor pada GiftEvent.

```json
{
  "gift_event_id": "g_01JXZ9",
  "sender_player_id": null,
  "sender_username_display": "user_beta",
  "tier": 1,
  "prank_id": "FUNNY_FACE",
  "repeat_count": null,
  "received_at": "2026-12-26T11:32:39.500Z",
  "disposition": "APPLIED"
}
```

### 5.6 Score

Komponen berbobot Challenge 30%, Voting 30%, Counter 25%, Activity 15%. ASUMSI penyimpanan: komponen disimpan sebagai poin mentah per komponen dan `total` hasil pembobotan; rumus persis dikunci dokumen scoring. Yang tidak boleh berubah: bobotnya dan aturan gift tidak masuk skor.

| Field | Tipe | Keterangan |
|---|---|---|
| `challenge` / `voting` / `counter` / `activity` | number ≥0 | poin per komponen |
| `total` | number ≥0 | hasil akhir berbobot |

### 5.7 Session

| Field | Tipe | Keterangan |
|---|---|---|
| `session_id` | string | satu sesi LIVE |
| `started_at` / `ended_at` | string ISO \| null | ended_at null selama berjalan |
| `match_ids` | string[] | match dalam sesi |
| `config_snapshot` | object | salinan config efektif saat sesi mulai (agar eksperimen bisa dibandingkan) |
| `experiment_label` | string \| null | label eksperimen A/B/C (dokumen 24) bila ada |

### 5.8 AnalyticsEvent

Satu baris JSON lines per kejadian (format penuh dokumen 21):

| Field | Tipe | Keterangan |
|---|---|---|
| `ts` | string ISO | waktu kejadian |
| `session_id` / `match_id` | string \| null | konteks |
| `event_type` | string UPPER_SNAKE | mis. `PLAYER_JOINED`, `GIFT_RECEIVED` (ASUMSI nama, kunci bersama dokumen 21) |
| `player_id` | string \| null | pelaku bila ada |
| `team` | `"RED"\|"BLUE"\|null` | konteks tim |
| `data` | object | rincian kecil per jenis event; tanpa data pribadi mentah |

## 6. JSON Schema ringkas (event ternormalisasi bridge → Godot)

Skema ini untuk pesan internal `protocol_version: "1.0"` di `ws://127.0.0.1:8765`, bukan payload TikFinity.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "title": "TrollWarsNormalizedEvent",
  "type": "object",
  "required": ["protocol_version", "event_type", "ts", "data"],
  "additionalProperties": false,
  "properties": {
    "protocol_version": { "const": "1.0" },
    "event_type": { "type": "string", "pattern": "^[A-Z][A-Z0-9_]*$" },
    "ts": { "type": "string", "format": "date-time" },
    "session_id": { "type": ["string", "null"] },
    "match_id": { "type": ["string", "null"] },
    "data": { "type": "object" }
  }
}
```

Aturan validasi: pesan yang tidak lolos skema ditolak dan dicatat (dokumen 22), tidak diteruskan ke Godot. `additionalProperties: false` disengaja agar field liar ketahuan sejak awal; menambah field = mengubah skema + dokumen dalam commit yang sama.

## 7. Edge case

- **Proses mati di tengah match:** state hilang, kembali `BOOT`; analytics file tetap utuh sampai baris terakhir yang ter-flush. Tulis JSON lines per baris (append) agar kerusakan terbatas di baris terakhir.
- **Jam sistem berubah** (NTP/manual): durasi fase memakai jam monotonik internal, bukan selisih timestamp dinding. Timestamp hanya untuk catatan.
- **Username sama, orang berbeda / username berubah:** `player_id` internal tidak boleh mengasumsikan username unik selamanya; sumber identitas stabil `UNVERIFIED — REQUIRES EXPERIMENTAL VALIDATION`.
- **Antrean penonton tak terbatas di registry:** registry boleh besar, yang ACTIVE tetap maks 24; beri batas pengaman memori dan pembersihan pemain tidak aktif (ASUMSI ambang di config) agar sesi panjang tidak membengkak.
- **Config rusak:** bridge menolak start dengan pesan jelas (fail-fast), bukan memakai nilai diam-diam.
- **File analytics terkunci/penuh:** pertandingan tetap jalan; kegagalan tulis log tidak boleh menjatuhkan match (lihat 21).

## 8. Acceptance criteria

- [ ] Tidak ada dependency database di `bridge/package.json` MVP; hanya `ws`.
- [ ] Restart bridge di tengah match menghasilkan `BOOT → CONNECTING → IDLE` bersih tanpa state sisa.
- [ ] Setiap model §5 punya field, tipe, dan contoh JSON yang konsisten dengan konstanta kanonis (24 pemain, 12/tim, bobot 30/30/25/15, tier 1–4).
- [ ] Tidak ada field gift ID/harga karangan di model, config, atau kode.
- [ ] Pesan tidak sesuai skema §6 ditolak dan tercatat, tidak sampai ke Godot.
- [ ] Pemicu database §3 dievaluasi dari data sesi nyata sebelum database apa pun ditambahkan.
