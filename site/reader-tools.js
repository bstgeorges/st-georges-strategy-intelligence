(() => {
  const words = (value) => value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeZone: "UTC" });
  const readableDate = (date) => dateFormat.format(new Date(date + "T00:00:00Z"));
  const archive = document.querySelector("#archive-search");
  if (archive) {
    const form = archive.querySelector("form");
    const selector = form.elements.namedItem("collection");
    const month = form.elements.namedItem("month");
    const query = form.elements.namedItem("query");
    const status = archive.querySelector("[role=status]");
    const results = archive.querySelector("ul");
    // Keep aliases local to search. The index and excerpts retain published wording.
    const regulators = new Map([
      ["eba", "european banking authority"],
      ["ecb", "european central bank"],
      ["fca", "financial conduct authority"],
      ["fsb", "financial stability board"],
      ["pra", "prudential regulation authority"],
      ["sec", "securities and exchange commission"],
    ]);

    function searchTerms(phrase) {
      for (const [short, name] of regulators) {
        phrase = phrase.replaceAll(new RegExp(`\\b${name}\\b`, "g"), short);
      }
      return [...new Set(phrase.split(" ").filter(Boolean))].map((token) => {
        const name = regulators.get(token);
        // Short tokens and acronyms must stand alone (SEC must not match security).
        const stem = token.replace(/(?:ing|ed|es|s|e)$/, "");
        const prefix = !name && /^[a-z]{4,}$/.test(token);
        const root = prefix && stem.length >= 5 ? stem : token;
        return {
          name,
          matches: (word) => prefix ? word.startsWith(root) : word === token,
        };
      });
    }

    function matchingTerms(text, terms) {
      const tokens = text.split(" ");
      return terms.filter(({ name, matches }) =>
        (name && (` ${text} `).includes(` ${name} `)) || tokens.some(matches));
    }

    function matchingExcerpts(row, terms) {
      const heading = matchingTerms(row.heading, terms);
      const missing = new Set(terms.filter((term) => !heading.includes(term)));
      if (!missing.size) return [];

      // Prefer one signal containing all terms, then cover the remaining terms
      // with separate passages from this edition only.
      const candidates = [];
      for (const [index, text] of row.normalized.entries()) {
        const hits = matchingTerms(text, terms);
        if (hits.length === terms.length) return [row.passages[index]];
        if (hits.some((term) => missing.has(term))) candidates.push({ index, hits });
      }
      candidates.sort((a, b) => b.hits.length - a.hits.length);
      const excerpts = [];
      for (const { index, hits } of candidates) {
        if (!hits.some((term) => missing.has(term))) continue;
        excerpts.push(row.passages[index]);
        for (const term of hits) missing.delete(term);
        if (!missing.size) return excerpts;
      }
      return null;
    }

    let rows;
    let request;
    form.addEventListener("reset", () => {
      request?.abort();
      results.replaceChildren();
      status.textContent = "Filters cleared. Browse all collections below.";
      query.focus();
    });
    archive.hidden = false;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      request?.abort();
      const current = new AbortController();
      request = current;
      results.replaceChildren();
      try {
        const selectedMonth = month.value.trim();
        if (selectedMonth && !/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth)) {
          status.textContent = "Enter the month as YYYY-MM.";
          return;
        }
        if (!rows) {
          submit.setAttribute("aria-busy", "true");
          status.textContent = "Loading the dated index…";
          const response = await fetch("/archive/search-index.json", { signal: current.signal });
          if (!response.ok) throw new Error("Archive index unavailable");
          const data = await response.json();
          if (current.signal.aborted) return;
          rows = data.map((row) => ({
            ...row,
            heading: words([row.title, row.date, readableDate(row.date), row.collection].join(" ")),
            normalized: (row.passages || []).map(words),
          }));
        }
        const phrase = words(query.value);
        const terms = searchTerms(phrase);
        // Preserve precise lookups of a published title or its opening clause.
        const titleSearch = terms.length > 3 && rows.some(({ title }) => words(title.split(":")[0]) === phrase);
        const matches = [];
        for (const result of rows) {
          if (selector.value && result.collection !== selector.value) continue;
          if (selectedMonth && !result.date.startsWith(selectedMonth)) continue;
          if (titleSearch && !words(result.title).includes(phrase)) continue;
          const excerpts = matchingExcerpts(result, terms);
          if (excerpts) matches.push({ result, excerpts });
        }
        // Headline hits first, then single passages, then split evidence.
        matches.sort((a, b) => a.excerpts.length - b.excerpts.length);
        for (const { result, excerpts } of matches) {
          const li = document.createElement("li");
          const link = document.createElement("a");
          const date = document.createElement("time");
          link.href = result.href;
          link.textContent = result.title;
          date.dateTime = result.date;
          date.textContent = readableDate(result.date);
          li.append(link, " · ", date);
          if (result.collection !== result.title) li.append(" · " + result.collection);
          for (const excerpt of excerpts) {
            const context = document.createElement("p");
            for (const part of excerpt.split(/([\p{L}\p{N}]+)/u)) {
              const word = words(part);
              if (word && terms.some(({ matches, name }) => matches(word) || name?.split(" ").includes(word))) {
                const match = document.createElement("strong");
                match.textContent = part;
                context.append(match);
              } else {
                context.append(part);
              }
            }
            li.append(context);
          }
          results.append(li);
        }
        const count = results.childElementCount;
        status.textContent = count ? count + " dated " + (count === 1 ? "result." : "results.") : "No matching dated editions found. Try another keyword or reset the filters.";
      } catch {
        if (current.signal.aborted) return;
        status.textContent = "The search index is unavailable. Try again or browse the archive below.";
      } finally {
        if (current === request) submit.removeAttribute("aria-busy");
      }
    });
  }

  const grid = document.querySelector(".committee-current-grid");
  if (!grid) return;
  const status = document.createElement("p");
  status.className = "meta";
  status.setAttribute("role", "status");
  grid.before(status);
  grid.querySelectorAll(".committee-question-card").forEach((card, index) => {
    const question = card.querySelector("h3")?.textContent.trim();
    const evidence = [...card.querySelectorAll("dt")].find((label) => /ask for|evidence/i.test(label.textContent))?.nextElementSibling?.textContent.trim();
    if (!question || !evidence) return;
    const button = document.createElement("button");
    button.className = "button outline reader-copy";
    button.type = "button";
    button.textContent = "Copy for meeting";
    button.setAttribute("aria-label", "Copy question " + (index + 1) + " and evidence request for your meeting");
    button.addEventListener("click", async () => {
      const copy = "Question: " + question + "\n\nEvidence to request: " + evidence + "\n\nAction owner: \nEvidence due: ";
      try {
        await navigator.clipboard.writeText(copy);
        status.textContent = "Question " + (index + 1) + " and its evidence request copied.";
      } catch {
        let fallback = card.querySelector("textarea.reader-copy-fallback");
        if (!fallback) {
          fallback = document.createElement("textarea");
          fallback.className = "reader-copy-fallback";
          fallback.readOnly = true;
          fallback.rows = 7;
          fallback.setAttribute("aria-label", "Copyable text for question " + (index + 1));
          button.after(fallback);
        }
        fallback.value = copy;
        fallback.focus();
        fallback.select();
        status.textContent = "Automatic copy was unavailable. Copy the selected text.";
      }
    });
    card.append(button);
  });
})();
