#!/usr/bin/env python3
"""Generate the static site and its date index from events.json."""

import hashlib
import json
import re
import shutil
import subprocess
from html import escape
from string import Template
import tempfile
from datetime import date, datetime, time, timedelta
from pathlib import Path
from urllib.parse import urlparse
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent


def encode_json(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def caption_color(color):
    if not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        raise ValueError("theme colors must be six-digit hex colors")
    channels = [int(color[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [
        channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4
        for channel in channels
    ]
    luminance = sum(channel * weight for channel, weight in zip(linear, (0.2126, 0.7152, 0.0722)))
    # Keep at least 4.5:1 contrast against the #e1e1e1 caption text.
    limit = 0.125
    if luminance <= limit:
        return color
    scale = (limit / luminance) ** (1 / 2.4)
    darker = [int(255 * max(0, (channel + 0.055) * scale - 0.055)) for channel in channels]
    return "#" + "".join(f"{channel:02x}" for channel in darker)


def prepare_event(event, zone):
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", event["slug"]):
        raise ValueError("slug must be a lowercase hyphenated name")
    if not re.fullmatch(r"https://jsnj\.link/[A-Za-z0-9_-]+", event["shortLink"]):
        raise ValueError("shortLink must be a jsnj.link short URL")
    day = date.fromisoformat(event["date"])
    showtime = event.get("time")
    if showtime is not None:
        if not re.fullmatch(r"[0-9]{2}:[0-9]{2}", showtime):
            raise ValueError("time must use 24-hour HH:MM")
        starts_at = datetime.combine(day, time.fromisoformat(showtime), zone)
        expires_at = starts_at
    else:
        starts_at = None
        expires_at = datetime.combine(day + timedelta(days=1), time.min, zone)

    if not event["title"].strip():
        raise ValueError("title must not be empty")
    if not re.fullmatch(r"[a-z0-9][a-z0-9-]*\.(webp|png|jpg|jpeg|avif)", event["image"]):
        raise ValueError("image must be a lowercase filename with a supported extension")
    if event.get("type") not in (None, "serif", "plain"):
        raise ValueError("type must be serif or plain when specified")
    if event["invite"] is not None:
        invite = urlparse(event["invite"])
        if invite.scheme != "https" or invite.netloc not in ("www.icloud.com", "icloud.com") or not re.fullmatch(r"/invites/[A-Za-z0-9_-]+/?", invite.path):
            raise ValueError("invite must be a direct HTTPS iCloud invitation URL or null")

    details = {
        **event,
        "theme": caption_color(event["theme"]),
        "themeEnd": caption_color(event.get("themeEnd", event["theme"])),
        "startsAt": starts_at.isoformat() if starts_at else None,
    }
    return day, starts_at, expires_at, details


def write_movie_page(output, template, day, starts_at, expires, event, image):
    page = output / event["slug"]
    page.mkdir()
    date_label = day.strftime("%A, %B %-d, %Y")
    if starts_at:
        date_label += starts_at.strftime(" at %-I:%M %p %Z")
    description = " · ".join(filter(None, [date_label, event.get("venue")]))
    html = template.substitute(
        title=escape(event["title"]), description=escape(description),
        art_version=hashlib.sha256(image.read_bytes()).hexdigest()[:12],
        invite=escape(event["invite"]), image=image.name, expires=expires,
        url=f"https://movies.jaxsnjohnson.com/{page.name}/",
    )
    (page / "index.html").write_text(html, encoding="utf-8")
    # Preserve the complete poster in the center of a landscape social card.
    subprocess.run([
        shutil.which("magick") or "convert", str(image), "-gravity", "center",
        "(", "+clone", "-resize", "1200x630^", "-extent", "1200x630",
        "-blur", "0x22", "-brightness-contrast", "-30x0", ")",
        "+swap", "-resize", "x630", "-composite", "-strip", "-quality", "86",
        str(page / "poster.jpg"),
    ], check=True)


def build():
    source = json.loads((ROOT / "events.json").read_text(encoding="utf-8"))
    template = Template((ROOT / "templates/movie.html").read_text(encoding="utf-8"))
    zone = ZoneInfo(source["timeZone"])
    now = datetime.now(zone)
    upcoming = []
    for event in source["events"]:
        try:
            day, starts_at, expires_at, details = prepare_event(event, zone)
            if expires_at > now:
                image = ROOT / "images" / details["image"]
                if not image.is_file():
                    raise ValueError(f"missing artwork at {image.relative_to(ROOT)}")
                upcoming.append((day, starts_at, expires_at, details, image))
        except (KeyError, TypeError, ValueError) as exc:
            raise SystemExit(f"Invalid event {event.get('title', '(untitled)')!r}: {exc}") from exc

    upcoming.sort(key=lambda event: (event[0], event[1] is None, event[1]))
    with tempfile.TemporaryDirectory(dir=ROOT, prefix=".build-") as temporary:
        output = Path(temporary) / "dist"
        shutil.copytree(ROOT / "site", output)
        (output / "events").mkdir()
        (output / "images").mkdir()

        schedule = []
        for day, starts_at, expires_at, details, image in upcoming:
            expires = int(expires_at.timestamp() * 1000)
            if details["invite"]:
                write_movie_page(output, template, day, starts_at, expires, details, image)
            details["invite"] = details["shortLink"]
            body = encode_json(details)
            event_id = hashlib.sha256(body).hexdigest()[:20]
            (output / "events" / f"{event_id}.json").write_bytes(body)
            shutil.copy2(image, output / "images" / image.name)
            schedule.append({"id": event_id, "expires": expires})
        (output / "schedule.json").write_bytes(encode_json(schedule))

        destination = ROOT / "dist"
        if destination.exists():
            shutil.rmtree(destination)
        output.rename(destination)

    print(f"Built {len(upcoming)} upcoming premieres in dist/.")


if __name__ == "__main__":
    build()
