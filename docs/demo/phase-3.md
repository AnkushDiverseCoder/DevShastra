# Phase 3 demo: SQL, REST and local runs

Start the API and the web app (see the README). About 10 minutes.

## 1. SQL in the browser (3 min)

1. Open http://localhost:3000/learn/database/basic/problems/fix-the-ticket-filter.
2. Press **Run**. The first run loads PostgreSQL in the browser (a few seconds, once). The result shows as a table.
3. Type a typo such as `SELEC` and run: the error reads like `psql`, with the position.
4. Fix both bugs: `assignee IS NULL` instead of `= NULL`, and parentheses so `status = 'open'` applies to both cases. Press **Submit**. Every test passes.
5. Open http://localhost:3000/learn/database/intermediate/problems/restock. This is a script problem: your statements change the tables, then a check query reads them.
6. Submit a plain `INSERT … ON CONFLICT DO UPDATE` over the deliveries. It fails with "ON CONFLICT DO UPDATE command cannot affect row a second time", because a delivery lists the same SKU twice. Sum per SKU first, then upsert: accepted.

## 2. Database Intermediate level (1 min)

1. Open http://localhost:3000/learn/database/intermediate.
2. Seven lessons (subqueries, CTEs and recursion, window functions, junction tables, upserts, views, keys and normalisation), three practice sets and the mistakes page.

## 3. REST sandbox (3 min)

1. Open http://localhost:3000/learn/backend/intermediate/problems/count-active-users. **About the API** explains the mock API; the example shows its data as JSON.
2. The starter counts the first page only. Submit it: wrong answer.
3. Follow `next` until it is `null`, count the active users, and submit: accepted.
4. Open **Flaky readings**. A loop with no retry fails with "page.data is not iterable" when the API answers 429 or 503. Retry those statuses: accepted.
5. Open **Task owners** and switch to **Python**. Fetching each owner once per task hits the request limit on the big tests (runtime error: "Too many requests: this API allows 100 per run."). Cache the owners in a dict: accepted.

## 4. Java or C++ on your computer (2 min)

1. Open http://localhost:3000/learn/dsa/basic/problems/pair-sum-count and scroll to **Java or C++ on your computer**.
2. **Download the local runner**, unzip it, and put the reference solution into `Main.java`.
3. Run `bash run.sh java`. It compiles, runs the 14 tests, checks the examples and prints a table, then a `DEVSHASTRA1:` line.
4. Paste that line into **Result line** and press **Submit local run**: accepted, with the time of each test. The solution section unlocks.
5. Paste `hello` instead: "Paste the whole line that starts with DEVSHASTRA1:". A line from another problem says so too.

## 5. Submit limits (30 s)

Submit 31 times within 5 minutes (or send 31 POSTs to `/api/tracks/dsa/basic/problems/pair-sum-count/check`). The 31st answers 429: "You have submitted 30 times in 5 minutes. Try again in 5 minutes." The page shows the message as is.

Keyboard only: Tab reaches the download link, the result line and **Submit local run** in order; results are announced through a live region.
