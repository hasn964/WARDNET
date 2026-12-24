# Stay Safe module

Tab **Stay Safe** (`mobile/src/StaySafe/`) is a hub with three features:

- **Security Tips**: static tips (`tipsData.js` + `tips.*` keys in `src/i18n.js`).
- **App Security Guides**: step-by-step guides per app, managed by admins from the app (see below).
- **Permission Checker**: see `PERMISSION_CHECKER.md`.

## App Security Guides

Guides live in PostgreSQL (`app_guides`, `app_guide_steps`) and are served by `app/guides.py`.
No rebuild or deploy is needed to add or change one.

### Add or edit a guide (admins)
1. Log in as an ADMIN, open **Stay Safe > App Security Guides > Manage guides**.
2. **+ New app guide**, or tap an existing one.
3. Enter the app name, then either **Upload image** (PNG/JPEG/WEBP up to 5 MB, stored as a 512 px PNG)
   or paste an `https://` logo link. Pasting a link replaces an uploaded file, and uploading replaces a link.
4. Add steps (title + optional details). Use the arrows to reorder and the bin to remove.
5. **Visible to users** off = hidden from users but kept. **Position in list**: lower numbers first.
6. Save. Users see the change the next time they open the screen.

If a logo is missing or fails to load, users see a placeholder icon.

### First run / existing database
`python -m app.init_db` creates the two new tables and seeds one example guide (Telegram) when none exist.
Run it once after pulling this change.

### API
- Users (login required): `GET /api/guides/`, `GET /api/guides/{id}/`; `GET /api/guides/{id}/logo/` is public.
- Admins: `GET|POST /api/admin/guides/`, `GET|PUT|DELETE /api/admin/guides/{id}/`,
  `POST|DELETE /api/admin/guides/{id}/logo/`. Every change is written to the audit log.

### Tests
`pip install -r requirements-dev.txt` then `python -m pytest tests` (uses a temporary SQLite database).

### Notes
- Uploaded logos are saved in `private_uploads/guide_logos/` on the server disk (the folder name is historical;
  the logo route is public on purpose). If you move to S3/R2, only `save_logo` / `delete_logo` in `app/files.py`
  and the logo route in `app/guides.py` need to change.
- The admin screens are English only, like the existing admin dashboard.
