#!/usr/bin/env python3
"""Generate ALL TROLL WARS audio procedurally (original synthesis).

No copyrighted music/SFX: every sound is synthesized here from oscillators
and filtered noise. Output: game/assets/audio/*.wav (22050 Hz, mono, 16-bit)
for Godot. The web prototype synthesizes the same cues live with WebAudio.

Diegetic (in-world): 12 prank SFX, crowd cheer/oooh, gift-in, chaos,
counter/revenge sting, join/vote pop, challenge-correct.
Non-diegetic (broadcast only): party music loop, chaos music loop,
winner jingle, countdown beep, phase sting. Announcer is TTS, no file.

Usage: python3 tools/generate-audio.py [--out game/assets/audio]
"""
import argparse
import math
import os
import random
import struct
import wave

SR = 22050
random.seed(20261226)  # deterministic output


def save(out_dir, name, samples):
    os.makedirs(out_dir, exist_ok=True)
    peak = max(1e-6, max(abs(s) for s in samples))
    gain = min(1.0, 0.92 / peak)
    frames = b"".join(
        struct.pack("<h", int(max(-1.0, min(1.0, s * gain)) * 32767))
        for s in samples
    )
    path = os.path.join(out_dir, name + ".wav")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(frames)
    print(f"{name}.wav {len(samples)/SR:.2f}s {os.path.getsize(path)//1024}KB")
    return path


def tone(freq, dur, kind="sine", vol=0.8, slide_to=None, attack=0.005):
    n = int(dur * SR)
    out = []
    phase = 0.0
    for i in range(n):
        t = i / SR
        f = freq if slide_to is None else freq + (slide_to - freq) * (i / n)
        phase += 2 * math.pi * f / SR
        if kind == "sine":
            v = math.sin(phase)
        elif kind == "triangle":
            v = 2 * abs(2 * (phase / (2 * math.pi) % 1) - 1) - 1
        elif kind == "square":
            v = 0.6 if math.sin(phase) >= 0 else -0.6
        elif kind == "saw":
            v = 2 * (phase / (2 * math.pi) % 1) - 1
        else:
            v = math.sin(phase)
        env = min(1.0, t / attack) * math.exp(-2.2 * t / dur)
        out.append(v * vol * env)
    return out


def noise(dur, vol=0.8, lowpass=0.2, attack=0.005, decay=2.2):
    n = int(dur * SR)
    out, last = [], 0.0
    for i in range(n):
        t = i / SR
        white = random.uniform(-1, 1)
        last += lowpass * (white - last)
        env = min(1.0, t / attack) * math.exp(-decay * t / dur)
        out.append(last * vol * env * 2.2)
    return out


def mix(*tracks):
    n = max(len(t) for t in tracks)
    out = [0.0] * n
    for track in tracks:
        for i, v in enumerate(track):
            out[i] += v
    return out


def seq(notes, note_dur, kind="triangle", vol=0.7):
    """notes: list of freq (0 = rest)."""
    out = []
    for f in notes:
        out.extend(tone(f, note_dur, kind, vol) if f else [0.0] * int(note_dur * SR))
    return out


def delayed(track, delay):
    return [0.0] * int(delay * SR) + track


NOTE = {n: 440.0 * 2 ** ((m - 69) / 12) for n, m in {
    "C4": 60, "D4": 62, "E4": 64, "F4": 65, "G4": 67, "A4": 69, "B4": 71,
    "C5": 72, "D5": 74, "E5": 76, "G5": 79, "A5": 81, "C6": 84, "E6": 88,
    "C3": 48, "F3": 53, "G3": 55, "A3": 57, "E3": 52, "D3": 50,
}.items()}


def prank_sfx():
    return {
        # boing kepala raksasa: pitch naik membal
        "sfx_prank_giant_head": mix(
            tone(180, 0.55, "sine", 0.9, slide_to=720),
            delayed(tone(720, 0.3, "sine", 0.5, slide_to=520), 0.45)),
        # badan mini: ciut turun cepat
        "sfx_prank_tiny_body": tone(900, 0.45, "triangle", 0.85, slide_to=240),
        # klakson badut: dua honk square
        "sfx_prank_clown_transform": mix(
            tone(466, 0.22, "square", 0.55), delayed(tone(466, 0.3, "square", 0.55), 0.26)),
        # tergelincir: slide whistle turun-naik + gesekan
        "sfx_prank_slippery_floor": mix(
            tone(1400, 0.6, "sine", 0.6, slide_to=500),
            noise(0.6, 0.25, lowpass=0.5)),
        # splat tomat: noise basah lowpass + thud
        "sfx_prank_tomato_rain": mix(
            noise(0.5, 0.9, lowpass=0.08, decay=3.5),
            tone(110, 0.35, "sine", 0.9, slide_to=55),
            delayed(noise(0.35, 0.6, lowpass=0.08, decay=3.5), 0.18)),
        # meriam busa: ledakan udara + gelembung
        "sfx_prank_foam_explosion": mix(
            noise(0.8, 0.85, lowpass=0.35, attack=0.01, decay=1.8),
            tone(90, 0.6, "sine", 0.9, slide_to=45),
            delayed(tone(1200, 0.25, "sine", 0.3, slide_to=1800), 0.3)),
        # jaring lengket: twang elastis
        "sfx_prank_sticky_net": mix(
            tone(320, 0.5, "triangle", 0.8, slide_to=140),
            delayed(tone(140, 0.35, "triangle", 0.6, slide_to=260), 0.35)),
        # angin: noise bandpass-ish menyapu
        "sfx_prank_wind_blast": noise(0.9, 0.9, lowpass=0.18, attack=0.18, decay=1.2),
        # whoosh gravitasi: sweep naik lalu jatuh
        "sfx_prank_gravity_flip": mix(
            tone(220, 0.5, "sine", 0.7, slide_to=1100),
            delayed(tone(1100, 0.5, "sine", 0.7, slide_to=180), 0.5)),
        # muka konyol: wah-wah trombone mini
        "sfx_prank_funny_face": mix(
            tone(392, 0.18, "saw", 0.4), delayed(tone(370, 0.18, "saw", 0.4), 0.2),
            delayed(tone(349, 0.34, "saw", 0.45, slide_to=311), 0.4)),
        # dansa konyol: arpeggio ceria
        "sfx_prank_silly_dance": seq(
            [NOTE["C5"], NOTE["E5"], NOTE["G5"], NOTE["E5"], NOTE["A5"], NOTE["G5"]],
            0.13, "triangle", 0.75),
        # kontrol terbalik: sweep mundur (reverse feel)
        "sfx_prank_reverse_control": mix(
            tone(1000, 0.55, "triangle", 0.7, slide_to=300),
            delayed(tone(300, 0.3, "triangle", 0.6, slide_to=900), 0.5)),
    }


def crowd(dur, base, swell):
    """Sorak penonton: noise tersaring + banyak 'suara' sine acak kecil."""
    tracks = [noise(dur, 0.55, lowpass=0.12, attack=swell, decay=0.7)]
    for _ in range(28):
        f = random.uniform(base, base * 1.9)
        start = random.uniform(0, dur * 0.55)
        tracks.append(delayed(tone(f, random.uniform(0.25, 0.6), "triangle", 0.10), start))
    return mix(*tracks)


def music_loop(bpm, progression, melody, bassline, name):
    """Loop party-game orisinal: akor + bass + melodi di grid beat,
    durasi kelipatan beat penuh agar loop mulus di Godot."""
    beat = 60.0 / bpm
    bar = beat * 4
    total = bar * len(progression)
    n = int(total * SR)
    out = [0.0] * n

    def add(track, at):
        start = int(at * SR)
        for i, v in enumerate(track):
            if start + i < n:
                out[start + i] += v

    for bar_i, chord in enumerate(progression):
        for f in chord:  # pad akor pelan
            add(tone(f, bar, "triangle", 0.16), bar_i * bar)
        for step in range(8):  # bass eighth-notes
            f = bassline[bar_i] * (2 if step % 4 == 3 else 1)
            add(tone(f, beat / 2, "sine", 0.5), bar_i * bar + step * beat / 2)
        for step in range(4):  # hi-hat noise kecil di offbeat
            add(noise(0.05, 0.12, lowpass=0.7, decay=4), bar_i * bar + (step + 0.5) * beat)
    for i, f in enumerate(melody):  # melodi eighth-notes, 0 = rest
        if f:
            add(tone(f, beat / 2, "square", 0.20), i * beat / 2)
    # fade 3ms di ujung agar tidak klik saat loop
    fade = int(0.003 * SR)
    for i in range(fade):
        out[i] *= i / fade
        out[-1 - i] *= i / fade
    return {name: out}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", default=os.path.join(
        os.path.dirname(__file__), "..", "game", "assets", "audio"))
    args = parser.parse_args()
    out = os.path.normpath(args.out)

    sounds = {}
    sounds.update(prank_sfx())
    sounds.update({
        "sfx_crowd_cheer": crowd(1.6, 500, 0.15),
        "sfx_crowd_oooh": crowd(0.9, 320, 0.25),
        "sfx_gift_in": mix(
            seq([NOTE["E5"], NOTE["G5"], NOTE["C6"]], 0.11, "triangle", 0.8),
            noise(0.4, 0.3, lowpass=0.4)),
        "sfx_chaos": mix(
            noise(1.4, 0.8, lowpass=0.3, attack=0.05, decay=1.0),
            tone(70, 1.2, "sine", 0.95, slide_to=40),
            seq([NOTE["C5"], NOTE["A4"], NOTE["F4"], NOTE["C5"], NOTE["E5"]], 0.16, "square", 0.35)),
        "sfx_counter_sting": seq([NOTE["G4"], NOTE["C5"], NOTE["E5"]], 0.1, "triangle", 0.85),
        "sfx_revenge_sting": mix(
            seq([NOTE["E4"], NOTE["E4"], NOTE["A4"]], 0.13, "saw", 0.4),
            delayed(noise(0.5, 0.35, lowpass=0.25), 0.2)),
        "sfx_join_pop": tone(520, 0.22, "sine", 0.8, slide_to=880),
        "sfx_vote_pop": tone(880, 0.16, "triangle", 0.7, slide_to=1174),
        "sfx_challenge_correct": seq([NOTE["C5"], NOTE["E5"], NOTE["G5"], NOTE["C6"]], 0.1, "triangle", 0.85),
        "sfx_countdown_beep": tone(990, 0.14, "sine", 0.75),
        "sfx_phase_sting": seq([NOTE["C4"], NOTE["G4"]], 0.14, "triangle", 0.8),
        "jingle_winner": mix(
            seq([NOTE["C5"], NOTE["E5"], NOTE["G5"], NOTE["C6"], NOTE["G5"], NOTE["C6"]],
                0.17, "triangle", 0.85),
            delayed(crowd(1.8, 520, 0.1), 0.3)),
    })
    # Musik latar orisinal: progresi C-Am-F-G ceria 112 BPM, 4 bar loop.
    sounds.update(music_loop(
        bpm=112,
        progression=[
            [NOTE["C4"], NOTE["E4"], NOTE["G4"]],
            [NOTE["A3"], NOTE["C4"], NOTE["E4"]],
            [NOTE["F3"], NOTE["A3"], NOTE["C4"]],
            [NOTE["G3"], NOTE["B4"] / 2, NOTE["D4"]],
        ],
        bassline=[NOTE["C3"], NOTE["A3"] / 2, NOTE["F3"] / 2, NOTE["G3"] / 2],
        melody=[NOTE["E5"], 0, NOTE["G5"], NOTE["E5"], NOTE["C5"], 0, NOTE["D5"], 0,
                NOTE["E5"], 0, NOTE["C5"], NOTE["E5"], NOTE["A4"], 0, 0, 0,
                NOTE["F4"], 0, NOTE["A4"], NOTE["C5"], NOTE["A4"], 0, NOTE["F4"], 0,
                NOTE["G4"], 0, NOTE["B4"], NOTE["D5"], NOTE["G5"], 0, NOTE["E5"], 0],
        name="music_party_loop"))
    # Varian chaos: lebih cepat 140 BPM, progresi minor tegang-konyol.
    sounds.update(music_loop(
        bpm=140,
        progression=[
            [NOTE["A3"], NOTE["C4"], NOTE["E4"]],
            [NOTE["F3"], NOTE["A3"], NOTE["C4"]],
            [NOTE["C4"], NOTE["E4"], NOTE["G4"]],
            [NOTE["G3"], NOTE["B4"] / 2, NOTE["D4"]],
        ],
        bassline=[NOTE["A3"] / 2, NOTE["F3"] / 2, NOTE["C3"], NOTE["G3"] / 2],
        melody=[NOTE["A4"], NOTE["C5"], NOTE["E5"], NOTE["C5"], NOTE["A4"], NOTE["C5"], NOTE["E5"], 0,
                NOTE["F4"], NOTE["A4"], NOTE["C5"], NOTE["A4"], NOTE["F4"], 0, NOTE["A4"], 0,
                NOTE["G4"], NOTE["C5"], NOTE["E5"], NOTE["G5"], NOTE["E5"], NOTE["C5"], NOTE["G4"], 0,
                NOTE["B4"], NOTE["D5"], NOTE["G5"], NOTE["D5"], NOTE["B4"], 0, NOTE["G4"], 0],
        name="music_chaos_loop"))

    for name in sorted(sounds):
        save(out, name, sounds[name])
    print(f"TOTAL {len(sounds)} file -> {out}")


if __name__ == "__main__":
    main()
