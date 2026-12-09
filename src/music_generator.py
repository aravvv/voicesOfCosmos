"""Turn one ISS snapshot into a short ambient MIDI piece.

The mapping is the point of the project: the station's real numbers decide the
music. Altitude picks the octave, velocity the note density, day or night the
brightness, space weather the harmonic texture, and the part of Earth it is
flying over the scale. Note choices are seeded from the snapshot timestamp, so
the same pass over the same place always produces the same piece.
"""

from __future__ import annotations

import os
from datetime import datetime, timezone
from typing import Any, Dict, List

import mido
import numpy as np

# Scale degrees (MIDI note numbers around middle C) for each mood.
SCALES: Dict[str, List[int]] = {
    "peaceful": [60, 62, 64, 67, 69, 72, 74, 76],  # C major pentatonic + extensions
    "mysterious": [60, 62, 63, 67, 69, 70, 72, 75],  # C minor with augmented notes
    "cosmic": [60, 64, 67, 71, 74, 77, 81, 84],  # C major 7th extensions
    "ethereal": [60, 65, 67, 72, 74, 79, 81, 86],  # perfect 4ths and 5ths
}

REGION_SCALES: Dict[str, str] = {
    "Pacific Ocean": "peaceful",
    "Atlantic Ocean": "peaceful",
    "Indian Ocean": "ethereal",
    "Southern Ocean": "mysterious",
    "Arctic Ocean": "mysterious",
    "Antarctica": "mysterious",
    "Greenland": "mysterious",
    "North America": "cosmic",
    "South America": "ethereal",
    "Europe": "cosmic",
    "Africa": "cosmic",
    "Asia": "ethereal",
    "Australia": "peaceful",
}


class SpaceMusicGenerator:
    """Builds a MIDI file from a snapshot of the station."""

    def __init__(self, duration_seconds: int = 30, ticks_per_beat: int = 480) -> None:
        self.duration = duration_seconds
        self.ticks_per_beat = ticks_per_beat

    def generate_space_music(self, space_data: Dict[str, Any], out_dir: str = "entries/audio") -> Dict[str, Any]:
        params = self.map_data_to_music(space_data)
        midi_file = self._create_midi_composition(params)

        os.makedirs(out_dir, exist_ok=True)
        stamp = datetime.now().astimezone().strftime("%Y-%m-%d")
        filename = f"space_music_{stamp}.mid"
        filepath = os.path.join(out_dir, filename)
        midi_file.save(filepath)

        return {
            "filename": filename,
            "filepath": filepath,
            "musical_params": params,
            "description": self._describe(params),
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }

    def map_data_to_music(self, space_data: Dict[str, Any]) -> Dict[str, Any]:
        """Read real telemetry out of the snapshot and turn it into parameters."""
        iss = space_data.get("iss", {})
        solar = space_data.get("solar_activity", {})

        altitude = iss.get("altitude_km")
        velocity = iss.get("velocity_kmh")
        latitude = float(iss.get("latitude") or 0.0)
        region = iss.get("region") or "Pacific Ocean"
        visibility = iss.get("visibility")
        solar_count = solar.get("count")

        # Fall back to the station's mean orbit when a reading is missing, and
        # say so in the parameters rather than passing the guess off as data.
        altitude_for_music = float(altitude) if altitude is not None else 418.0
        velocity_for_music = float(velocity) if velocity is not None else 27600.0

        scale_type = REGION_SCALES.get(region, "peaceful")

        # Higher station, higher register; faster station, busier line.
        base_octave = float(np.interp(altitude_for_music, [400.0, 430.0], [3.0, 5.0]))
        note_density = float(np.interp(velocity_for_music, [27400.0, 27800.0], [0.3, 0.8]))

        # Daylight is bright; eclipse pulls the piece towards its darker colour.
        if visibility == "daylight":
            brightness = 0.85
        elif visibility == "eclipsed":
            brightness = 0.35
        else:
            brightness = 0.6  # light state unknown
        if abs(latitude) > 60:
            brightness = min(1.0, brightness + 0.05)

        # Space weather thickens the harmony. No report from DONKI means a
        # calm sky, and the entry says the source was missing.
        complexity = float(np.interp(solar_count if solar_count is not None else 0, [0, 10], [0.2, 0.9]))

        volume = int(round(float(np.interp(complexity, [0.2, 0.9], [58, 88]))))
        tempo = int(round(float(np.interp(velocity_for_music, [27400.0, 27800.0], [56, 68]))))

        return {
            "scale_type": scale_type,
            "base_octave": round(base_octave, 2),
            "note_density": round(note_density, 3),
            "volume": volume,
            "harmony_complexity": round(complexity, 3),
            "brightness": round(brightness, 3),
            "region": region,
            "tempo": tempo,
            "altitude_km": round(altitude, 2) if altitude is not None else None,
            "velocity_kmh": round(velocity, 2) if velocity is not None else None,
            "visibility": visibility,
            "solar_events": solar_count,
            "telemetry_complete": altitude is not None and velocity is not None,
        }

    def _create_midi_composition(self, params: Dict[str, Any]) -> mido.MidiFile:
        """One track per layer, so each layer starts at the top of the piece."""
        mid = mido.MidiFile(type=1, ticks_per_beat=self.ticks_per_beat)
        conductor = mido.MidiTrack()
        conductor.append(mido.MetaMessage("set_tempo", tempo=int(60000000 / params["tempo"])))
        mid.tracks.append(conductor)

        seed = int((params.get("altitude_km") or 418) * 1000) + int(params.get("velocity_kmh") or 27600)
        rng = np.random.default_rng(seed)
        scale_notes = [n + int((params["base_octave"] - 4) * 12) for n in SCALES[params["scale_type"]]]

        layers = [self._add_ambient_pad, self._add_melodic_layer]
        if params["harmony_complexity"] > 0.5:
            layers.append(self._add_cosmic_texture)

        for layer in layers:
            track = mido.MidiTrack()
            mid.tracks.append(track)
            layer(track, scale_notes, params, rng)
        return mid

    def _total_ticks(self, params: Dict[str, Any]) -> int:
        return int(self.duration * self.ticks_per_beat * params["tempo"] / 60)

    def _add_ambient_pad(
        self, track: mido.MidiTrack, scale_notes: List[int], params: Dict[str, Any], rng: np.random.Generator
    ) -> None:
        chord_notes = [scale_notes[0], scale_notes[2], scale_notes[4]]
        if params["brightness"] > 0.7:
            chord_notes.append(scale_notes[6])

        volume = max(30, int(params["volume"] * 0.6))
        for note in chord_notes:
            track.append(mido.Message("note_on", channel=0, note=note, velocity=volume, time=0))

        hold_time = int(self._total_ticks(params) * 0.95)
        for index, note in enumerate(chord_notes):
            track.append(mido.Message("note_off", channel=0, note=note, velocity=0, time=hold_time if index == 0 else 0))

    def _add_melodic_layer(
        self, track: mido.MidiTrack, scale_notes: List[int], params: Dict[str, Any], rng: np.random.Generator
    ) -> None:
        volume = int(params["volume"] * 0.8)
        note_count = max(1, int(params["note_density"] * 12))
        total_ticks = self._total_ticks(params)
        step = int(total_ticks / note_count)
        note_duration = max(1, int(step * 0.9))

        for _ in range(note_count):
            note = scale_notes[int(rng.integers(0, len(scale_notes)))]
            # Advance exactly one step per note so the line stays inside the piece.
            track.append(mido.Message("note_on", channel=1, note=note, velocity=volume, time=max(0, step - note_duration)))
            track.append(mido.Message("note_off", channel=1, note=note, velocity=0, time=note_duration))

    def _add_cosmic_texture(
        self, track: mido.MidiTrack, scale_notes: List[int], params: Dict[str, Any], rng: np.random.Generator
    ) -> None:
        volume = max(20, int(params["volume"] * 0.4))
        high_notes = [note + 24 for note in scale_notes[:4]]
        total_ticks = self._total_ticks(params)
        texture_count = max(1, int(params["harmony_complexity"] * 8))

        sparkle = max(1, self.ticks_per_beat // 4)
        offsets = np.sort(rng.integers(0, max(1, total_ticks - sparkle), texture_count))
        previous = 0
        for offset in offsets:
            note = high_notes[int(rng.integers(0, len(high_notes)))]
            track.append(mido.Message("note_on", channel=2, note=note, velocity=volume, time=int(offset) - previous))
            previous = int(offset)
            track.append(mido.Message("note_off", channel=2, note=note, velocity=0, time=sparkle))

    def _describe(self, params: Dict[str, Any]) -> str:
        region = params["region"]
        mood = {
            "peaceful": f"A serene ambient piece for the quiet passage over {region}",
            "mysterious": f"Low, enigmatic tones for the cold stretch above {region}",
            "cosmic": f"Wide seventh chords for the lights of {region} sliding past",
            "ethereal": f"Floating fourths and fifths for the long look down at {region}",
        }.get(params["scale_type"], f"Ambient space music inspired by {region}")

        if params["harmony_complexity"] > 0.7:
            mood += ", with shimmering textures from the solar wind"
        if params["brightness"] > 0.7:
            mood += " and a bright, major tilt"
        elif params["brightness"] < 0.5:
            mood += ", played in eclipse light"
        return mood + "."


if __name__ == "__main__":
    demo = {
        "iss": {
            "latitude": 42.09,
            "longitude": 170.87,
            "altitude_km": 418.3,
            "velocity_kmh": 27602.1,
            "visibility": "daylight",
            "region": "Pacific Ocean",
        },
        "solar_activity": {"count": 0, "events": []},
    }
    result = SpaceMusicGenerator().generate_space_music(demo, out_dir="/tmp")
    print(f"Generated: {result['filepath']}")
    print(f"Description: {result['description']}")
    print(f"Parameters: {result['musical_params']}")
