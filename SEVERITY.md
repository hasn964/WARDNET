# Severity levels

The old "Heat Bar" (1–10 flame scale) was replaced by five cybersecurity severity levels.

| Level | Colour | Hex | Icon |
|---|---|---|---|
| Critical | Dark red | `#7F1D1D` | skull |
| High | Red | `#DC2626` | alert-circle |
| Medium | Orange | `#F97316` | warning |
| Low | Yellow | `#EAB308` | arrow-down-circle |
| Informational | Blue | `#2563EB` | information-circle |

## Backend
- `app/severity.py` is the single definition (`SEVERITIES`, `severity_from_heat`, `severity_of`).
- `reports.severity` (new, nullable) is set by an admin when verifying a report. `severity` is required for `VERIFIED`.
- `official_alerts.threat_level` accepts the same five values (it used to accept LOW/MEDIUM/HIGH/CRITICAL).
- API responses return `severity` for reports (the `heat` field is gone); alerts keep `threat_level`.
- Old data is kept: `reports.heat` stays as a legacy column. `python -m app.init_db` adds the new column,
  backfills it (9–10 → CRITICAL, 7–8 → HIGH, 4–6 → MEDIUM, 1–3 → LOW) and widens the alert constraint.
  Rows that still only have `heat` are mapped on the fly, so display is right even before the migration runs.

## App
- `mobile/src/Severity.js` exports `SEVERITIES`, `severityColor`, `SeverityBadge` and `SeveritySelect` (dropdown).
- Used in the admin verify form and alert form, verified report cards, Search grid/feed, alert pills and official posts.
- Labels live in `i18n.js` under `sev.*` (English and Arabic).

# Post images

Member posts can carry up to 4 pictures (PNG/JPEG/WEBP, 5 MB each, re-encoded without EXIF).
- `POST /api/posts/media/` (multipart: `body`, `images`) creates a post with pictures; the text may be empty if there is at least one picture. `POST /api/posts/` (JSON) still creates text-only posts.
- Posts now include `images: [{id, url}]`; `GET /api/posts/{id}/images/{image_id}/` serves a picture to signed-in users only.
- Deleting a post deletes its picture files. New table `post_images` is created by `python -m app.init_db`.
