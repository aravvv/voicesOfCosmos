"""Live space data ingestion for Voices of Cosmos.

Sources (all public, no account needed):
  * Where the ISS at?  https://api.wheretheiss.at/v1/satellites/25544
    ISS position, altitude, velocity and day/night visibility.
  * Open Notify        http://api.open-notify.org/astros.json
    the people currently in space.
  * NASA DONKI         https://api.nasa.gov/DONKI/notifications
    space weather notices for the last few days. DEMO_KEY works for
    light use; set NASA_API_KEY for a personal key.

Every value the generators use comes from one of these calls. When a source
fails, its field is left out and the source name is recorded in ``missing``
instead of being filled with a made-up number, so an entry never claims data
it did not receive.
"""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

import requests

ISS_API_URL = "https://api.wheretheiss.at/v1/satellites/25544"
ISS_POSITION_FALLBACK_URL = "http://api.open-notify.org/iss-now.json"
CREW_API_URL = "http://api.open-notify.org/astros.json"
NASA_NOTIFICATIONS_URL = "https://api.nasa.gov/DONKI/notifications"

# Coarse land boxes, most specific first. Order matters: a point is checked
# against these before the ocean boxes so that land is not reported as water.
_LAND_REGIONS: List[Tuple[str, Tuple[float, float, float, float]]] = [
    # name, (min_lat, max_lat, min_lon, max_lon)
    ("Antarctica", (-90.0, -60.0, -180.0, 180.0)),
    ("Greenland", (59.0, 84.0, -73.0, -12.0)),
    ("Europe", (36.0, 71.0, -10.0, 40.0)),
    ("Africa", (-35.0, 37.0, -18.0, 51.0)),
    ("Australia", (-44.0, -10.0, 113.0, 154.0)),
    ("South America", (-56.0, 13.0, -82.0, -34.0)),
    ("North America", (15.0, 83.0, -168.0, -52.0)),
    ("Asia", (-11.0, 82.0, 26.0, 180.0)),
]

# Ocean boxes, checked in order; the Pacific is the fallback.
_OCEAN_REGIONS: List[Tuple[str, Tuple[float, float, float, float]]] = [
    ("Arctic Ocean", (66.0, 90.0, -180.0, 180.0)),
    ("Southern Ocean", (-90.0, -50.0, -180.0, 180.0)),
    ("Indian Ocean", (-50.0, 30.0, 20.0, 147.0)),
    ("Atlantic Ocean", (-60.0, 66.0, -80.0, 20.0)),
]


def _inside(lat: float, lon: float, box: Tuple[float, float, float, float]) -> bool:
    min_lat, max_lat, min_lon, max_lon = box
    return min_lat <= lat <= max_lat and min_lon <= lon <= max_lon


def region_for_coordinates(lat: float, lon: float) -> str:
    """Name the part of Earth the ISS is over.

    This is a coarse box lookup, not a coastline match: a point a few hundred
    kilometres inland of a border can land in the neighbouring region, and
    seas smaller than an ocean are reported as the ocean around them. It is
    accurate enough to pick a musical mood, which is all it is used for.
    """
    for name, box in _LAND_REGIONS:
        if _inside(lat, lon, box):
            return name
    for name, box in _OCEAN_REGIONS:
        if _inside(lat, lon, box):
            return name
    return "Pacific Ocean"


class SpaceDataError(RuntimeError):
    """Raised when a live source cannot be reached or returns junk."""


class SpaceDataFetcher:
    """Collects one snapshot of the station, its crew and the Sun's mood."""

    def __init__(
        self,
        session: Optional[requests.Session] = None,
        timeout: float = 25.0,
        nasa_api_key: Optional[str] = None,
        attempts: int = 2,
    ) -> None:
        self.session = session or requests.Session()
        self.timeout = timeout
        self.nasa_api_key = nasa_api_key or os.getenv("NASA_API_KEY", "DEMO_KEY")
        self.attempts = max(1, attempts)

    def _get_json(self, url: str, params: Optional[Dict[str, Any]] = None) -> Any:
        last_error: Optional[Exception] = None
        for _ in range(self.attempts):
            try:
                response = self.session.get(url, params=params, timeout=self.timeout)
                response.raise_for_status()
                return response.json()
            except (requests.RequestException, ValueError) as exc:
                last_error = exc
        raise SpaceDataError(f"{url} did not answer: {last_error}")

    def get_iss(self) -> Dict[str, Any]:
        """Position of the ISS, with altitude and velocity when available."""
        try:
            return self._iss_from_wheretheiss()
        except (requests.RequestException, SpaceDataError, ValueError):
            # Where the ISS at? is slow often enough to be worth a second path.
            return self._iss_from_open_notify()

    def _iss_from_wheretheiss(self) -> Dict[str, Any]:
        data = self._get_json(ISS_API_URL)
        try:
            lat = float(data["latitude"])
            lon = float(data["longitude"])
        except (KeyError, TypeError, ValueError) as exc:
            raise SpaceDataError(f"ISS response had no usable position: {exc}") from exc

        altitude = data.get("altitude")
        velocity = data.get("velocity")
        footprint = data.get("footprint")
        return {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "altitude_km": round(float(altitude), 2) if altitude is not None else None,
            "velocity_kmh": round(float(velocity), 2) if velocity is not None else None,
            "footprint_km": round(float(footprint), 1) if footprint is not None else None,
            "visibility": data.get("visibility"),
            "timestamp": data.get("timestamp"),
            "region": region_for_coordinates(lat, lon),
            "source": ISS_API_URL,
        }

    def _iss_from_open_notify(self) -> Dict[str, Any]:
        """Position only: this source has no altitude, velocity or light state."""
        data = self._get_json(ISS_POSITION_FALLBACK_URL)
        if data.get("message") != "success":
            raise SpaceDataError("ISS position fallback did not report success")
        position = data.get("iss_position", {})
        lat = float(position["latitude"])
        lon = float(position["longitude"])
        return {
            "latitude": round(lat, 4),
            "longitude": round(lon, 4),
            "altitude_km": None,
            "velocity_kmh": None,
            "footprint_km": None,
            "visibility": None,
            "timestamp": data.get("timestamp"),
            "region": region_for_coordinates(lat, lon),
            "source": ISS_POSITION_FALLBACK_URL,
        }

    def get_crew(self) -> Dict[str, Any]:
        """People currently in space, with the craft they are on."""
        data = self._get_json(CREW_API_URL)
        if data.get("message") != "success":
            raise SpaceDataError("crew response did not report success")
        people = [
            {"name": person.get("name"), "craft": person.get("craft")}
            for person in data.get("people", [])
        ]
        on_station = sum(1 for person in people if (person["craft"] or "").upper() == "ISS")
        return {
            "count": int(data.get("number", len(people))),
            "iss_count": on_station,
            "people": people,
            "source": CREW_API_URL,
        }

    def get_solar_activity(self, days: int = 2) -> Dict[str, Any]:
        """Space weather notices from NASA DONKI for the last ``days`` days."""
        end = datetime.now(timezone.utc).date()
        start = end - timedelta(days=days)
        data = self._get_json(
            NASA_NOTIFICATIONS_URL,
            params={
                "startDate": start.isoformat(),
                "endDate": end.isoformat(),
                "type": "all",
                "api_key": self.nasa_api_key,
            },
        )
        events = []
        for item in data or []:
            body = (item.get("messageBody") or "").strip().splitlines()
            events.append(
                {
                    "type": item.get("messageType"),
                    "issued": item.get("messageIssueTime"),
                    "summary": body[0][:280] if body else "",
                }
            )
        return {
            "window_days": days,
            "count": len(events),
            "events": events,
            "source": NASA_NOTIFICATIONS_URL,
        }

    def get_complete_space_data(self) -> Dict[str, Any]:
        """One snapshot. A failed optional source is recorded, not invented."""
        snapshot: Dict[str, Any] = {
            "fetched_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "missing": [],
        }

        snapshot["iss"] = self.get_iss()
        if not snapshot["iss"].get("altitude_km"):
            snapshot["missing"].append("iss_telemetry")

        try:
            snapshot["crew"] = self.get_crew()
        except Exception:  # optional source: record the gap, keep going
            snapshot["crew"] = {"count": None, "people": []}
            snapshot["missing"].append("crew")

        try:
            snapshot["solar_activity"] = self.get_solar_activity()
        except Exception:  # optional source: record the gap, keep going
            snapshot["solar_activity"] = {"window_days": 2, "count": None, "events": []}
            snapshot["missing"].append("solar_activity")

        return snapshot


if __name__ == "__main__":
    import json

    print(json.dumps(SpaceDataFetcher().get_complete_space_data(), indent=2))
