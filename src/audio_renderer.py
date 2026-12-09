"""Render a generated MIDI file to a WAV file with no external synth.

MIDI is only instructions; something has to play them. This module is that
something: a small additive synth with a soft attack, a little detune on the
pad, two short delays for room and a fade at both ends. It is deliberately
simple, and it means an entry can be listened to on a machine with nothing
installed but Python and numpy.

    python -m src.audio_renderer entries/audio/space_music_2026-12-10.mid out.wav

Convert the WAV to mp3 with ffmpeg if you want a smaller file.
"""

from __future__ import annotations

import argparse
import wave
from typing import Dict, List, Tuple

import mido
import numpy as np

# Per MIDI channel: stereo position, attack and release in seconds, harmonics.
VOICES: Dict[int, Dict[str, object]] = {
    0: {"pan": 0.5, "attack": 1.2, "release": 1.5, "harmonics": [(1, 1.0), (2, 0.22), (3, 0.08)]},  # pad
    1: {"pan": 0.62, "attack": 0.06, "release": 0.9, "harmonics": [(1, 1.0), (2, 0.35)]},  # melody
    2: {"pan": 0.38, "attack": 0.02, "release": 0.6, "harmonics": [(1, 1.0), (2, 0.5)]},  # sparkles
}


def read_notes(midi_path: str) -> Tuple[List[List[Tuple[int, int, int, int, int]]], float, float]:
    """Return (tracks of (start, end, channel, note, velocity)), seconds per tick, length)."""
    mid = mido.MidiFile(midi_path)
    tempo_us = 500000
    tracks: List[List[Tuple[int, int, int, int, int]]] = []

    for track in mid.tracks:
        clock = 0
        notes: List[Tuple[int, int, int, int, int]] = []
        open_notes: Dict[Tuple[int, int], Tuple[int, int]] = {}
        for message in track:
            clock += message.time
            if message.type == "set_tempo":
                tempo_us = message.tempo
            elif message.type == "note_on" and message.velocity > 0:
                open_notes[(message.channel, message.note)] = (clock, message.velocity)
            elif message.type == "note_off" or (message.type == "note_on" and message.velocity == 0):
                key = (message.channel, message.note)
                if key in open_notes:
                    start, velocity = open_notes.pop(key)
                    notes.append((start, clock, message.channel, message.note, velocity))
        for (channel, note), (start, velocity) in open_notes.items():
            notes.append((start, clock, channel, note, velocity))
        if notes:
            tracks.append(notes)

    seconds_per_tick = (tempo_us / 1e6) / mid.ticks_per_beat
    return tracks, seconds_per_tick, mid.length


def render_midi_to_wav(midi_path: str, wav_path: str, sample_rate: int = 44100) -> float:
    """Write a stereo WAV and return its length in seconds."""
    tracks, seconds_per_tick, length = read_notes(midi_path)
    total_samples = int((length + 2.0) * sample_rate)
    left = np.zeros(total_samples)
    right = np.zeros(total_samples)

    for notes in tracks:
        for start, end, channel, note, velocity in notes:
            voice = VOICES.get(channel, VOICES[1])
            begin = int(start * seconds_per_tick * sample_rate)
            duration = max(0.05, (end - start) * seconds_per_tick)
            release = float(voice["release"])
            count = int((duration + release) * sample_rate)
            if begin >= total_samples or count <= 0:
                continue
            count = min(count, total_samples - begin)

            time = np.arange(count) / sample_rate
            frequency = 440.0 * 2 ** ((note - 69) / 12)
            tone = np.zeros(count)
            for multiple, amplitude in voice["harmonics"]:
                detune = 1.0009 if channel == 0 and multiple == 1 else 1.0
                tone += amplitude * np.sin(2 * np.pi * frequency * multiple * detune * time)

            attack = float(voice["attack"])
            envelope = np.minimum(1.0, time / attack)
            envelope *= np.clip((duration + release - time) / release, 0.0, 1.0)
            signal = tone * envelope * (velocity / 127.0) ** 1.4 * 0.22

            pan = float(voice["pan"])
            left[begin:begin + count] += signal * np.sqrt(1 - pan)
            right[begin:begin + count] += signal * np.sqrt(pan)

    # Two short delays stand in for a room.
    for delay_seconds, gain in ((0.28, 0.22), (0.43, 0.16)):
        delay = int(delay_seconds * sample_rate)
        left[delay:] += gain * left[:-delay]
        right[delay:] += gain * right[:-delay]

    mix = np.stack([left, right], axis=1)
    mix = np.tanh(mix * 1.2)
    peak = float(np.max(np.abs(mix))) or 1.0
    mix = mix / peak * 0.85

    fade = int(0.6 * sample_rate)
    mix[:fade] *= np.linspace(0.0, 1.0, fade)[:, None]
    mix[-fade:] *= np.linspace(1.0, 0.0, fade)[:, None]

    with wave.open(wav_path, "wb") as handle:
        handle.setnchannels(2)
        handle.setsampwidth(2)
        handle.setframerate(sample_rate)
        handle.writeframes((mix * 32767).astype("<i2").tobytes())

    return len(mix) / sample_rate


def main(argv: List[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Render a generated MIDI file to a stereo WAV.")
    parser.add_argument("midi", help="path to the .mid file")
    parser.add_argument("wav", help="path to write the .wav file to")
    parser.add_argument("--rate", type=int, default=44100, help="sample rate, default 44100")
    args = parser.parse_args(argv)
    seconds = render_midi_to_wav(args.midi, args.wav, args.rate)
    print(f"Wrote {args.wav} ({seconds:.1f}s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
