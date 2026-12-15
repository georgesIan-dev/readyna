# Team C2 Monitoring

Laravel 10 + Vue 3 (Composition API) + Vuetify 3 rebuild of the old Express/Vue "teammonitoringc2" app.
Built the same way as StopCheck v5.

Pages (side menu on desktop, bottom bar on phones). One date in the top bar — ‹ day › / Today — drives every page and is kept in the link (`?date=`):

| Page | Shows | Data from |
|---|---|---|
| Overview | KPI tiles, who needs attention (on leave, or present with no commits), whole team in one list | all three |
| Commits | Everyone ranked by GitLab pushes that day, with a 7-day activity strip | `/gitlab/users/{gitlab_id}/push-events` |
| Tasks | Not started / ongoing / finished per person, search and filters, attendance | `/tasks` + `/hris/logtimes` |
| Attendance | Who is in (time-in, late, WFH), on leave (AWOL, Vacation…) or on a day off | `/hris/logtimes` |
| Tasks / Attendance → Month | Day / Month switch: a whole month per person (finished per day; present, late, absent, WFH per day), month totals | same, one call per day for attendance |
| Member (click anyone) | Year heatmap (click a day to jump to it), streaks, 7/30/90-day activity, that day's tasks and attendance | all three |

Light and dark themes (StopCheck's palette); the choice is remembered per browser.
Each day's data is cached in the page, so moving between pages is instant; the refresh button reloads it.

The browser only talks to this app (`/api/...`); the app calls one data server, `TEAMC2_API_URL`
(default `http://10.169.141.215:4270`), for tasks, GitLab pushes and attendance.
If it can't be reached the page says so — it never shows made-up numbers.

## Install

```bash
composer install --no-dev --optimize-autoloader
cp .env.example .env
php artisan key:generate
php artisan config:cache
```

Point the web server's document root at `public/` (or try it with `php artisan serve --port=8090`).
No database and no login — it is meant for the internal network only.
`public/build` is committed, so Node is only needed if you change the Vue code (`npm install && npm run build`).

## Team members

Edit the `members` list in `config/teamc2.php` (name, title, GitLab user ID, employee code), then run
`php artisan config:cache` again. The GitLab ID and employee code are the `gitLabkUserID` and `employeeID`
the data server's `/tasks` lists for the person. Server settings are in `.env` (`TEAMC2_*` keys).

## How the numbers are worked out

- **Commits**: each GitLab push counts as one, like GitLab's own contribution calendar, grouped by day in
  `TEAMC2_TIMEZONE` (default `Asia/Manila`). The server gives 100 pushes per page, newest first; the app reads
  pages until it passes the start of the range (7 days for the team pages, a year for a member's heatmap).
- **Month views**: tasks for a month are one call; "Ongoing" and "Not yet" are the current counts. Attendance is one call per day
  in parallel (a few seconds the first time); past days are cached for 6 hours (`php artisan cache:clear` to drop them).
- **Attendance**: timed in = present. No time-in on a regular day = absent, with the leave type
  (Vacation, AWOL…); for today, "AWOL" is shown as "No time-in yet". No time-in on a rest day or holiday =
  day off. No record = shown as "No record", never guessed.

## Code map

- `app/Services/TeamC2/` — one client per data-server endpoint (push events, tasks, attendance); members' pushes are fetched in parallel with `Http::pool`.
- `app/Http/Controllers/Api/TeamC2Controller.php` — the five `/api` endpoints.
- `resources/js/pages/` — one file per page; shared pieces in `resources/js/components/`.
- `resources/js/stores/day.js` — the chosen date and each day's cached data.
- `resources/js/stats.js` — commit totals and streaks.

## Tests

```bash
php artisan test
```

The data server is faked in `tests/Feature/TeamC2Test.php`; tests never call the real servers.
