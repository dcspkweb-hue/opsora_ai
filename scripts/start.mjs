/**
 * `npm start` for every deployment of this repo (Railway). Runs:
 * - the web app (next start), unless the service is WhatsApp-only;
 * - the always-on WhatsApp worker, next to the web app, once WHATSAPP_SECRET is set on the service
 *   (or alone when the Railway service name contains "whatsapp", or WHATSAPP_WORKER=only).
 *
 * The worker uses WHATSAPP_DATABASE_URL when it is set: the database of the website people link their phone on
 * (for example the Vercel site's database), which may differ from this service's own DATABASE_URL.
 * If the worker stops, it is started again; the website never goes down because of it.
 */
import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const service = process.env.RAILWAY_SERVICE_NAME ?? "";
const workerOnly = process.env.WHATSAPP_WORKER === "only" || /whatsapp/i.test(service);
const workerOn = workerOnly || process.env.WHATSAPP_WORKER === "1" || (process.env.WHATSAPP_SECRET ?? "").length >= 32;
const children = new Set();

function run(name, args, env) {
  const child = spawn(process.execPath, args, { stdio: "inherit", env });
  children.add(child);
  child.on("exit", (code, signal) => {
    children.delete(child);
    if (stopping) return;
    if (name === "web") process.exit(code ?? (signal ? 1 : 0));
    // The worker: start it again after a pause. Its database lease stops two from running at once.
    console.log(`[start] WhatsApp worker stopped (${code ?? signal}); starting again in 15s`);
    setTimeout(() => { if (!stopping) startWorker(); }, 15_000);
  });
}

function startWorker() {
  const database = process.env.WHATSAPP_DATABASE_URL || process.env.DATABASE_URL;
  run("worker", ["--conditions=react-server", "--import", "tsx", "scripts/whatsapp-worker.ts"], { ...process.env, DATABASE_URL: database });
}

let stopping = false;
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => {
    stopping = true;
    for (const child of children) child.kill(signal);
    setTimeout(() => process.exit(0), 8000).unref();
  });

console.log(`[start] ${workerOnly ? "WhatsApp worker only" : workerOn ? "web app + WhatsApp worker" : "web app"}${service ? ` (service "${service}")` : ""}`);
if (!workerOnly) run("web", [require.resolve("next/dist/bin/next"), "start", ...process.argv.slice(2)], process.env);
if (workerOn) startWorker();
