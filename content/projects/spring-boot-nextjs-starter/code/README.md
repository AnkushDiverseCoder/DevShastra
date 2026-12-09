# Spring Boot + PostgreSQL + Next.js starter

From [DevShastra](https://github.com/AnkushDiverseCoder/DevShastra). MIT licence.

```bash
cp .env.example .env          # then set DATABASE_PASSWORD
docker compose up --build     # http://localhost:3000
```

Without Docker: start PostgreSQL, then `cd backend && sh mvnw spring-boot:run` and `cd frontend && npm install && npm run dev`.
See the full guide on DevShastra (Starter templates → Spring Boot + PostgreSQL + Next.js).
