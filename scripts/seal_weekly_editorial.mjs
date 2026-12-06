import fs from "node:fs";
import path from "node:path";
import { editorialDigest } from "./lib/editorial_lock.mjs";

const root = process.cwd();
const readJson = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
const args = process.argv.slice(2);
const value = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : ""; };
const reviewMethod = value("--method");
const reviewSummary = value("--summary");
if (!["automated", "human"].includes(reviewMethod) || reviewSummary.trim().length < 40) {
  throw new Error('Use --method automated|human --summary "meaningful review and selection rationale" after completing editorial review.');
}
const edition = readJson("site/data/current-edition.json");
const signals = readJson("site/data/signals.json");
const brief = fs.readFileSync(path.join(root, "site/brief/index.html"), "utf8");
const reviewNotes = `docs/weekly-refresh-notes-${edition.publicationDate}.md`;
if (!fs.existsSync(path.join(root, reviewNotes))) throw new Error(`Editorial review notes are missing: ${reviewNotes}`);
const file = path.join(root, "dashboard/data/editorial-lock.json");
const contentHash = editorialDigest(edition, signals, brief);
const previous = fs.existsSync(file) ? readJson("dashboard/data/editorial-lock.json") : null;
const changedCurrentEdition = previous?.publicationDate === edition.publicationDate && previous.contentHash !== contentHash;
const correction = value("--correction").trim();
const prepublication = args.includes("--prepublication");
if (changedCurrentEdition && !prepublication) {
  const publicRecord = fs.readFileSync(path.join(root, "site/about/index.html"), "utf8");
  if (correction.length < 20 || !publicRecord.includes(correction) || !edition.judgement?.archiveCorrection) {
    throw new Error("Resealing a changed edition requires --correction with a specific entry already present in the public corrections record and a visible archive correction note.");
  }
}
const history = changedCurrentEdition ? [...(previous.history || []), {contentHash: previous.contentHash, reviewedAt: previous.reviewedAt, reviewMethod: previous.reviewMethod, ...(prepublication ? {reason: "pre-publication revision"} : {correction})}] : previous?.publicationDate === edition.publicationDate ? previous.history || [] : [];
fs.writeFileSync(file, `${JSON.stringify({version: 1, publicationDate: edition.publicationDate, reviewMethod, reviewSummary, reviewNotes, contentHash, reviewedAt: new Date().toISOString(), history}, null, 2)}\n`);
console.log(`Editorial lock recorded for ${edition.publicationDate} (${reviewMethod} review).`);
