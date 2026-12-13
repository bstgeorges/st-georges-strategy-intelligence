(() => {
  const byId = (id) => document.getElementById(id);
  const dataNode = byId("horizon-preview-data");
  const filters = byId("horizon-filters");
  if (!dataNode || !filters) return;

  const data = JSON.parse(dataNode.textContent);
  const authority = byId("authority-filter");
  const stage = byId("stage-filter");
  const windowFilter = byId("window-filter");
  const rows = [...document.querySelectorAll("#full-horizon-rows tr[data-deadline]")];
  const empty = byId("horizon-empty");
  const day = 86400000;
  const utcToday = () => Math.floor(Date.now() / day) * day;
  const utcDate = (date) => Date.parse(date + "T00:00:00Z");
  const formatDate = new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  });
  const live = data.dateMode === "live";
  const values = (entries, key) => [...new Set(entries.map((row) => row.dataset[key]))].sort();
  const setOptions = (select, options, allLabel) => {
    const previous = select.value;
    select.replaceChildren(...["all", ...options].map((value) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = value === "all" ? allLabel : value;
      return option;
    }));
    if (options.includes(previous)) select.value = previous;
  };

  function render(refreshSummary = false) {
    const reference = live ? utcToday() : utcDate(data.asOf);
    const daysUntil = (row) => (utcDate(row.dataset.deadline) - reference) / day;
    const upcoming = rows.filter((row) => daysUntil(row) >= 0);
    if (refreshSummary) {
      const near = upcoming.filter((row) => daysUntil(row) <= 30);
      const nearAuthorities = values(near, "authority").length;
      byId("horizon-count-confirmed").textContent = upcoming.length;
      byId("horizon-count-30").textContent = near.length;
      byId("horizon-authority-count").textContent = values(upcoming, "authority").length;
      byId("horizon-reference").textContent = (live ? "Rolling counts as at " : "Frozen counts as at ")
        + formatDate.format(reference) + (live ? " (UTC)." : " (edition date).");
      if (!data.weeklyWatchText) {
        byId("horizon-weekly-watch").textContent = near.length + " official date"
          + (near.length === 1 ? " falls" : "s fall") + " within the next 30 days, across "
          + nearAuthorities + (nearAuthorities === 1 ? " authority." : " authorities.");
      }
      setOptions(authority, values(upcoming, "authority"), "All authorities");
      setOptions(stage, values(upcoming, "stage"), "All stages");
    }
    let count = 0;
    const windowValue = windowFilter.value;
    rows.forEach((row) => {
      const days = daysUntil(row);
      const inWindow = windowValue === "all" || (windowValue === "beyond" ? days > 90 : days <= Number(windowValue));
      const shown = days >= 0 && inWindow
        && (authority.value === "all" || row.dataset.authority === authority.value)
        && (stage.value === "all" || row.dataset.stage === stage.value);
      row.hidden = !shown;
      if (shown) count++;
    });
    empty.hidden = count !== 0;
    empty.setAttribute("aria-hidden", count !== 0 ? "true" : "false");
    empty.firstElementChild.textContent = "No upcoming dates match these filters.";
    byId("filter-note").textContent = count + " official date" + (count === 1 ? "" : "s") + " shown.";
  }

  render(true);
  filters.addEventListener("change", () => render());
  filters.disabled = false;
  filters.hidden = false;
  if (live) {
    const updateAtUtcMidnight = () => {
      window.setTimeout(() => {
        render(true);
        updateAtUtcMidnight();
      }, Math.max(1000, utcToday() + day - Date.now() + 50));
    };
    updateAtUtcMidnight();
  }
})();
