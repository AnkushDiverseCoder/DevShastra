import { pino } from "pino";

import { createApp } from "./app.js";
import { createPool } from "./db.js";
import { loadEnv } from "./env.js";
import { pgNotesRepository } from "./notes/repository.js";

const env = loadEnv();
const logger = pino({
  level: env.LOG_LEVEL,
  // Never write credentials to logs.
  redact: ["req.headers.authorization", "req.headers.cookie", 'res.headers["set-cookie"]'],
});
const pool = createPool(env.DATABASE_URL, env.DATABASE_POOL_SIZE);
pool.on("error", (err) => logger.error({ err }, "idle database client error"));

const app = createApp({ notes: pgNotesRepository(pool), logger, corsOrigins: env.CORS_ORIGINS });
const server = app.listen(env.PORT, () => logger.info(`API listening on :${env.PORT}`));
server.keepAliveTimeout = 65_000; // longer than common load balancer idle timeouts (60 s)

/** On SIGTERM (deploys, scaling down): stop accepting, finish in-flight requests, close the pool. */
let stopping = false;
function shutdown(signal: string) {
  if (stopping) return;
  stopping = true;
  logger.info(`${signal} received, shutting down`);
  const force = setTimeout(() => {
    logger.error("forced shutdown after 10 s");
    process.exit(1);
  }, 10_000);
  force.unref();
  server.close(async () => {
    await pool.end();
    logger.info("bye");
    process.exit(0);
  });
  server.closeIdleConnections();
}
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
