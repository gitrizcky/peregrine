#!/usr/bin/env python3
"""Compose the deterministic 30-second KanbanKita score using only stdlib synthesis.

No sample recordings, external music, or nondeterministic randomness are used.
The six harmony sections follow the storyboard scene starts; the final chord
resolves to C major. Output is 44.1kHz, 16-bit stereo PCM, peak-normalized to .72.
"""
from array import array
from pathlib import Path
import math
import sys
import wave

RATE = 44100
DURATION = 30.0
BEAT = 60.0 / 96.0
SECTIONS = [
    (0.0, (48, 55, 60, 64, 74)),
    (2.5, (41, 48, 57, 64, 67)),
    (7.5, (45, 52, 55, 60, 64)),
    (13.0, (43, 50, 55, 59, 64)),
    (19.0, (41, 48, 57, 60, 67)),
    (24.5, (48, 55, 60, 64, 74)),
]
TRANSITIONS = [2.5, 7.5, 13.0, 19.0, 24.5]
TICKS = [2.5 + f / 30 for f in (15, 22, 29, 36, 45, 55, 65, 75)]
TAU = 2 * math.pi


def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def smooth(value):
    value = min(1.0, max(0.0, value))
    return value * value * (3 - 2 * value)


def main():
    filename = Path(__file__).resolve().parents[1] / 'public' / 'score.wav'
    samples = array('f')
    peak = 0.0
    state = 1367
    filtered_noise = 0.0
    section = 0
    for i in range(round(RATE * DURATION)):
        t = i / RATE
        if section + 1 < len(SECTIONS) and t >= SECTIONS[section + 1][0]:
            section += 1
        section_start, chord = SECTIONS[section]
        # Half-second crossfades retain a calm pad through each scene change.
        mix = smooth((t - section_start) / .5) if section else 1.0
        previous = SECTIONS[max(0, section - 1)][1]
        pad_l = pad_r = 0.0
        for notes, weight in ((chord, mix), (previous, 1 - mix)):
            for j, note in enumerate(notes[1:]):
                freq = hz(note)
                envelope = .018 * weight * (1 + .10 * math.sin(TAU * .16 * t + j))
                pad_l += envelope * (math.sin(TAU * freq * t) + .18 * math.sin(TAU * freq * 2 * t))
                pad_r += envelope * (math.sin(TAU * freq * 1.0008 * t + .13) + .18 * math.sin(TAU * freq * 2 * t))
        beat_phase = t % BEAT
        bass = .053 * math.sin(TAU * hz(chord[0] - 12) * t) * (1 - math.exp(-beat_phase * 100)) * math.exp(-beat_phase * 4)
        kick_phase = t % (BEAT * 2)
        kick = .068 * math.exp(-kick_phase * 24) * math.sin(TAU * (44 * kick_phase + 2.2 * (1 - math.exp(-kick_phase * 30))))
        state = (1664525 * state + 1013904223) & 0xffffffff
        noise = state / 2147483648 - 1
        filtered_noise = .86 * filtered_noise + .14 * noise
        high_noise = noise - filtered_noise
        hat_phase = t % (BEAT / 2)
        hat = .0075 * high_noise * math.exp(-hat_phase * 85) * (1 if t >= 13 else .45)
        step = int(t / (BEAT / 2))
        arp_note = chord[1 + [0, 1, 2, 1, 3, 2, 1, 2][step % 8]] + 12
        pluck = .016 * (1 - math.exp(-hat_phase * 220)) * math.exp(-hat_phase * 12) * math.sin(TAU * hz(arp_note) * t)
        # Soft transient accents match scene changes and WBS row reveals.
        accent = 0.0
        for at in TRANSITIONS:
            distance = t - at
            if -.22 < distance < .3:
                accent += .014 * high_noise * math.exp(-abs(distance) * 15)
        for at in TICKS:
            distance = t - at
            if 0 <= distance < .035:
                accent += .006 * math.sin(TAU * 1700 * distance) * math.exp(-distance * 130)
        fade = min(smooth(t / .18), smooth((DURATION - t) / 1.0))
        left = (pad_l + bass + kick + hat + pluck + accent) * fade
        right = (pad_r + bass + kick + hat + pluck * .82 + accent) * fade
        samples.extend((left, right))
        peak = max(peak, abs(left), abs(right))
    gain = .72 / peak
    pcm = array('h', (round(max(-1, min(1, x * gain)) * 32767) for x in samples))
    if sys.byteorder != 'little':
        pcm.byteswap()
    filename.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(filename), 'wb') as output:
        output.setnchannels(2)
        output.setsampwidth(2)
        output.setframerate(RATE)
        output.writeframes(pcm.tobytes())
    print(f'{filename}: {DURATION:.1f}s, {RATE} Hz stereo, peak 0.72')


if __name__ == '__main__':
    main()
