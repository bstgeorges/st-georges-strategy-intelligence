function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function committeeQuestionLinks(question) {
  const routesById = {
    brief: ["/brief/", "Current brief"],
    ai: ["/signals/ai/", "AI signals"],
    cyber: ["/signals/cyber/", "Cyber signals"],
    "third-party": ["/signals/third-party/", "Third-party signals"],
    resilience: ["/signals/resilience/", "Resilience signals"],
    data: ["/signals/data/", "Data signals"],
    "market-structure": ["/signals/market-structure/", "Market structure signals"],
    "financial-crime": ["/signals/financial-crime/", "Financial crime signals"],
    "technology-failure": ["/signals/technology-failure/", "Technology failure signals"],
  };
  const internal = (question.links || [])
    .map((id) => routesById[id])
    .filter(Boolean)
    .map(([href, label]) => `<a href="${href}">${escapeHtml(label)}</a>`)
    .join("");
  const sources = (question.references || []).map((reference) => {
    let url;
    try { url = new URL(reference.url); } catch { throw new Error("Committee reference must use a valid HTTPS URL."); }
    if (url.protocol !== "https:" || !reference.label || url.username || url.password) throw new Error("Committee reference must use a labelled HTTPS URL without credentials.");
    return `<a href="${escapeHtml(url.href)}" rel="noopener noreferrer">${escapeHtml(reference.label)}</a>`;
  }).join("");
  return internal + sources;
}

function currentCommitteeQuestions(editionRecord) {
  const questions = Array.isArray(editionRecord.committeeQuestions)
    ? editionRecord.committeeQuestions.filter((question) => question?.question && question?.why && question?.evidence)
    : [];
  if (questions.length) return questions.slice(0, 3);
  return editionRecord.committeeQuestion?.question ? [editionRecord.committeeQuestion] : [];
}

function currentDeepDive(editionRecord) {
  const deepDive = editionRecord?.deepDive || {};
  return deepDive.title && deepDive.route ? deepDive : null;
}

function weeklyDeepDiveSummary(deepDives, formatDateLong) {
  const records = Array.isArray(deepDives) ? deepDives : [];
  if (!records.length) return "";
  const items = records.map((record) => `<li><a href="${escapeHtml(record.route)}">${escapeHtml(record.title)}</a><span class="meta">${escapeHtml(formatDateLong(record.publishedDate))} / ${escapeHtml(record.readTime || "Long read")}</span><p>${escapeHtml(record.dek)}</p><p class="deep-dive-key-thesis"><strong>Key thesis:</strong> ${escapeHtml(record.keyThesis || "")}</p></li>`).join("");
  return `<!-- home-current-deep-dives:start --><section class="home-current-deep-dives" aria-label="Deep Dives published this week">
            <p class="eyebrow">Deep Dive${records.length === 1 ? "" : "s"} published this week</p>
            <ul class="home-current-deep-dive-list">${items}</ul>
          </section><!-- home-current-deep-dives:end -->`;
}

/**
 * Render the shared current-edition record onto the two public entry surfaces.
 * File I/O remains in the publisher; this module owns only the editorial markup.
 */
export function renderCurrentEditionSurfaces({
  editionRecord,
  horizonData,
  homeHtml,
  committeeHtml,
  formatDateLong,
  deepDivesThisWeek,
  replaceElementContent,
}) {
  if (!editionRecord) return { homeHtml, committeeHtml };
  const questions = currentCommitteeQuestions(editionRecord);
  const question = questions[0] || editionRecord.committeeQuestion || {};
  const deepDive = currentDeepDive(editionRecord);
  let renderedHome = homeHtml;
  let renderedCommittee = committeeHtml;

  if (renderedHome) {
    const lead = editionRecord.topSignals?.[0] || {};
    const heroJudgement = editionRecord.judgement?.title || editionRecord.mainJudgement || editionRecord.title;
    const heroAction = editionRecord.judgement?.implication;
    const weeklyDeepDives = weeklyDeepDiveSummary(deepDivesThisWeek, formatDateLong);
    const deepDiveFeature = deepDive && !deepDivesThisWeek.some((record) => record.route === deepDive.route)
      ? `<a class="home-deep-dive" href="${escapeHtml(deepDive.route)}"><div><p class="meta">Deep Dive / ${escapeHtml(deepDive.readTime || "Long read")}</p><h3>${escapeHtml(deepDive.title)}</h3><p>${escapeHtml(deepDive.dek || "A considered look at the issue beneath this week’s judgement.")}</p></div><span aria-hidden="true">Read the analysis →</span></a>`
      : "";
    const bridge = `<!-- home-current:start -->
        <section class="band home-current" aria-label="This edition at a glance">
          <div class="section-heading">
            <div><p class="eyebrow">This edition</p><h2>Start with the judgement.</h2></div>
            <p>The front door is deliberately brief. The full evidence lives in the Weekly Brief, the practical challenge in Committee Questions, and the source trail in Signals.</p>
          </div>
          <div class="grid-3 home-current-grid">
            <a class="brief-card" href="/brief/"><p class="meta">Lead signal / ${escapeHtml(lead.label || "Current edition")}</p><h3>${escapeHtml(lead.title || "Read the full weekly brief")}</h3><p>${escapeHtml(lead.why || "Open the complete five-minute brief with the sources and evidence requests behind this week's call.")}</p></a>
            <a class="brief-card" href="/committee-questions/"><p class="meta">This week’s question</p><h3>${escapeHtml(question.question || "Turn the judgement into challenge")}</h3><p>${escapeHtml(question.evidence || "Use the current question and the evergreen library to ask for evidence rather than reassurance.")}</p></a>
            <a class="brief-card" href="/archive/"><p class="meta">Trace the record</p><h3>Read the judgement in context</h3><p>Use the dated brief and topic archives to follow the evidence and how the operating judgement changed.</p></a>
          </div>
          ${weeklyDeepDives}
          ${deepDiveFeature}
          <div class="button-row"><a class="button secondary light" href="/brief/">Read the full brief</a><a class="button secondary light" href="/signals/">Explore the signal library</a></div>
        </section>
        <!-- home-current:end -->`;
    if (heroJudgement && heroAction) {
      renderedHome = renderedHome
        .replace(/<h1>[\s\S]*?<\/h1>/, () => `<h1>${escapeHtml(heroJudgement)}</h1>`)
        .replace(/<p class="hero-copy">[\s\S]*?<\/p>/, () => `<p class="hero-copy"><strong>What to do this week:</strong> ${escapeHtml(heroAction)}</p>`);
    }
    renderedHome = renderedHome.replace(/<!-- home-current:start -->[\s\S]*?<!-- home-current:end -->/, () => bridge);
  }

  if (renderedCommittee) {
    const cards = questions.map((item, index) => `<article class="committee-question-card ${index === 0 ? "featured-question" : ""}"><p class="meta">Question ${String(index + 1).padStart(2, "0")} / ${escapeHtml(item.domain || "Current edition")}</p><h3>${escapeHtml(item.question)}</h3><dl><div><dt>Why it matters now</dt><dd>${escapeHtml(item.why)}</dd></div><div><dt>Ask for</dt><dd>${escapeHtml(item.evidence)}</dd></div></dl><div class="source-row">${committeeQuestionLinks(item)}</div></article>`).join("");
    const content = `<div class="section-heading"><div><p class="eyebrow">This week’s questions</p><h2>Three questions to take into the room</h2></div><p>Each week starts with a small set of live, copy-ready challenges. Use one, ask for the evidence, then assign the follow-up.</p></div><div class="committee-current-grid">${cards}</div>`;
    renderedCommittee = replaceElementContent(renderedCommittee, "section", "committee-current-question", content);
  }

  return { homeHtml: renderedHome, committeeHtml: renderedCommittee };
}
