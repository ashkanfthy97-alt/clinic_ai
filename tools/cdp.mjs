/**
 * Minimal CDP driver for headless Chrome — verifies rendered pages without
 * any external dependency (Node >= 22 global WebSocket).
 *
 * Usage:
 *   node tools/cdp.mjs <url> [--eval "<js>"] [--wait "<selector>"]
 *                      [--w 1440] [--h 900] [--port 9223] [--timeout 30000]
 *
 * Launches a throwaway headless Chrome, loads <url>, waits for the selector
 * (or load), evaluates the JS expression, prints the JSON result, prints any
 * console errors, closes the browser.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const url = args.find((a, i) => i === 0 && !a.startsWith("--"));
function opt(name, dflt) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : dflt;
}
const evalExpr = opt("--eval", null);
const scriptPath = opt("--script", null);
const waitSelector = opt("--wait", null);
const width = Number(opt("--w", "1440"));
const height = Number(opt("--h", "900"));
const port = Number(opt("--port", "9223"));
const timeoutMs = Number(opt("--timeout", "30000"));

// Hard watchdog: this script must never outlive its budget.
setTimeout(() => {
  console.log("WATCHDOG: forced exit after " + timeoutMs + "ms");
  try { ws?.close(); } catch {}
  try { proc.kill(); } catch {}
  process.exit(1);
}, timeoutMs + 5000);

const CHROME_PATHS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  process.env.LOCALAPPDATA + "/Google/Chrome/Application/chrome.exe",
];
const chrome =
  process.env.CHROME_PATH ?? CHROME_PATHS.find((p) => existsSync(p));
if (!chrome) {
  console.error("Chrome not found");
  process.exit(2);
}

const userDir = mkdtempSync(join(tmpdir(), "cdp-profile-"));
const proc = spawn(
  chrome,
  [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDir}`,
    "--remote-allow-origins=*",
    "--headless=new",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-gpu",
    "--window-size=" + width + "," + height,
    "about:blank",
  ],
  { stdio: "ignore" },
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForPort() {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return;
    } catch {}
    await sleep(150);
  }
  throw new Error("Chrome CDP port never opened");
}

let ws;
let nextId = 1;
const pending = new Map();
const consoleErrors = [];

function send(method, params = {}, sessionId) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

try {
  await waitForPort();

  // One ws connection handling both browser- and page-level messages.
  // Use the full webSocketDebuggerUrl from /json/version — the bare
  // /devtools/browser path gets rejected by recent Chrome builds.
  const ver = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());
  ws = new WebSocket(ver.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
      return;
    }
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      const text = msg.params.args.map((a) => a.value ?? a.description ?? "").join(" ");
      consoleErrors.push(text);
    }
    if (msg.method === "Runtime.exceptionThrown") {
      consoleErrors.push(msg.params.exceptionDetails?.exception?.description ?? "uncaught exception");
    }
  };

  const { targetId } = await send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });

  await send("Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  await send("Page.enable", {}, sessionId);
  await send("Runtime.enable", {}, sessionId);

  const waitLoad = () =>
    new Promise((res) => {
      const handler = (e) => {
        const m = JSON.parse(e.data);
        if (m.method === "Page.loadEventFired" && m.sessionId === sessionId) {
          ws.removeEventListener("message", handler);
          res();
        }
      };
      ws.addEventListener("message", handler);
    });

  const navigate = async (u) => {
    const loaded = waitLoad();
    await send("Page.navigate", { url: u }, sessionId);
    await Promise.race([loaded, sleep(timeoutMs)]);
  };

  await navigate(url);

  if (waitSelector) {
    const deadline = Date.now() + timeoutMs;
    let found = false;
    while (Date.now() < deadline && !found) {
      const r = await send("Runtime.evaluate",
        { expression: `!!document.querySelector(${JSON.stringify(waitSelector)})` },
        sessionId);
      found = r.result.value === true;
      if (!found) await sleep(200);
    }
    if (!found) throw new Error(`selector never appeared: ${waitSelector}`);
  }

  const output = {};
  if (scriptPath) {
    const mod = await import(pathToFileURL(resolve(scriptPath)).href);
    output.script = await mod.default({
      navigate,
      evaljs: async (expression) => {
        const r = await send("Runtime.evaluate",
          { expression, returnByValue: true, awaitPromise: true }, sessionId);
        if (r.exceptionDetails) {
          throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        }
        return r.result.value;
      },
      setViewport: async (w, h) =>
        send("Emulation.setDeviceMetricsOverride",
          { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 }, sessionId),
      clearCookies: async () => {
        await send("Network.enable", {}, sessionId);
        await send("Network.clearBrowserCookies", {}, sessionId);
      },
      setCookie: async (name, value) => {
        await send("Network.enable", {}, sessionId);
        await send("Network.setCookie", {
          name, value, domain: "localhost", path: "/", httpOnly: true,
        }, sessionId);
      },
      sleep,
    });
  } else if (evalExpr) {
    const r = await send("Runtime.evaluate",
      { expression: evalExpr, returnByValue: true, awaitPromise: true }, sessionId);
    if (r.exceptionDetails) {
      output.evalError = r.exceptionDetails.exception?.description ?? r.exceptionDetails.text;
    } else {
      output.value = r.result.value;
    }
  }
  if (consoleErrors.length) output.consoleErrors = consoleErrors;

  const outPath = join(tmpdir(), "cdp-out.json");
  writeFileSync(outPath, JSON.stringify(output, null, 2));
  console.log("OUT: " + outPath);
  console.log(JSON.stringify(output));
  process.exit(0); // exit explicitly — sockets/handles must not keep us alive
} catch (err) {
  console.error("CDP_FAILED: " + (err?.message || (typeof err === "object" ? JSON.stringify(err?.constructor?.name ?? err) : String(err))));
  process.exit(1); // same: no lingering handles
} finally {
  try { await send("Browser.close"); } catch {}
  try { proc.kill(); } catch {}
  try { rmSync(userDir, { recursive: true, force: true }); } catch {}
}
