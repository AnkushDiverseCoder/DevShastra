/// <reference lib="webworker" />
import { execJs } from "./js-exec";
import type { RunRequest, WorkerMessage } from "./protocol";

const post = (m: WorkerMessage) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(m);

self.onmessage = async (e: MessageEvent<RunRequest>) => {
  const { id, code, input, lang, rest } = e.data;
  post({ type: "result", id, ...(await execJs(code, input, lang === "typescript", rest === true)) });
};
post({ type: "ready" });
