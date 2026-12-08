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
    let rows;
    archive.hidden = false;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const submit = form.querySelector("button");
      results.replaceChildren();
      try {
        const selectedMonth = month.value.trim();
        if (selectedMonth && !/^\d{4}-(0[1-9]|1[0-2])$/.test(selectedMonth)) {
          status.textContent = "Enter the month as YYYY-MM.";
          return;
        }
        if (!rows) {
          submit.disabled = true;
          status.textContent = "Loading the dated index…";
          const response = await fetch("/archive/search-index.json");
          if (!response.ok) throw new Error("Archive index unavailable");
          rows = await response.json();
        }
        const tokens = words(query.value).split(" ").filter(Boolean);
        const found = rows.filter(({ title, date, collection }) => (!selector.value || collection === selector.value)
          && (!selectedMonth || date.startsWith(selectedMonth))
          && tokens.every((token) => words([title, date, readableDate(date), collection].join(" ")).includes(token)));
        for (const result of found) {
          const li = document.createElement("li");
          const link = document.createElement("a");
          const date = document.createElement("time");
          link.href = result.href;
          link.textContent = result.title;
          date.dateTime = result.date;
          date.textContent = readableDate(result.date);
          li.append(link, " · ", date, " · " + result.collection);
          results.append(li);
        }
        status.textContent = found.length ? found.length + " dated " + (found.length === 1 ? "result." : "results.") : "No matching dated editions found.";
      } catch {
        status.textContent = "The search index is unavailable. Try again or browse the archive below.";
      } finally {
        submit.disabled = false;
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
