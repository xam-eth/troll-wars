'use strict';
// Canonical audio mapping — diegetic vs non-diegetic (docs/06 section 9.4).
// All audio is ORIGINAL procedural synthesis: WebAudio in the prototype,
// generated .wav (tools/generate-audio.py) in Godot. No copyrighted music
// or SFX from the internet, ever.
//
// Diegetic = sounds that exist inside the arena world (prank impacts,
// crowd, gift cannon, chaos). Non-diegetic = sounds only the broadcast
// audience hears (background music, announcer voice, countdown beeps,
// winner jingle). One main voice per moment: announcer ducks the music,
// big SFX duck the music briefly, same-SFX cooldown prevents stacking.
const { PRANKS } = require('./constants');

// Every prank has its own diegetic SFX id (file: sfx_prank_<id>.wav).
const PRANK_SFX = Object.fromEntries(
  PRANKS.map((p) => [p, `sfx_prank_${p.toLowerCase()}`]),
);

const DIEGETIC = {
  prank: PRANK_SFX, // splat tomat, tergelincir, meriam busa, jaring, angin...
  crowd_cheer: 'sfx_crowd_cheer', // sorak penonton arena
  crowd_oooh: 'sfx_crowd_oooh', // reaksi counter/revenge
  gift_in: 'sfx_gift_in', // bunyi gift masuk (meriam/arena)
  chaos: 'sfx_chaos', // Community Chaos / Ultimate Chaos
  counter_sting: 'sfx_counter_sting',
  revenge_sting: 'sfx_revenge_sting',
  join_pop: 'sfx_join_pop',
  vote_pop: 'sfx_vote_pop',
  challenge_correct: 'sfx_challenge_correct',
};

const NON_DIEGETIC = {
  music_loop: 'music_party_loop', // musik latar party-game orisinal (loop)
  music_chaos: 'music_chaos_loop', // varian FINAL_CHAOS lebih cepat
  winner_jingle: 'jingle_winner',
  countdown_beep: 'sfx_countdown_beep',
  phase_sting: 'sfx_phase_sting',
  // Announcer: TTS Bahasa Indonesia santai (speechSynthesis id-ID di
  // prototype, DisplayServer TTS di Godot), fallback banner teks.
  announcer: 'tts_id_id',
};

const AUDIO_MAP = { diegetic: DIEGETIC, non_diegetic: NON_DIEGETIC };

// Event -> audio cue mapping shared by prototype + Godot renderers.
const EVENT_AUDIO = {
  PRANK_TRIGGER: { diegetic: 'prank' },
  COUNTER_TRIGGER: { diegetic: 'counter_sting', crowd: 'crowd_oooh' },
  REVENGE_TRIGGER: { diegetic: 'revenge_sting', crowd: 'crowd_oooh' },
  GIFT_EFFECT: { diegetic: 'gift_in' },
  COMMUNITY_CHAOS: { diegetic: 'chaos', crowd: 'crowd_cheer' },
  PLAYER_JOIN: { diegetic: 'join_pop' },
  VOTE_CAST: { diegetic: 'vote_pop' },
  RESULT: { non_diegetic: 'winner_jingle', crowd: 'crowd_cheer' },
};

module.exports = { AUDIO_MAP, DIEGETIC, NON_DIEGETIC, PRANK_SFX, EVENT_AUDIO };
