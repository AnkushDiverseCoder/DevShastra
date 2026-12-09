# Next.js + Express starter

From [DevShastra](https://github.com/AnkushDiverseCoder/DevShastra). MIT licence.

```bash
cp .env.example .env          # then set DATABASE_PASSWORD
docker compose up --build     # http://localhost:3000
```

Without Docker: start PostgreSQL, then in `api/` put `DATABASE_URL` in `.env` and run `npm install && npm run migrate && npm run dev`; in `web/` run `npm install && npm run dev`.
