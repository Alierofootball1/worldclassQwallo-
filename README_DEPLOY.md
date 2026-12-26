# WorldclassQwallo — upgraded deployment package

## Deploy on the existing Render service

1. Replace the existing project files with the contents of this package (keep the same connected database).
2. Build command: `pip install -r requirements.txt`
3. Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`
4. Health check path: `/health`
5. Keep the existing `DATABASE_URL` value if it points to the current production database. A Render PostgreSQL database is recommended; the local SQLite fallback is not persistent across normal Render redeploys unless a persistent disk is configured.

## Required / recommended Render environment variables

- `DATABASE_URL` — existing PostgreSQL connection URL; do not replace it with a new database if you need to preserve current records.
- `AFA_SECRET_KEY` — a long, random secret used to sign admin sessions. Changing it signs out existing admin sessions.
- `SUPERADMIN_PASSWORD` — strong initial super-admin password. If the existing admin user is already present, preserve the existing password process.
- `PUBLIC_SITE_URL` — `https://WorldclassQwallo.onrender.com`
- `CLOUDINARY_URL` — recommended for durable player photos, club logos, coach portraits and payment receipts. Without it, uploads fall back to local storage, which may not persist on Render.

## Main changes

- Fixed the Python indentation error that prevented `app.py` from compiling; corrected the `pdf_cards.py` import filename and made `Request` an explicit top-level import.
- Added a portable contract-expiration migration and made lazily created table IDs work on PostgreSQL and SQLite.
- Rebuilt the mobile layout and top/bottom navigation; added a public registration entry point.
- Public registration now distinguishes players, coaches/team officials, and club owners/representatives. Player and club applications require payment evidence; coach applications are free.
- Admin Applications panel provides direct Approve and Reject actions.
- Competition management distinguishes group-stage competitions from league-table competitions and includes fixture/result creation and editing, group assignment, live/half-time/full-time status and score updates.
- The public match centre renders competition filters, live scores, fixtures/results and the correct group or league tables.
- Removed the Archives/Achievements interface; News remains the editorial section. Existing archive and achievements database columns/tables are retained for compatibility and are not deleted.

## Data safety

No database file is included in this ZIP. No table-drop or database-reset operation was added. Keep the same production `DATABASE_URL` when deploying so existing player, club, match and registration records remain available.
