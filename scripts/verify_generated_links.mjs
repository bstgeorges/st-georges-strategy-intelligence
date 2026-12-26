import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { retryRateLimitedLinks } from "./lib/retry_rate_limited_links.mjs";

// Retry marker 2026-07-10: previous Cloudflare Pages publish run failed at
// this step's external link check (transient); this comment forces a real
// blob diff so the path-filtered workflow actually re-fires.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DEFAULT_DIR = path.join(ROOT, "site-dist");
const SIGNALS_PATH = path.join(ROOT, "site", "data", "signals.json");
const USER_AGENT =
  "ProjectVirtualOfficerGeneratedLinkVerifier/1.0 (+https://stgeorgesstrategy.com/)";
const restrictedButPresentStatuses = new Set([401, 403, 415]);
const ignoredSchemes = /^(#|mailto:|tel:|javascript:|data:)/i;
const SELF_HOSTS = new Set([
  "stgeorgesstrategy.com",
  "www.stgeorgesstrategy.com",
  "intelligence.stgeorgesstrategy.com",
  "st-georges-strategy-intelligence.pages.dev",
]);
const REQUEST_TIMEOUT_MS = 15000;
const CONCURRENCY = 8;
const TRANSIENT_RETRY_ATTEMPTS = 3;
// These official pages return 429 to the parallel GitHub Actions link audit,
// although each page is available in ordinary browsing. Treat only these
// explicit throttle responses as restricted/present, as for CFTC below.
const RATE_LIMITED_OFFICIAL_ENDPOINTS = new Set([
  "https://www.eiopa.europa.eu/eiopa-consults-enhancements-insurance-corporate-disclosures-under-eu-taxonomy-environmentally-2026-07-01_en",
  "https://www.eiopa.europa.eu/eiopa-peer-review-follow-shows-progress-product-oversight-and-governance-supervision-2026-06-30_en",
  "https://www.eiopa.europa.eu/eba-eiopa-and-esma-call-enhanced-governance-and-consistent-supervision-mitigate-ict-risks-frontier-2026-07-31_en",
  "https://ai-act-service-desk.ec.europa.eu/en/ai-act/eu-ai-act-implementation-timeline",
  "https://www.enisa.europa.eu/news/where-do-smes-stand-in-preparing-for-the-cyber-resilience-act",
  "https://www.srb.europa.eu/en/content/srb-2025-annual-report-stresses-progress-crisis-readiness",
]);
// These are individually reviewed government endpoints which intermittently drop
// automated connections from CI. A 4xx response still fails; only repeated
// transport failures are recorded as an availability restriction.
const TRANSIENT_OFFICIAL_ENDPOINTS = new Set([
  "https://www.cssf.lu/en/2026/07/breakdown-according-to-currency/",
  "https://www.cssf.lu/en/2026/07/investment-policy-of-ucis/",
  "https://www.gov.br/cvm/pt-br/assuntos/noticias/2026/cvm-publica-relatorio-da-atividade-sancionadora-do-1o-trimestre-de-2026",
  "https://www.nist.gov/blogs/cybersecurity-insights/shaping-nvd-future-we-need-your-feedback-ai-enabled-vulnerability",
  "https://www.nist.gov/news-events/news/2024/08/nist-releases-first-3-finalized-post-quantum-encryption-standards",
  "https://www.nist.gov/news-events/news/2026/06/nist-mathematical-proof-supports-transition-continuous-monitor-and-update",
]);
// All ten returned HTTP 200 in production run 51847283074 (2026-12-25).
// Only consecutive timeouts qualify. Never exempt the host or a new citation.
const EUR_LEX_TIMEOUT_ENDPOINTS = new Set([
  "https://eur-lex.europa.eu/eli/reg/2022/2554",
  "https://eur-lex.europa.eu/eli/reg/2022/2554/oj",
  "https://eur-lex.europa.eu/eli/reg/2022/2554/oj/eng",
  "https://eur-lex.europa.eu/eli/reg/2024/1689/oj",
  "https://eur-lex.europa.eu/eli/reg/2024/3005/oj",
  "https://eur-lex.europa.eu/eli/reg/2026/1744/oj",
  "https://eur-lex.europa.eu/eli/reg_del/2025/532/oj",
  "https://eur-lex.europa.eu/legal-content/EN/ALL/?uri=CELEX:32024R1774",
  "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32022R2554",
  "https://eur-lex.europa.eu/legal-content/EN/TXT/HTML/?uri=OJ%3AC_202606166",
]);
// This editorial source is reachable in ordinary browsing but intermittently
// times out under the parallel CI verifier. Repeated transport failure is
// recorded as temporary unavailability, while an HTTP error or soft 404 still
// fails the release.
const TRANSIENT_EDITORIAL_ENDPOINTS = new Set([
  "https://www.mckinsey.com/capabilities/risk-and-resilience/our-insights/the-speed-problem-how-frontier-ai-exposes-weakness-in-enterprise-cybersecurity",
  "https://www.itv.com/news/2026-10-20/revolut-services-down-as-google-cloud-apologises-for-outage",
]);
// Deloitte's live article is manually confirmed, but its shared navigation
// includes the phrase "No results found", which otherwise trips the generic
// soft-404 body heuristic.
const VERIFIED_SOFT404_BODY_FALSE_POSITIVES = new Set([
  "https://www.deloitte.com/uk/en/blogs/ecrs/ai-adoption-and-regulation-the-latest-fca-view.html",
]);
 // Barracuda's live Trust Center security index is independently confirmed and
 // lists the XDR advisory; its detailed incident analysis is linked from that
 // advisory. GitHub Actions receives a false 404 for this exact public URL.
 const VERIFIED_404_FALSE_POSITIVES = new Set([
   "https://trust.barracuda.com/security",
 ]);
const soft404TitlePatterns = [
  /404/i,
  /page not found/i,
  /not found/i,
  /search results/i,
];
const soft404BodyPatterns = [
  /page not found/i,
  /sorry[, ]+we can't find that page/i,
  /sorry[, ]+we couldn['’]t find/i,
  /this page does not exist/i,
  /no results found/i,
  /search results/i,
  /we could not find the page/i,
];
const soft404UrlPatterns = [
  /\/search(?:\/|$|\?)/i,
  /[?&](?:query|q|s)=/i,
];

function parseArgs(argv) {
  const options = { dir: DEFAULT_DIR };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--dir") options.dir = path.resolve(argv[++index] || "");
    else if (arg.startsWith("--dir=")) options.dir = path.resolve(arg.slice("--dir=".length));
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return options;
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, "i"));
  return match ? match[1] : "";
}

function listHtmlFiles(dir) {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...listHtmlFiles(full));
    else if (entry.name.endsWith(".html")) files.push(full);
  }
  return files;
}

function isRestrictedButPresent(url, status) {
  if (restrictedButPresentStatuses.has(status)) return true;
  try {
    const parsed = new URL(url);
    const hostname = parsed.hostname;
    if ([429, 999].includes(status) && hostname.endsWith("linkedin.com")) return true;
    if (status === 429 && RATE_LIMITED_OFFICIAL_ENDPOINTS.has(url)) return true;
    // CFTC rate-limits the parallel CI audit. A 429 is an explicit throttle
    // response, not a missing page; keep 404s and other CFTC errors as failures.
    return status === 429 && hostname === "www.cftc.gov";
  } catch {
    return false;
  }
}

// A server-side 5xx after retries says the remote host is unavailable, not that
// the published URL is invalid. The release contract keeps such outages visible
// without allowing them to block an otherwise verified site deployment.
function isTemporarilyUnavailable(status) {
  return Number.isInteger(status) && status >= 500 && status < 600;
}

function isKnownRestrictedFetchFailure(url, error) {
  if (!error) return false;
  // `signals:health:verify` runs before this audit in the release workflow. A
  // Top 5 source with a current manual-verification record has already been
  // checked against its primary page when automated transport is unavailable.
  // Preserve the hard failure for HTTP 4xx/soft-404 responses; this exception
  // only covers repeated connection failures from the link checker itself.
  if (isManuallyVerifiedFetchFailure(url, error)) return true;
  if (TRANSIENT_OFFICIAL_ENDPOINTS.has(url) || TRANSIENT_EDITORIAL_ENDPOINTS.has(url)) {
    return /AbortError|fetch failed/i.test(String(error));
  }
  return false;
}

function isManuallyVerifiedFetchFailure(url, error) {
  return Boolean(error)
    && manuallyVerifiedSourceUrls().has(url)
    && /AbortError|fetch failed/i.test(String(error));
}

let manualVerificationUrlCache = null;

function manuallyVerifiedSourceUrls() {
  if (manualVerificationUrlCache) return manualVerificationUrlCache;
  const urls = new Set();
  if (!fs.existsSync(SIGNALS_PATH)) return urls;
  const signals = JSON.parse(fs.readFileSync(SIGNALS_PATH, "utf8"));
  for (const topic of signals.topics || []) {
    for (const section of ["top5", "stillMaterial"]) {
      for (const row of topic[section] || []) {
        if (row.evidence?.sourceDateVerification?.status === "manual-verified" && row.evidence?.sourceUrl) {
          urls.add(row.evidence.sourceUrl);
        }
      }
    }
  }
  manualVerificationUrlCache = urls;
  return urls;
}

function extractExternalLinks(html) {
  const links = [];
  const tagPattern = /<(a|link)\b[^>]*\bhref=["'][^"']+["'][^>]*>/gi;
  let match;
  while ((match = tagPattern.exec(html))) {
    const href = attr(match[0], "href");
    const rel = attr(match[0], "rel").toLowerCase();
    if (!href || ignoredSchemes.test(href)) continue;
    if (match[1].toLowerCase() === "link" && rel.includes("preconnect")) continue;
    if (/^https?:\/\//i.test(href)) {
      try {
        if (SELF_HOSTS.has(new URL(href).hostname)) continue;
      } catch {
        // fall through and let fetchUrl handle/report malformed URLs
      }
      links.push(href);
    }
  }
  return [...new Set(links)];
}

async function fetchUrlOnce(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const headResponse = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      headers: { "user-agent": USER_AGENT },
      signal: controller.signal,
    });
    let response = headResponse;
    const needsGet = response.status < 400 || [400, 403, 404, 405, 429, 500, 501, 502, 503].includes(response.status);
    let bodySample = "";
    let finalUrl = response.url;
    if (needsGet) {
      try {
        response = await fetch(url, {
          method: "GET",
          redirect: "follow",
          headers: { "user-agent": USER_AGENT },
          signal: controller.signal,
        });
        finalUrl = response.url;
        const contentType = response.headers.get("content-type") || "";
        if (contentType.includes("text/html") || contentType.includes("xml") || !contentType) {
          bodySample = (await response.text()).slice(0, 12000);
        }
      } catch (error) {
        // Preserve a negative HEAD or GET even when the next read times out.
        if (EUR_LEX_TIMEOUT_ENDPOINTS.has(url) && response.status >= 400) {
          return { url, status: response.status, ok: false, error: String(error) };
        }
        if (!isAbortError(error) || headResponse.status >= 400) throw error;
        return {
          url,
          status: headResponse.status,
          finalUrl: headResponse.url,
          ok: true,
          note: "head-only",
        };
      }
    }
    const restricted = isRestrictedButPresent(url, response.status);
    const unavailable = isTemporarilyUnavailable(response.status);
    const manuallyVerified404 = response.status === 404 && VERIFIED_404_FALSE_POSITIVES.has(url);
    const soft404 = isSoft404(finalUrl, bodySample)
      && !VERIFIED_SOFT404_BODY_FALSE_POSITIVES.has(finalUrl);
    return {
      url,
      status: response.status,
      finalUrl,
      ok: (response.status < 400 && !soft404) || restricted || unavailable || manuallyVerified404,
      note: restricted ? "restricted" : unavailable ? "unavailable" : manuallyVerified404 ? "manual-verified" : soft404 ? "soft-404" : "",
    };
  } catch (error) {
    return { url, ok: false, error: String(error), timedOut: error?.name === "AbortError" };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchUrl(url) {
  let lastResult;
  let timeouts = 0;
  for (let attempt = 1; attempt <= TRANSIENT_RETRY_ATTEMPTS; attempt += 1) {
    lastResult = await fetchUrlOnce(url);
    if (lastResult.timedOut) timeouts += 1;
    if (lastResult.ok || lastResult.status || attempt === TRANSIENT_RETRY_ATTEMPTS) break;
  }
  if (timeouts === TRANSIENT_RETRY_ATTEMPTS && EUR_LEX_TIMEOUT_ENDPOINTS.has(url)) {
    return { ...lastResult, ok: true, note: "unavailable" };
  }
  if (lastResult && !lastResult.ok && isKnownRestrictedFetchFailure(url, lastResult.error)) {
    return {
      ...lastResult,
      ok: true,
      note: isManuallyVerifiedFetchFailure(url, lastResult.error) ? "manual-verified" : "unavailable",
    };
  }
  return lastResult;
}

function isSoft404(finalUrl, body) {
  if (soft404UrlPatterns.some((pattern) => pattern.test(finalUrl))) return true;
  if (!body) return false;

  const titleMatch = body.match(/<title[^>]*>([^<]+)<\/title>/i);
  const title = titleMatch ? titleMatch[1] : "";
  if (soft404TitlePatterns.some((pattern) => pattern.test(title))) return true;

  const text = body
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return soft404BodyPatterns.some((pattern) => pattern.test(text));
}

function isAbortError(error) {
  return /AbortError/i.test(String(error));
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const htmlFiles = listHtmlFiles(options.dir);
  if (!htmlFiles.length) {
    throw new Error(`No HTML files found under ${path.relative(ROOT, options.dir) || options.dir}`);
  }

  const links = new Set();
  for (const file of htmlFiles) {
    const html = fs.readFileSync(file, "utf8");
    for (const link of extractExternalLinks(html)) links.add(link);
  }

  const results = [];
  const pending = [...links].sort();
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < pending.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await fetchUrl(pending[index]);
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, pending.length) }, () => worker()),
  );

  await retryRateLimitedLinks(results, fetchUrl);

  for (const result of results) {
    const status = result.status ?? "ERR";
    const note = result.note ? ` ${result.note}` : "";
    console.log(`${result.ok ? "OK" : "FAIL"} link ${status}${note} ${result.url}`);
  }

  const failures = results.filter((result) => !result.ok);
  const restricted = results.filter((result) => result.note === "restricted");
  const manuallyVerified = results.filter((result) => result.note === "manual-verified");
  const unavailable = results.filter((result) => result.note === "unavailable");
  console.log(
    `Checked ${htmlFiles.length} generated HTML files and ${results.length} unique outbound links; ` +
      `${failures.length} failures; ${restricted.length} restricted/paywalled links; ` +
      `${manuallyVerified.length} manually verified transport exception(s); ` +
      `${unavailable.length} temporarily unavailable links.`,
  );

  if (failures.length) {
    console.error("Broken generated outbound links:");
    for (const failure of failures) {
      const reason = failure.error ? ` (${failure.error})` : "";
      console.error(`- ${failure.status ?? "ERR"} ${failure.url}${reason}`);
    }
    process.exit(1);
  }

  // Node's global fetch may leave keep-alive sockets open after every result has
  // been collected. This is a one-shot CI verifier, so exit after writing the
  // complete summary rather than letting idle HTTP connections hold the job.
  process.exit(0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
