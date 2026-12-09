# Voices of Cosmos

One snapshot of the International Space Station in, one diary entry and one short piece of ambient music out.

Every day the station gives us a position, an altitude, a velocity, whether it is in daylight or eclipse, who is aboard and what the Sun has been doing. The project turns that moment into something you can listen to and read.

## What an entry contains

- `journal`: a first person diary entry written from the snapshot, plus a title.
- `music`: a MIDI piece whose octave, note density, brightness, harmony and scale come from the same numbers.
- `iss`, `crew`, `solar_activity`: the raw snapshot, so any line in the entry can be traced back to a real reading.
- `metadata.missing_sources`: any source that was down when the entry was built. Nothing is filled in with made-up data.

## Data sources

| Source | What it gives | Notes |
| --- | --- | --- |
| [Where the ISS at?](https://wheretheiss.at) | position, altitude, velocity, daylight or eclipse | no key needed |
| [Open Notify](http://api.open-notify.org) | people currently in space | no key needed |
| [NASA DONKI](https://api.nasa.gov) | space weather notices for the last two days | `DEMO_KEY` works for light use, set `NASA_API_KEY` for your own |

## Run it

```bash
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env      # optional: add OPENAI_API_KEY and NASA_API_KEY

python -m src.voices_of_space --once
```

Output goes to `entries/entry_YYYY-MM-DD.json` and `entries/audio/space_music_YYYY-MM-DD.mid`.

To listen to it, render the MIDI to audio. The renderer is a small additive synth, so nothing needs to be installed beyond the requirements:

```bash
python -m src.audio_renderer entries/audio/space_music_YYYY-MM-DD.mid out.wav
ffmpeg -i out.wav -b:a 192k out.mp3     # optional, smaller file
```

Without an `OPENAI_API_KEY` the diary entry is written from templates filled with the real readings, so the pipeline runs with no account and no cost. With a key, `OPENAI_MODEL` (default `gpt-4o-mini`) writes it instead.

## Tests

```bash
python -m pytest
```

The tests need no network: they use a fixed snapshot and check the region lookup, the telemetry-to-music mapping and a full entry written to disk.

## How the music is built

| Reading | Musical decision |
| --- | --- |
| altitude | octave of the whole piece |
| velocity | note density, tempo |
| daylight or eclipse | brightness, major colour versus minor |
| space weather notices | harmonic texture |
| part of Earth below | scale (peaceful, ethereal, cosmic, mysterious) |

Note choices are seeded from the snapshot, so the same pass over the same place always produces the same piece.

## Known rough edges

- The region is a coarse box lookup, not a coastline match. A point just inland of a border can be named as the neighbouring region, and small seas are reported as the ocean around them.
- Open Notify's crew list is community maintained and can lag the real station, so the names are indicative and the count is the part worth trusting. Entries use the count only.
- Where the ISS at? is sometimes slow; when it does not answer within the timeout the position comes from Open Notify, which has no altitude or velocity. The entry then says `iss_telemetry` was missing.
- `portfolio/` is an older personal site that the Pages workflow deploys. It is unrelated to the generator and is not deployed right now.

## Layout

```
src/
  data_ingestion.py     live ISS, crew and space weather snapshot
  journal_generator.py  diary entry, from a model or from templates
  music_generator.py    snapshot to MIDI
  audio_renderer.py     MIDI to WAV, no external synth needed
  voices_of_space.py    CLI that ties them together
tests/
  test_pipeline.py
entries/                generated entries and audio
```
