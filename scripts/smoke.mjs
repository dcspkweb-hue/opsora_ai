import assert from "node:assert/strict";
import { once } from "node:events";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const nextCli = path.join(projectRoot, "node_modules", "next", "dist", "bin", "next");

async function getAvailablePort() {
  const server = createServer();
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Could not determine an available local port.");
  }
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return address.port;
}

async function stopServer(child) {
  if (child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, "exit").catch(() => undefined);
  child.kill("SIGTERM");
  let timeout;
  await Promise.race([
    exited,
    new Promise((resolve) => {
      timeout = setTimeout(resolve, 10_000);
    }),
  ]);
  clearTimeout(timeout);
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
}

const port = await getAvailablePort();
const baseUrl = `http://127.0.0.1:${port}`;
const output = [];
const server = spawn(
  process.execPath,
  [nextCli, "dev", "--turbopack", "--hostname", "127.0.0.1", "--port", String(port)],
  {
    cwd: projectRoot,
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  },
);
let startupError;
server.on("error", (error) => {
  startupError = error;
});
for (const stream of [server.stdout, server.stderr]) {
  stream.setEncoding("utf8");
  stream.on("data", (chunk) => {
    output.push(chunk);
    if (output.join("").length > 12_000) output.shift();
  });
}

try {
  const deadline = Date.now() + 90_000;
  let ready = false;
  while (Date.now() < deadline) {
    if (startupError) throw startupError;
    if (server.exitCode !== null) throw new Error(`Next.js exited with code ${server.exitCode}.`);
    try {
      const response = await fetch(`${baseUrl}/login`, { signal: AbortSignal.timeout(2_000) });
      if (response.status === 200) {
        ready = true;
        break;
      }
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  assert.ok(ready, "Next.js did not serve /login within 90 seconds.");

  // "/" is the public landing page; its Login and Get started buttons lead to the auth screens.
  const rootResponse = await fetch(baseUrl, { redirect: "manual" });
  assert.equal(rootResponse.status, 200, `Expected / to serve the landing page, received ${rootResponse.status}.`);
  const landing = await rootResponse.text();
  assert.match(landing, /href="\/login"/, "Landing page should link to /login.");
  assert.match(landing, /href="\/register"/, "Landing page should link to /register.");

  const dashboardResponse = await fetch(`${baseUrl}/dashboard`, { redirect: "manual" });
  assert.equal(dashboardResponse.status, 307, "Unauthenticated dashboard access should redirect.");
  const loginUrl = new URL(dashboardResponse.headers.get("location"), baseUrl);
  assert.equal(loginUrl.pathname, "/login");
  assert.equal(loginUrl.searchParams.get("next"), "/dashboard");

  const loginResponse = await fetch(`${baseUrl}/login`);
  assert.equal(loginResponse.status, 200);
  assert.match(loginResponse.headers.get("content-type") ?? "", /text\/html/);
  assert.match(await loginResponse.text(), /Email address/);
  console.log("Smoke test passed: landing page, protected dashboard, and login page.");
} catch (error) {
  console.error("Smoke test failed:", error);
  if (output.length) console.error(output.join(""));
  process.exitCode = 1;
} finally {
  await stopServer(server);
}
