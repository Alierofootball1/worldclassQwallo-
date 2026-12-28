# WorldclassQwallo — audited deployment package

## Deployment on the existing Render service

1. Download and extract the ZIP.
2. Replace the existing project files with the contents of this package.
3. Keep the existing Render service and connected production database.
4. Build command: `pip install -r requirements.txt`
5. Start command: `uvicorn app:app --host 0.0.0.0 --port $PORT`
6. Health check path: `/health`

## Important production data safeguards

- Keep the existing `DATABASE_URL`. Do not create a new database if you need the current player, club, application, competition, match and news records.
- Keep the existing `AFA_SECRET_KEY` / authentication secret. Changing it can invalidate existing administrator sessions.
- Keep existing Cloudinary credentials and other environment variables.
- Do not upload a local SQLite database over the production database.
- The ZIP does not contain the production database or uploaded user files.
- Use the Admin Portal's full JSON backup before replacing the deployed project.

## Active application files

- `app.py` — FastAPI backend, database models, API routes, static mounts and homepage route.
- `pdf_cards.py` — imported by `app.py` to generate AFA player ID cards.
- `static/index.html` — homepage served by the `/` route.
- `static/app.js` — primary navigation, directory, news, authentication and public UI logic.
- `static/matchcenter.js` — public competitions, fixtures, live scores and standings.
- `static/adminhub.js` — applications and Match Centre administration.
- `static/register-page.js` — public registration workflow.
- `static/style.css` and `static/matchcenter.css` — active stylesheets.
- `static/afa_logo.png`, `static/wq_logo.png`, `static/hero_players.jpg` — active image assets.

## Changes in this audited package

- Removed unused root-level copies of frontend files. FastAPI serves the `static/` versions; the root copies were not referenced by the running app.
- Kept one authoritative copy of each active frontend file under `static/`.
- Made the Match Centre the public competition/fixture/standings interface.
- Added safe, one-time migration of legacy `competitions` and `matches` records into the Match Centre tables. Legacy source records are retained. The migration is marked as complete to prevent deleted Match Centre records from being re-imported.
- Added support for League, Group Stage, Knockout, and Group Stage + Knockout competition formats.
- Added registered-player name suggestions for goalscorers and assist providers. The backend validates every submitted name against the selected club's registered players.
- Goal and assist totals are recorded only when a match is saved as Full-time. Updating a result replaces that match's totals; changing it away from Full-time clears them; deleting the match removes its totals. No appearances, cards, clean sheets or other statistics are automatically recorded.
- Public player leaderboards now read from match-linked automatic goal/assist records. The old manual-stat endpoint was removed; any old manual-stat table is retained and included in backup exports if it exists.
- Fixed a duplicate Match Centre fixture selector event listener.
- Fixed public News rendering to display article content safely using text nodes and to show loading errors instead of silently hiding them.
- Removed the broken Home News Preview reference to a missing HTML element.
- Updated the admin navigation to direct fixture and competition work to the Match Centre editor. The older match editor is hidden; its database tables and backend records are retained for compatibility.
- Expanded the administrator JSON backup to include Match Centre competitions, matches, automatic player statistics, both news stores, and registration applications.

## Competition and news data notes

The original database contains two generations of competition/match data and two news stores. The active public News page uses `/api/public/news` and the `news_posts` table. The `wq_news` store and its endpoints are retained because existing data may be present. The active public Match Centre uses `wq_competitions` and `wq_matches`; old `competitions` and `matches` records are imported once and retained in their original tables.

The migration runs when the Match Centre is first requested after deployment. Review the Match Centre after deployment to confirm the legacy records appear as expected. Since the live production database is not included in this ZIP, the actual production record counts cannot be verified offline.

## Final checks performed on the package

- Python syntax compilation: passed.
- JavaScript syntax checks for active static scripts: passed.
- Local FastAPI smoke tests for `/health`, `/`, public clubs, public players, public news, Match Centre and player-stat leaderboards: passed.
- Local SQLite test of legacy competition/match migration: passed and confirmed idempotent.
- Local SQLite test of match-linked goal/assist aggregation: passed.
- Production Render deployment, live database contents, external image storage and real administrator permissions still require verification after upload.
