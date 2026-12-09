import { randomUUID } from "node:crypto";

import cors from "cors";
import express from "express";
import helmet from "helmet";
import type { Logger } from "pino";
import { pinoHttp } from "pino-http";

import { errorHandler, notFound } from "./errors.js";
import type { NotesRepository } from "./notes/repository.js";
import { notesRouter } from "./notes/routes.js";

const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

export type AppDeps = { notes: NotesRepository; logger: Logger; corsOrigins?: string[] };

/** Builds the Express app without listening, so tests can drive it with supertest. */
export function createApp({ notes, logger, corsOrigins = [] }: AppDeps) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1); // behind one reverse proxy / load balancer: real client IP in logs

  app.use(
    pinoHttp({
      logger,
      genReqId: (req, res) => {
        const given = req.headers["x-request-id"];
        const id = typeof given === "string" && SAFE_ID.test(given) ? given : randomUUID();
        res.setHeader("x-request-id", id);
        return id;
      },
      autoLogging: { ignore: (req) => req.url === "/health" || req.url === "/ready" },
    }),
  );
  app.use(helmet());
  if (corsOrigins.length > 0) app.use(cors({ origin: corsOrigins }));
  app.use(express.json({ limit: "64kb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "UP" });
  });
  app.get("/ready", async (_req, res) => {
    try {
      await notes.ping();
      res.json({ status: "UP" });
    } catch {
      res.status(503).json({ status: "DOWN" });
    }
  });
  app.use("/api/notes", notesRouter(notes));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
