'use strict';
// TEBAK KATA KILAT — final CHALLENGE mechanic (replaces tap-race placeholder).
//
// Why this mechanic: TikTok LIVE interaction is chat text. A tap race only
// rewards spam speed and floods the queue; typing one keyword is playable
// from comments, readable on stream, and cannot be won by gift. Each round
// shows N clues (default 3 in the 15s CHALLENGE phase, one per 5s window)
// with scrambled letters. Viewers type the answer word directly in chat
// (no command prefix). Scoring feeds the Challenge 30% component:
//   - first correct answer per question: 6-10 points (speed bonus decays
//     across the question window, so faster = more, accuracy still counts)
//   - later correct answers on the same question: 5 / 3 / 2 / 2 ...
//   - anti-spam: a player can score only ONCE per round (their first
//     correct answer), and a wrong guess starts a short per-player cooldown
//     so brute-force guessing is throttled.
// Answering also auto-joins the arena (CHALLENGE is a join phase), so a
// brand-new viewer can score with their very first comment.
// CHALLENGE_MAX_POINTS = 10, so score_challenge = 100 * points / 10.

const CHALLENGE_MAX_POINTS = 10;

// Original Indonesian party word bank: everyday words, family-safe clues.
// Selection is deterministic by round (round 1 = first 3) so the simulator
// and tests can play it; later rounds rotate through the bank.
const CHALLENGE_BANK = [
  { word: 'TOMAT', clue: 'Merah, bulat, dilempar jadi hujan di arena ini' },
  { word: 'BADUT', clue: 'Hidung merah, wig warna-warni, bikin ketawa' },
  { word: 'BUSA', clue: 'Putih bergelembung, keluar dari meriam' },
  { word: 'JARING', clue: 'Lengket, menangkap pemain sampai susah gerak' },
  { word: 'ANGIN', clue: 'Tidak terlihat, tapi bisa mendorong avatar' },
  { word: 'LANTAI', clue: 'Diinjak tiap hari, kalau licin bikin tergelincir' },
  { word: 'JOGET', clue: 'Gerak badan ikut musik, yang konyol makin lucu' },
  { word: 'GRAVITASI', clue: 'Bikin semua jatuh ke bawah, di sini bisa terbalik' },
  { word: 'KEPALA', clue: 'Di atas leher, bisa membesar kena prank' },
  { word: 'RIVAL', clue: 'Lawan pribadi yang harus kamu kerjai' },
  { word: 'VOTE', clue: 'Ketik ini plus nama pemain buat dukung jagoanmu' },
  { word: 'CHAOS', clue: 'Kekacauan total, semua kena prank sekaligus' },
  { word: 'MERAH', clue: 'Warna tim sebelah kiri arena' },
  { word: 'BIRU', clue: 'Warna tim sebelah kanan arena' },
  { word: 'ARENA', clue: 'Panggung tempat 24 avatar bertarung' },
  { word: 'GIFT', clue: 'Hadiah penonton, membeli prank bukan kemenangan' },
  { word: 'LIKE', clue: 'Ketuk layar sampai 500 jadi Community Chaos' },
  { word: 'COUNTER', clue: 'Balasan cepat dalam 5 detik sesudah kena prank' },
];

function normalizeAnswer(text) {
  return String(text || '').toUpperCase().replace(/[^A-Z]/g, '');
}

// Deterministic scramble (reverse + rotate) so clue display is stable in
// tests/screenshots; never returns the word itself for length > 2.
function scramble(word) {
  const letters = word.split('');
  const reversed = [...letters].reverse();
  const rotated = reversed.slice(1).concat(reversed[0]);
  const out = rotated.join('');
  return out === word ? letters.slice(1).concat(letters[0]).join('') : out;
}

function questionsForRound(round, count = 3, bank = CHALLENGE_BANK) {
  const usable = (Array.isArray(bank) && bank.length ? bank : CHALLENGE_BANK)
    .filter((q) => q && typeof q.word === 'string' && typeof q.clue === 'string')
    .map((q) => ({ word: normalizeAnswer(q.word), clue: q.clue }))
    .filter((q) => q.word.length >= 3);
  const source = usable.length ? usable : CHALLENGE_BANK;
  const start = ((Math.max(1, round) - 1) * count) % source.length;
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const q = source[(start + i) % source.length];
    out.push({ word: q.word, clue: q.clue, scrambled: scramble(q.word) });
  }
  return out;
}

// Points for the n-th correct answer (0-based order) on one question,
// elapsedSeconds into a windowSeconds question window.
function pointsFor(order, elapsedSeconds, windowSeconds) {
  if (order === 0) {
    const frac = windowSeconds > 0
      ? Math.min(1, Math.max(0, elapsedSeconds / windowSeconds)) : 1;
    return Math.max(6, Math.round(10 - 4 * frac)); // 10 fast -> 6 slow
  }
  if (order === 1) return 5;
  if (order === 2) return 3;
  return 2;
}

module.exports = {
  CHALLENGE_BANK, CHALLENGE_MAX_POINTS, normalizeAnswer, scramble,
  questionsForRound, pointsFor,
};
