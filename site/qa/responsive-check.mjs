import { spawn } from "node:child_process";
import { createReadStream, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";

const sourceRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const generatedRoot = resolve(sourceRoot, "..", "site-dist");
const pageRoot = existsSync(join(generatedRoot, "index.html")) ? generatedRoot : sourceRoot;
const outDir = process.env.SGS_RESPONSIVE_OUTPUT || join(sourceRoot, "qa", "responsive");
const chromePath = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const liveArgument = process.argv.indexOf("--horizon-origin");
const liveHorizonOrigin = liveArgument === -1 ? null : new URL(process.argv[liveArgument + 1]).origin;

const viewports = [
  { name: "320", width: 320, height: 1200 },
  { name: "390", width: 390, height: 1200 },
  { name: "768", width: 768, height: 1200 },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1440", width: 1440, height: 1200 },
];

const pages = [
  ["home", "index.html"],
  ["brief", "brief/index.html"],
  ["signals", "signals/index.html"],
  ["signals-ai", "signals/ai/index.html"],
  ["signals-resilience", "signals/resilience/index.html"],
  ["signals-third-party", "signals/third-party/index.html"],
  ["signals-market-structure", "signals/market-structure/index.html"],
  ["signals-financial-crime", "signals/financial-crime/index.html"],
  ["signals-cyber", "signals/cyber/index.html"],
  ["signals-technology-failure", "signals/technology-failure/index.html"],
  ["signals-data", "signals/data/index.html"],
  ["regulatory-horizon", "regulatory-horizon/index.html"],
  ["ai-regulatory-horizon", "regulatory-horizon/ai/index.html"],
  ["committee-questions", "committee-questions/index.html"],
  ["deep-dives", "deep-dives/index.html"],
  ["archive", "archive/index.html"],
  ["about", "about/index.html"],
];
const contentTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".xml": "application/xml; charset=utf-8",
};

function wait(ms) {
  return new Promise((resolveWait) => setTimeout(resolveWait, ms));
}

async function waitForPageReady(page) {
  let lastState = null;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const state = await page.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `({
        // Deferred scripts run after parsing, before DOMContentLoaded. Waiting only\n        // for "interactive" can race the public Horizon controller and\n        // report its intentionally hidden filters as broken.\n        ready: document.readyState === "complete",
        styled: document.styleSheets.length > 0,
      })`,
    });
    const value = state.result?.value;
    lastState = value;
    if (value?.ready && value?.styled) return;
    await wait(100);
  }
  throw new Error(`Timed out waiting for generated page styles: ${JSON.stringify(lastState)}`);
}

function requestJson(url) {
  return fetch(url).then((response) => {
    if (!response.ok) throw new Error(`${url} returned ${response.status}`);
    return response.json();
  });
}

class Cdp {
  constructor(url) {
    this.nextId = 1;
    this.pending = new Map();
    this.socket = new WebSocket(url);
    this.socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.id && this.pending.has(message.id)) {
        const { resolve: finish, reject } = this.pending.get(message.id);
        this.pending.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else finish(message.result || {});
      }
    });
  }

  ready() {
    return new Promise((resolveReady, reject) => {
      this.socket.addEventListener("open", resolveReady, { once: true });
      this.socket.addEventListener("error", reject, { once: true });
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    const payload = JSON.stringify({ id, method, params });
    const promise = new Promise((resolveSend, reject) => {
      this.pending.set(id, { resolve: resolveSend, reject });
    });
    this.socket.send(payload);
    return promise;
  }

  close() {
    this.socket.close();
  }
}

async function launchChrome() {
  const userDataDir = join(tmpdir(), `sgs-responsive-chrome-${Date.now()}`);
  mkdirSync(userDataDir, { recursive: true });
  const chrome = spawn(chromePath, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--remote-debugging-port=0",
    `--user-data-dir=${userDataDir}`,
    "about:blank",
  ]);

  let stderr = "";
  const endpoint = await new Promise((resolveEndpoint, reject) => {
    const timer = setTimeout(() => reject(new Error("Timed out waiting for Chrome DevTools endpoint")), 15000);
    chrome.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolveEndpoint(match[1]);
      }
    });
    chrome.on("error", reject);
    chrome.on("exit", (code) => {
      if (code !== null && code !== 0) reject(new Error(`Chrome exited early with ${code}`));
    });
  });

  return { chrome, endpoint };
}

async function startPreviewServer() {
  const server = createServer((request, response) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(request.url || "/", "http://127.0.0.1").pathname);
    } catch {
      response.writeHead(400).end("Bad request");
      return;
    }
    const relativePath = pathname === "/" ? "index.html" : pathname.slice(1);
    let filePath = resolve(pageRoot, relativePath);
    if (filePath !== pageRoot && !filePath.startsWith(`${pageRoot}${sep}`)) {
      response.writeHead(403).end("Forbidden");
      return;
    }
    if (existsSync(filePath) && statSync(filePath).isDirectory()) filePath = join(filePath, "index.html");
    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      response.writeHead(404).end("Not found");
      return;
    }
    const headers = { "Content-Type": contentTypes[extname(filePath)] || "application/octet-stream" };
    if (pathname.startsWith("/regulatory-horizon/") && extname(filePath) === ".html") {
      // Test the actual public UI with no inline execution allowed. Required UI
      // must not depend on the edge adding a nonce to the style or controller.
      headers["Content-Security-Policy"] = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:";
    }
    response.writeHead(200, headers);
    createReadStream(filePath).pipe(response);
  });
  await new Promise((resolveListen, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      server.removeListener("error", reject);
      resolveListen();
    });
  });
  const address = server.address();
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

async function checkPage(browser, previewOrigin, pageName, relativePath, viewport) {
  const target = await browser.send("Target.createTarget", { url: "about:blank" });
  const info = await requestJson(`http://127.0.0.1:${browser.port}/json/list`);
  const targetInfo = info.find((entry) => entry.id === target.targetId);
  const page = new Cdp(targetInfo.webSocketDebuggerUrl);
  await page.ready();
  await page.send("Page.enable");
  await page.send("Runtime.enable");
  await page.send("Page.addScriptToEvaluateOnNewDocument", {
    source: `
      window.__sgsRuntimeErrors = [];
      addEventListener("error", (event) => window.__sgsRuntimeErrors.push(event.message || "script error"), true);
      addEventListener("securitypolicyviolation", (event) => window.__sgsRuntimeErrors.push("CSP: " + event.violatedDirective + " " + event.blockedURI), true);
    `,
  });
  await page.send("Emulation.setDeviceMetricsOverride", {
    width: viewport.width,
    height: viewport.height,
    deviceScaleFactor: 1,
    mobile: viewport.width < 768,
  });

  const pageUrl = new URL(relativePath, `${previewOrigin}/`).href;
  await page.send("Page.navigate", { url: pageUrl });
  await waitForPageReady(page);
  const metrics = await page.send("Runtime.evaluate", {
    returnByValue: true,
    expression: `(() => {
      const doc = document.documentElement;
      const body = document.body;
      const candidates = [...document.querySelectorAll("body *")].map((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.right <= window.innerWidth + 1 && rect.left >= -1) return null;
        let ancestor = el.parentElement;
        while (ancestor && ancestor !== body) {
          const overflowX = getComputedStyle(ancestor).overflowX;
          if (["auto", "scroll"].includes(overflowX) && ancestor.scrollWidth > ancestor.clientWidth) return null;
          ancestor = ancestor.parentElement;
        }
        return {
          tag: el.tagName,
          cls: el.className && String(el.className).slice(0, 80),
          text: (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 80),
          left: Math.round(rect.left),
          right: Math.round(rect.right),
          width: Math.round(rect.width)
        };
      }).filter(Boolean);
      return {
        innerWidth: window.innerWidth,
        scrollWidth: Math.max(doc.scrollWidth, body ? body.scrollWidth : 0),
        overflowing: candidates.slice(0, 8),
        undersizedNavigationTargets: window.innerWidth < 768
          ? [...document.querySelectorAll(".site-menu summary, .site-menu .site-nav a")]
            .filter((element) => element.getClientRects().length > 0 && (!element.matches("a") || element.closest("details.site-menu")?.open))
            .map((element) => ({
              text: (element.textContent || "").trim().replace(/\s+/g, " "),
              height: Math.round(element.getBoundingClientRect().height),
              width: Math.round(element.getBoundingClientRect().width),
            }))
            .filter((target) => target.width > 0 && target.height < 44)
          : [],
      };
    })()`,
  });

  const interactions = [];
  if (pageName === "regulatory-horizon") {
    const result = await page.send("Runtime.evaluate", {
      awaitPromise: true, returnByValue: true,
      expression: `(async () => {
        const byId = (id) => document.getElementById(id);
        const filters = byId("horizon-filters");
        for (let i = 0; i < 40 && (!filters || filters.hidden || filters.disabled); i++) await new Promise(r => setTimeout(r, 100));
        if (!filters || filters.hidden || filters.disabled) {
          const resource = performance.getEntriesByType("resource").find(entry => entry.name.endsWith("/horizon-ui.js"));
          return ["Horizon filters did not initialise: " + JSON.stringify({
            url: location.href,
            readyState: document.readyState,
            dataPresent: !!byId("horizon-preview-data"),
            controller: document.querySelector('script[src$="/horizon-ui.js"]')?.src || null,
            controllerResource: resource ? { duration: resource.duration, responseStatus: resource.responseStatus, transferSize: resource.transferSize } : null,
            filtersPresent: !!filters,
            filtersHidden: filters?.hidden ?? null,
            filtersDisabled: filters?.disabled ?? null,
            runtimeErrors: window.__sgsRuntimeErrors || [],
          })];
        }
        const problems = [];
        if (getComputedStyle(document.querySelector(".horizon-public-hero")).display !== "grid") problems.push("Horizon stylesheet did not apply");
        if (!/Rolling counts as at.*UTC/.test(byId("horizon-reference").textContent)) problems.push("Rolling date is not visible");
        const rows = [...document.querySelectorAll("#full-horizon-rows tr[data-deadline]")];
        const count = () => rows.filter(row => !row.hidden).length;
        const set = (control, value) => { control.value = value; control.dispatchEvent(new Event("change", { bubbles: true })); };
        const allCount = count();
        const windowFilter = byId("window-filter");
        const authority = byId("authority-filter");
        const stage = byId("stage-filter");
        if (!allCount || authority.options.length < 2 || stage.options.length < 2) problems.push("Horizon options or source rows missing");
        set(windowFilter, "30");
        if (count() !== Number(byId("horizon-count-30").textContent)) problems.push("30-day results do not match the rolling overview");
        set(windowFilter, "all");
        if (count() !== allCount) problems.push("All windows did not restore the list");
        if (authority.options.length > 1) {
          const selected = authority.options[1].value;
          set(authority, selected);
          if (!count() || rows.some(row => !row.hidden && row.dataset.authority !== selected)) problems.push("Authority filter did not narrow the results");
          set(authority, "all");
        }
        if (stage.options.length > 1) {
          const selected = stage.options[1].value;
          set(stage, selected);
          if (!count() || rows.some(row => !row.hidden && row.dataset.stage !== selected)) problems.push("Stage filter did not narrow the results");
          set(stage, "all");
        }
        return problems;
      })()`,
    });
    interactions.push(...(result.result?.value || ["Browser could not verify the Horizon filters"]));
  }
  if (pageName === "ai-regulatory-horizon") {
    const result = await page.send("Runtime.evaluate", {
      returnByValue: true,
      expression: `(() => {
        const select = document.querySelector("#jurisdiction");
        const summary = document.querySelector("#summary");
        const cards = [...document.querySelectorAll("article[data-region]")];
        const groups = [...document.querySelectorAll("[data-tracker-group]")];
        const problems = [];
        if (!select || !summary || cards.length < 5 || groups.length !== 3) return ["AI tracker controls or rows missing"];
        if (getComputedStyle(cards[0]).display !== "grid") problems.push("AI tracker stylesheet did not apply");
        const strapline = document.querySelector(".ai-horizon-hero p");
        const luminance = (color) => {
          const rgb = (color.match(/[0-9]+(?:[.][0-9]+)?/g) || []).slice(0, 3).map(x => Number(x) / 255);
          const linear = rgb.map(x => x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4);
          return .2126 * linear[0] + .7152 * linear[1] + .0722 * linear[2];
        };
        if (!strapline) problems.push("AI tracker summary is missing");
        else {
          const fg = luminance(getComputedStyle(strapline).color);
          const bg = luminance(getComputedStyle(strapline.closest(".ai-horizon-hero")).backgroundColor);
          if (!((Math.max(fg, bg) + .05) / (Math.min(fg, bg) + .05) >= 4.5)) problems.push("AI tracker summary does not meet 4.5:1 contrast");
        }
        function check(value) {
          select.value = value;
          select.dispatchEvent(new Event("change", { bubbles: true }));
          const expected = cards.filter(card => value === "all" || card.dataset.region === value);
          if (cards.some(card => card.hidden === expected.includes(card))) problems.push("Wrong cards for " + value);
          if (!summary.textContent.startsWith(String(expected.length) + " ")) problems.push("Wrong result count for " + value);
          if (groups.some(group => group.hidden === expected.some(card => group.contains(card)))) problems.push("Wrong time groups for " + value);
          if (expected.some(card => !card.querySelector('time[datetime]') || !card.querySelector('a[href^="https://"]'))) problems.push("Missing date or source link for " + value);
        }
        for (const option of select.options) if (option.value !== "all") check(option.value);
        check("all");
        return problems;
      })()`,
    });
    interactions.push(...(result.result?.value || ["Browser could not verify the AI tracker filters"]));
  }
  if (pageName === "archive") {
    const result = await page.send("Runtime.evaluate", {
      awaitPromise: true, returnByValue: true,
      expression: `(async () => {
        const search = document.querySelector("#archive-search");
        if (!search || search.hidden) return false;
        const form = search.querySelector("form");
        const collection = form.elements.namedItem("collection");
        collection.value = "Weekly Brief";
        const date = document.querySelector("main .meta")?.textContent.match(/[0-9]{4}/)?.[0];
        if (!date || !collection.value) return false;
        form.elements.namedItem("query").value = date;
        form.requestSubmit();
        for (let i = 0; i < 40 && !search.querySelector("li a"); i++) await new Promise(r => setTimeout(r, 100));
        return [...search.querySelectorAll("li a")].length > 0 && [...search.querySelectorAll("li a")].every(a => a.pathname.startsWith("/brief/"));
      })()`,
    });
    if (!result.result?.value) interactions.push("Archive failed to return matching dated Brief links");
  }
  if (pageName === "committee-questions") {
    const result = await page.send("Runtime.evaluate", {
      returnByValue: true, expression: 'document.querySelectorAll(".committee-current-grid button.reader-copy").length',
    });
    if (result.result?.value !== 3) interactions.push("Committee Questions must make all three current questions copyable");
  }
  if (pageName === "home" && viewport.name === "1366x768") {
    const result = await page.send("Runtime.evaluate", {
      returnByValue: true, expression: `(() => {
        const buttons = document.querySelector(".hero .button-row")?.getBoundingClientRect();
        const strip = document.querySelector(".hero-metrics")?.getBoundingClientRect();
        return !!buttons && !!strip && buttons.bottom <= innerHeight && buttons.bottom <= strip.top + 1;
      })()`,
    });
    if (!result.result?.value) interactions.push("Compact homepage actions must sit above the fold and above the edition strip");
  }
  const screenshot = await page.send("Page.captureScreenshot", { format: "png" });
  const screenshotPath = join(outDir, `${pageName}-${viewport.name}.png`);
  writeFileSync(screenshotPath, Buffer.from(screenshot.data, "base64"));
  await page.close();
  await browser.send("Target.closeTarget", { targetId: target.targetId });
  const value = metrics.result?.value || {
    innerWidth: viewport.width,
    scrollWidth: viewport.width,
    overflowing: [],
    metricWarning: "Runtime metrics unavailable",
  };
  return {
    page: pageName,
    viewport: viewport.name,
    screenshot: screenshotPath.replace(`${sourceRoot}/`, ""),
    ...value,
    interactions,
  };
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const { chrome, endpoint } = await launchChrome();
  const preview = await startPreviewServer();
  const port = Number(new URL(endpoint).port);
  const browser = new Cdp(endpoint);
  browser.port = port;
  await browser.ready();

  const results = [];
  try {
    const selectedPages = liveHorizonOrigin ? [["regulatory-horizon", "regulatory-horizon/"]] : pages;
    const selectedViewports = liveHorizonOrigin ? viewports.filter(({ name }) => ["390", "1366x768"].includes(name)) : viewports;
    for (const [pageName, relativePath] of selectedPages) {
      for (const viewport of selectedViewports) {
        results.push(await checkPage(browser, liveHorizonOrigin || preview.origin, pageName, relativePath, viewport));
      }
    }
  } finally {
    browser.close();
    chrome.kill();
    preview.server.close();
  }

  const reportPath = join(outDir, liveHorizonOrigin ? "horizon-production-report.json" : "responsive-report.json");
  writeFileSync(reportPath, `${JSON.stringify(results, null, 2)}\n`);
  const failures = results.filter((result) => (
    result.scrollWidth > result.innerWidth + 1 ||
    (result.overflowing || []).length ||
    (result.interactions || []).length ||
    (result.undersizedNavigationTargets || []).length
  ));
  console.log(JSON.stringify({
    pages: new Set(results.map((result) => result.page)).size,
    captures: results.length,
    failures: failures.length,
    report: reportPath.replace(`${sourceRoot}/`, ""),
  }, null, 2));
  if (failures.length) {
    console.log(JSON.stringify(failures.slice(0, 10), null, 2));
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
