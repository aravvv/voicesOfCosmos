"""Tests that need no network: the region lookup, the music mapping and a full entry."""

import json
from pathlib import Path

import pytest

from src.data_ingestion import SpaceDataFetcher, region_for_coordinates
from src.journal_generator import AstronautJournalGenerator
from src.music_generator import SpaceMusicGenerator
from src.voices_of_space import VoicesOfSpace

SNAPSHOT = {
    "fetched_at": "2026-12-10T00:00:00+00:00",
    "missing": [],
    "iss": {
        "latitude": 12.97,
        "longitude": 77.59,
        "altitude_km": 418.3,
        "velocity_kmh": 27602.1,
        "footprint_km": 4500.0,
        "visibility": "daylight",
        "timestamp": 1796847979,
        "region": "Asia",
        "source": "https://api.wheretheiss.at/v1/satellites/25544",
    },
    "crew": {"count": 2, "people": [{"name": "Test One", "craft": "ISS"}, {"name": "Test Two", "craft": "ISS"}]},
    "solar_activity": {"window_days": 2, "count": 0, "events": []},
}


@pytest.mark.parametrize(
    "lat, lon, expected",
    [
        (12.97, 77.59, "Asia"),          # Bengaluru
        (39.0, -98.0, "North America"),  # Kansas, used to be reported as ocean
        (48.85, 2.35, "Europe"),         # Paris
        (-1.29, 36.82, "Africa"),        # Nairobi
        (-33.87, 151.21, "Australia"),   # Sydney
        (-15.79, -47.88, "South America"),  # Brasilia
        (0.0, -150.0, "Pacific Ocean"),
        (-70.0, 100.0, "Antarctica"),
    ],
)
def test_region_for_coordinates(lat, lon, expected):
    assert region_for_coordinates(lat, lon) == expected


def test_music_parameters_follow_the_telemetry():
    params = SpaceMusicGenerator().map_data_to_music(SNAPSHOT)
    assert params["region"] == "Asia"
    assert params["scale_type"] == "ethereal"
    assert params["brightness"] == pytest.approx(0.85)
    assert 3.0 <= params["base_octave"] <= 5.0
    assert all(isinstance(value, (int, float, str, type(None))) for value in params.values())


def test_eclipse_is_darker_than_daylight():
    night = json.loads(json.dumps(SNAPSHOT))
    night["iss"]["visibility"] = "eclipsed"
    generator = SpaceMusicGenerator()
    assert generator.map_data_to_music(night)["brightness"] < generator.map_data_to_music(SNAPSHOT)["brightness"]


def test_music_file_is_written_and_keeps_to_its_length(tmp_path):
    import mido

    result = SpaceMusicGenerator(duration_seconds=4).generate_space_music(SNAPSHOT, out_dir=str(tmp_path))
    path = Path(result["filepath"])
    assert path.exists() and path.stat().st_size > 0
    length = mido.MidiFile(str(path)).length
    assert 2.0 <= length <= 6.0, length


def test_audio_renderer_writes_a_wav(tmp_path):
    from src.audio_renderer import render_midi_to_wav

    midi = SpaceMusicGenerator(duration_seconds=3).generate_space_music(SNAPSHOT, out_dir=str(tmp_path))
    wav = tmp_path / "out.wav"
    seconds = render_midi_to_wav(midi["filepath"], str(wav))
    assert wav.exists() and wav.stat().st_size > 44
    assert 2.0 <= seconds <= 6.0


def test_template_journal_uses_real_values():
    entry = AstronautJournalGenerator(api_key=None).generate_journal_entry(SNAPSHOT)
    assert entry["generator"] == "template"
    assert "Asia" in entry["entry"]
    assert "12.97" in entry["entry"]
    assert "2" in entry["entry"]  # crew count
    assert 400 < len(entry["entry"]) < 1500


def test_full_entry_round_trips_to_disk(tmp_path):
    project = VoicesOfSpace(out_dir=str(tmp_path))
    entry = project.create_entry(space_data=SNAPSHOT)
    path = Path(project.write_entry(entry))
    reloaded = json.loads(path.read_text(encoding="utf-8"))
    assert reloaded["journal"]["title"] == entry["journal"]["title"]
    assert reloaded["metadata"]["missing_sources"] == []
    assert Path(reloaded["music"]["filepath"]).exists()


def test_fetcher_marks_a_failed_source_instead_of_inventing_one():
    class BrokenCrewSession:
        def get(self, url, params=None, timeout=None):
            raise RuntimeError("network down")

    fetcher = SpaceDataFetcher(session=BrokenCrewSession())

    def fake_get_iss():
        return dict(SNAPSHOT["iss"])

    fetcher.get_iss = fake_get_iss
    snapshot = fetcher.get_complete_space_data()
    assert snapshot["iss"]["region"] == "Asia"
    assert "crew" in snapshot["missing"]
    assert "solar_activity" in snapshot["missing"]
