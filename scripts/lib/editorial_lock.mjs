import crypto from "node:crypto";

// Lock the reader-facing editorial decisions, rather than unrelated site files.
export function editorialDigest(edition, signals, brief) {
  const start = "<!-- publisher-lock:start:brief-editorial -->";
  const end = "<!-- publisher-lock:end:brief-editorial -->";
  const section = brief.split(start)[1]?.split(end)[0];
  if (!section) throw new Error("The locked Brief editorial section is missing.");
  const topics = new Map((signals.topics || []).map((topic) => [topic.id, topic]));
  const leads = (edition.topSignals || []).map((signal) => topics.get(signal.topic)?.top5?.[0] || null);
  const payload = {edition, leads, briefEditorial: section};
  return crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex");
}

export function validateEditorialLock(lock, edition, signals, brief) {
  const failures = [];
  if (!lock || lock.version !== 1 || lock.publicationDate !== edition.publicationDate) failures.push("Editorial lock is missing or belongs to another edition.");
  if (!lock?.reviewMethod || !lock?.reviewSummary || !lock?.reviewNotes) failures.push("Editorial lock must record the review method, selection summary and supporting notes.");
  if (lock?.contentHash !== editorialDigest(edition, signals, brief)) failures.push("Editorial decisions changed after the recorded review; review and seal them again.");
  return failures;
}
