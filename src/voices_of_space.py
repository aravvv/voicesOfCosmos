"""Voices of Cosmos: one snapshot of the station in, one entry out.

    python -m src.voices_of_space --once

fetches the live ISS position, the crew and recent space weather, writes a
diary entry, composes a MIDI piece from the same numbers, and saves both under
``entries/``. Add --out to write somewhere else.
"""

from __future__ import annotations

import argparse
import json
import os
from datetime import datetime, timezone
from typing import Any, Dict, Optional

from .data_ingestion import SpaceDataFetcher
from .journal_generator import AstronautJournalGenerator
from .music_generator import SpaceMusicGenerator


class VoicesOfSpace:
    def __init__(
        self,
        fetcher: Optional[SpaceDataFetcher] = None,
        journal_generator: Optional[AstronautJournalGenerator] = None,
        music_generator: Optional[SpaceMusicGenerator] = None,
        out_dir: str = "entries",
    ) -> None:
        self.data_fetcher = fetcher or SpaceDataFetcher()
        self.journal_generator = journal_generator or AstronautJournalGenerator()
        self.music_generator = music_generator or SpaceMusicGenerator()
        self.out_dir = out_dir

    def create_entry(self, space_data: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        snapshot = space_data if space_data is not None else self.data_fetcher.get_complete_space_data()
        journal = self.journal_generator.generate_journal_entry(snapshot)
        music = self.music_generator.generate_space_music(snapshot, out_dir=os.path.join(self.out_dir, "audio"))

        now_utc = datetime.now(timezone.utc)
        now_local = datetime.now().astimezone()
        return {
            "metadata": {
                "date": now_local.strftime("%Y-%m-%d"),
                "date_utc": now_utc.strftime("%Y-%m-%d"),
                "generated_at": now_utc.isoformat(timespec="seconds"),
                "local_time": now_local.isoformat(timespec="seconds"),
                "fetched_at": snapshot.get("fetched_at"),
                "missing_sources": snapshot.get("missing", []),
            },
            "iss": snapshot.get("iss", {}),
            "crew": snapshot.get("crew", {}),
            "solar_activity": snapshot.get("solar_activity", {}),
            "journal": journal,
            "music": music,
        }

    def write_entry(self, entry: Dict[str, Any]) -> str:
        os.makedirs(self.out_dir, exist_ok=True)
        path = os.path.join(self.out_dir, f"entry_{entry['metadata']['date']}.json")
        with open(path, "w", encoding="utf-8") as handle:
            json.dump(entry, handle, indent=2, ensure_ascii=False)
        return path

    def summary(self, entry: Dict[str, Any]) -> str:
        iss = entry["iss"]
        music = entry["music"]
        return "\n".join(
            [
                f"{entry['journal']['title']}",
                "",
                entry["journal"]["entry"],
                "",
                f"Position: {iss.get('latitude'):.2f}, {iss.get('longitude'):.2f} over {iss.get('region')}",
                f"Altitude {iss.get('altitude_km')} km, velocity {iss.get('velocity_kmh')} km/h, {iss.get('visibility')}",
                f"Music: {music['filepath']} ({music['musical_params']['scale_type']}, {music['musical_params']['tempo']} bpm)",
                f"Missing sources: {entry['metadata']['missing_sources'] or 'none'}",
            ]
        )


def main(argv: Optional[list] = None) -> int:
    parser = argparse.ArgumentParser(description="Turn the live state of the ISS into a diary entry and a piece of music.")
    parser.add_argument("--once", action="store_true", help="build a single entry and exit (the default)")
    parser.add_argument("--out", default="entries", help="directory to write the entry and MIDI file into")
    args = parser.parse_args(argv)

    project = VoicesOfSpace(out_dir=args.out)
    entry = project.create_entry()
    path = project.write_entry(entry)
    print(project.summary(entry))
    print(f"\nSaved {path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
