# Movie Premieres

A static page for upcoming movie premieres and their Apple Invites links. The page uses HTML, CSS, and JavaScript. The build uses Python 3.9 or newer, ImageMagick (magick or convert), and the system time-zone database.

## Maintain the lineup

Add or edit entries in [events.json](events.json), and put each event's artwork in [images](images/).

| Field | Value |
| --- | --- |
| `shortLink` | The jsnj.link address visitors follow from the homepage. |
| `slug` | Stable share path, for example `doomsday`. Keep this when changing a title or date. |
| `title` | The name displayed on the card. |
| `date` | The event date in `YYYY-MM-DD` format. |
| `time` | Optional local showtime in 24-hour `HH:MM` format. The card expires at showtime. A date-only event stays up until midnight at the end of that date. |
| `venue` | Optional venue as it should appear on the card. |
| `image` | The filename in `images/`, using lowercase letters, digits, and hyphens. Portrait artwork works best. |
| `theme` | The card's background and fade color as a six-digit hex color. |
| `themeEnd` | Optional second hex color that creates a left-to-right gradient. The build darkens bright colors to preserve caption contrast. |
| `type` | Optional title style, either `serif` or `plain`. |
| `invite` | The direct HTTPS iCloud invitation URL. Use `null` while waiting for the link. Adding the direct URL enables the individual share page. The homepage card always uses its short link. |

The top-level `timeZone` controls when events expire. The supplied lineup uses `America/Los_Angeles`.

## Build and preview

```sh
python3 build.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [the local preview](http://127.0.0.1:8000/). Rebuild after editing the lineup, page, or artwork. The generated site lives in `dist/`.

The build omits already expired entries and their artwork. The browser reads the date index first and requests event details and artwork only for events that are still upcoming. An open page removes cards as their expiry times pass.

## Publish

Push updates to `main` to build and deploy the generated site through GitHub Actions. The intended Pages custom domain is `movies.jaxsnjohnson.com`.

## Individual movie links

Homepage cards link to the configured shortener addresses. Point each short link to `https://movies.jaxsnjohnson.com/<slug>/`. The build writes a static HTML page and a 1200 × 630 social preview made from the event poster. The page includes the title, date, available venue and a direct Apple link. JavaScript opens Apple after a brief pause. With JavaScript disabled, guests can use the link themselves. Keep the direct Apple URL in the event record to avoid sending visitors around a redirect loop.
