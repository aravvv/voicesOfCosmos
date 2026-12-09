"""Write the astronaut diary entry that goes with a snapshot.

If OPENAI_API_KEY is set the entry is written by a model (OPENAI_MODEL, default
gpt-4o-mini). Without a key the generator writes the entry itself from a set of
templates filled with the real numbers, so the project runs end to end with no
account and no cost. Either way the entry only mentions values that were
actually fetched.
"""

from __future__ import annotations

import hashlib
import os
from datetime import datetime, timezone
from typing import Any, Dict, List

try:  # optional dependency: the pipeline works without it
    from dotenv import load_dotenv

    load_dotenv()
except ImportError:  # pragma: no cover
    pass


def _time_bucket(now: datetime) -> str:
    hour = now.hour
    if 5 <= hour < 12:
        return "morning watch"
    if 12 <= hour < 17:
        return "afternoon orbit"
    if 17 <= hour < 21:
        return "evening pass"
    return "night shift"


def _pick(options: List[str], seed_text: str) -> str:
    digest = hashlib.sha256(seed_text.encode("utf-8")).hexdigest()
    return options[int(digest[:8], 16) % len(options)]


class AstronautJournalGenerator:
    """Turns a snapshot into a diary entry and a title."""

    def __init__(self, model: str | None = None, api_key: str | None = None) -> None:
        self.model = model or os.getenv("OPENAI_MODEL", "gpt-4o-mini")
        self.api_key = api_key or os.getenv("OPENAI_API_KEY")

    def generate_journal_entry(self, space_data: Dict[str, Any]) -> Dict[str, str]:
        if self.api_key:
            try:
                return self._generate_with_model(space_data)
            except Exception as exc:  # network, quota, bad key: fall back
                print(f"Model call failed ({exc}); writing the entry from the data instead.")
        return self.generate_from_template(space_data)

    # -- model path ---------------------------------------------------------

    def _generate_with_model(self, space_data: Dict[str, Any]) -> Dict[str, str]:
        from openai import OpenAI

        client = OpenAI(api_key=self.api_key)
        response = client.chat.completions.create(
            model=self.model,
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are an astronaut on the International Space Station writing a personal diary entry. "
                        "First person, calm and specific, 120 to 180 words. Use only the numbers and names in the "
                        "prompt, never invent a figure, a crewmate or an event. No headings, no emoji."
                    ),
                },
                {"role": "user", "content": self._context(space_data)},
            ],
            temperature=0.8,
            max_tokens=400,
        )
        text = (response.choices[0].message.content or "").strip()

        title_response = client.chat.completions.create(
            model=self.model,
            messages=[
                {
                    "role": "system",
                    "content": "Give a 3 to 7 word title for this astronaut diary entry. Reply with the title only.",
                },
                {"role": "user", "content": text[:600]},
            ],
            temperature=0.9,
            max_tokens=30,
        )
        title = (title_response.choices[0].message.content or "").strip().strip('"')

        return {
            "title": title,
            "entry": text,
            "generator": f"openai:{self.model}",
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }

    def _context(self, space_data: Dict[str, Any]) -> str:
        iss = space_data.get("iss", {})
        crew = space_data.get("crew", {})
        solar = space_data.get("solar_activity", {})
        names = ", ".join(person["name"] for person in crew.get("people", []) if person.get("name"))

        lines = [
            f"Position: {iss.get('latitude'):.2f} N/S, {iss.get('longitude'):.2f} E/W, over {iss.get('region')}",
            f"Altitude: {iss.get('altitude_km')} km, velocity: {iss.get('velocity_kmh')} km/h",
            f"Light: {'daylight' if iss.get('visibility') == 'daylight' else 'in eclipse'}",
            f"Crew aboard: {crew.get('count')}" + (f" ({names})" if names else ""),
            f"Space weather notices in the last {solar.get('window_days', 2)} days: {solar.get('count')}",
            f"Time on the ground: {_time_bucket(datetime.now())}",
        ]
        return "Snapshot of the station right now:\n" + "\n".join(lines)

    # -- no-key path --------------------------------------------------------

    def generate_from_template(self, space_data: Dict[str, Any]) -> Dict[str, str]:
        iss = space_data.get("iss", {})
        crew = space_data.get("crew", {})
        solar = space_data.get("solar_activity", {})

        region = iss.get("region") or "the open ocean"
        lat = iss.get("latitude") or 0.0
        lon = iss.get("longitude") or 0.0
        altitude = iss.get("altitude_km")
        velocity = iss.get("velocity_kmh")
        visibility = iss.get("visibility")
        crew_count = crew.get("count")
        solar_count = solar.get("count")
        seed = f"{region}-{round(lat, 1)}-{round(lon, 1)}-{visibility}"

        if visibility == "daylight":
            openers = [
                f"We came over {region} on the daylight side and I stopped working to watch it slide past the window.",
                f"The light changed first, then the ground below: {region}, open and quiet under the station.",
                f"Somewhere over {region} the station crossed into day and the cabin went gold for a minute.",
            ]
        elif visibility == "eclipsed":
            openers = [
                f"We are in eclipse again, crossing {region} in the dark, with nothing below but the occasional town.",
                f"Night pass over {region}. The cabin lights are down and the window is the only bright thing in here.",
                f"Eclipse over {region}, and the station is running on the quiet side of its orbit.",
            ]
        else:
            openers = [
                f"We crossed {region} while I was between tasks, and the ground below was the only thing worth looking at.",
                f"Somewhere over {region} the orbit turned and I lost track of which side of the planet we were on.",
                f"We came over {region} on this pass and I watched the coastline go by without writing anything down.",
            ]

        opener = _pick(openers, seed + "-opener")

        position = (
            f"Position on the last check: {abs(lat):.2f} degrees {'north' if lat >= 0 else 'south'}, "
            f"{abs(lon):.2f} degrees {'east' if lon >= 0 else 'west'}"
            + (f", {altitude:.0f} kilometres up" if altitude else "")
            + (f", moving at {velocity:.0f} kilometres an hour" if velocity else "")
            + "."
        )

        crew_line = (
            f"There are {crew_count} people off the planet right now, counting the other station."
            if crew_count
            else "I have not seen the crew list today, but the station feels full."
        )

        if solar_count == 0:
            solar_line = "The Sun has been quiet for the last few days: no space weather notices at all."
        elif solar_count:
            plural = "notice" if solar_count == 1 else "notices"
            solar_line = f"Space weather has been busy: {solar_count} {plural} in the last few days, and we read every one."
        else:
            solar_line = "We have not had the space weather summary yet today."

        closing = _pick(
            [
                "Nothing about this is routine yet. I still catch myself watching the curve of the horizon instead of the checklist.",
                "I wrote the same thing in here last week and I will probably write it again: from up here the planet looks like one place.",
                "Then the next task came up and the moment closed behind me, the way it always does on a good day.",
            ],
            seed + "-closing",
        )

        title = _pick(
            [
                f"Over {region}",
                f"{region}, In Passing",
                f"The View Across {region}",
                f"One Orbit Over {region}",
            ],
            seed + "-title",
        )

        entry = " ".join([opener, position, crew_line, solar_line, closing])

        return {
            "title": title,
            "entry": entry,
            "generator": "template",
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        }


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
        "crew": {"count": 7, "people": []},
        "solar_activity": {"count": 0, "events": []},
    }
    entry = AstronautJournalGenerator(api_key=None).generate_from_template(demo)
    print(entry["title"])
    print()
    print(entry["entry"])
