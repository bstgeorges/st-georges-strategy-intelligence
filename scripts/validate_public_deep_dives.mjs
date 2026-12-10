import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARTICLES = path.join(ROOT, "site", "deep-dives");
const LIBRARY = path.join(ROOT, "site", "data", "deep-dives.json");

function cleanText(value) {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function validatePublicDeepDiveHtml(html, source = "Deep Dive") {
  const failures = [];
  const metaLabels = Array.from(
    html.matchAll(/<p\b[^>]*class=["'][^"']*\bmeta\b[^"']*["'][^>]*>([\s\S]*?)<\/p>/gi),
    (match) => cleanText(match[1]),
  );
  if (metaLabels.some((label) => /^article record$/i.test(label))) {
    failures.push(`${source} exposes an "Article record" label`);
  }

  for (const match of html.matchAll(/<(h[1-6]|summary)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const label = cleanText(match[2]);
    if (/^revision history(?: and corrections)?$/i.test(label)) {
      failures.push(`${source} exposes a revision-history section`);
      break;
    }
  }

  const editorialOnlyPatterns = [
    ["an internal-only marker", /\b(?:internal|editorial)[ -]only\b/i],
    ["an internal editorial class", /\bclass=["'][^"']*\b(?:internal|editorial)[-_]only\b/i],
    ["an internal editorial data marker", /\bdata-(?:internal|editorial)-only\b/i],
    ["an internal editorial comment", /<!--[\s\S]{0,300}\b(?:internal|editorial)[ -]only\b[\s\S]{0,300}?-->/i],
    ["the internal radar-miss note", /\bwe missed this story too\b/i],
    ["the internal radar-failure section", /\bwhat our own radar missed\b/i],
    ["the internal scan-failure finding", /\bthe radar missed ARTEX reporting\b/i],
    ["the internal horizon-scan coverage note", /\b(?:our )?weekly horizon scan covers material published\b/i],
    ["the internal horizon-scan note", /\b(?:our )?weekly horizon scan overlooked\b/i],
    ["the internal missed-editions finding", /\bnone of those \d+ editions mentioned ARTEX\b/i],
  ];
  for (const [label, pattern] of editorialOnlyPatterns) {
    const match = html.match(pattern);
    if (match) failures.push(`${source} contains ${label}: "${match[0]}"`);
  }

  const ids = new Set();
  for (const match of html.matchAll(/\bid=["']([^"']+)["']/gi)) {
    if (ids.has(match[1])) failures.push(`${source} contains duplicate id "${match[1]}"`);
    ids.add(match[1]);
  }
  for (const match of html.matchAll(/\bhref=["']#([^"']+)["']/gi)) {
    let fragment = match[1];
    try {
      fragment = decodeURIComponent(fragment);
    } catch {
      // Leave malformed escapes intact so they fail the target lookup below.
    }
    if (!ids.has(fragment)) failures.push(`${source} links to missing section "#${match[1]}"`);
  }

  return failures;
}

function main() {
  const library = JSON.parse(fs.readFileSync(LIBRARY, "utf8"));
  const articles = (library.items || []).filter((record) => record?.route && record?.publishedDate);
  const failures = [];

  for (const record of articles) {
    const match = record.route.match(/^\/deep-dives\/([^/]+)\/$/);
    if (!match) {
      failures.push(`Published Deep Dive has an invalid route: ${record.route}`);
      continue;
    }
    const source = path.join(ARTICLES, match[1], "index.html");
    if (!fs.existsSync(source)) {
      failures.push(`Published Deep Dive source is missing: ${record.route}`);
      continue;
    }
    failures.push(...validatePublicDeepDiveHtml(fs.readFileSync(source, "utf8"), record.route));
  }

  if (failures.length) {
    console.error("Public Deep Dive content check failed:");
    for (const failure of failures) console.error(`- ${failure}`);
    process.exit(1);
  }

  console.log(`Public Deep Dive content check passed (${articles.length} published articles).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
