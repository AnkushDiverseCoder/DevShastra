# Next.js full-stack starter (API routes + PostgreSQL)

From [DevShastra](https://github.com/AnkushDiverseCoder/DevShastra). MIT licence.

```bash
cp .env.example .env          # then set DATABASE_PASSWORD
docker compose up --build     # http://localhost:3000
```

Without Docker: put `DATABASE_URL` in `.env.local`, then `npm install && npm run migrate && npm run dev`.
