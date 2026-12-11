const jurisdiction = document.getElementById("jurisdiction");
const summary = document.getElementById("summary");
const groups = [...document.querySelectorAll("[data-tracker-group]")];
const reviewed = "11 December 2026";

jurisdiction.addEventListener("change", () => {
  let total = 0;
  for (const group of groups) {
    const cards = [...group.querySelectorAll("article[data-region]")];
    for (const card of cards) {
      card.hidden = jurisdiction.value !== "all" && card.dataset.region !== jurisdiction.value;
    }
    const visible = cards.filter((card) => !card.hidden).length;
    group.hidden = visible === 0;
    total += visible;
  }
  summary.textContent = `${total} ${total === 1 ? "entry" : "entries"} · Reviewed ${reviewed}`;
});
