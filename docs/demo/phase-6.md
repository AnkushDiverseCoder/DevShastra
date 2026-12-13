# Demo: Phase 6 (Ship)

Run a production build (`cd web && npm run build`, then the standalone server): the service worker only runs there.

## Install and offline

1. Open `/learn/cloud/advanced` in Chrome. The address bar offers **Install DevShastra**; the installed app opens on `/learn`.
2. Click **Save this level for offline**. The status line counts up and ends with "Saved 16 pages".
3. Turn the network off (DevTools → Network → Offline, or stop the web server).
4. Open a lesson of that level: it loads. Open **Practice → Lambda**, answer a question: it is checked and explained with no network.
5. Click the breadcrumb back to the level: navigation still works.
6. Open `/git`, which was never opened: the **You're offline** page lists the saved pages.

## Admin: tracks and review

1. Sign in at `/admin`, open **Tracks & review**.
2. **Validate the folder** reports the counts (15 tracks, about 1,000 practice items) or lists every problem.
3. **Reload tracks and mocks** reloads `content/` without restarting the API.
4. The table shows, per track and level, how many items still need review. **Review queue** on Cloud Training lists each one with *Open on the site* and *Source* links; filter by level.

## Export

1. Signed in, take a mock test and submit it.
2. On `/me`, **Export JSON** now contains `mockAttempts` with the answers, and **Mock tests CSV** downloads one row per attempt.
3. As a guest, **Export this device's progress** includes `mockReviews`.

## Checks

- Accessibility: axe on one page of every type, light and dark themes: 0 violations. Keyboard: Tab through `/admin/tracks` (every button is reachable and announces its track) and through a level page to **Save this level for offline**.
- Security: `curl -s -o /dev/null -w "%{http_code}" -X POST -H 'Content-Type: application/json' --data-binary @<3 MB file> http://localhost:3000/api/learn/mocks/x/grade` answers 413. `curl -sI http://localhost:3000/` shows the CSP, Permissions-Policy, COOP and HSTS headers.
