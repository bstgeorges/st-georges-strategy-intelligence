import assert from "node:assert/strict";
import test from "node:test";
import { renderPreview } from "./render_regulatory_horizon_preview.mjs";

test("omits the comparison strip from a first Regulatory Horizon edition", () => {
  const html = renderPreview({
    register: {
      asOf: "2026-09-26",
      items: [{
        status: "confirmed",
        deadline: "2026-10-06",
        title: "Example consultation",
        url: "https://example.test/consultation",
        authority: { name: "Example authority" },
        stage: "consultation",
      }],
    },
    changes: { notReconfirmed: [{ id: "carry-forward" }] },
    editorial: { firstEdition: true },
  });

  assert.doesNotMatch(html, /Change since last review/);
  assert.match(html, /Official dates ahead/);
  assert.match(html, /not a complete calendar/);
  assert.match(html, /Example consultation/);
  assert.match(html, /Example consultation<\/a> <span>Consultation<\/span>/);
  assert.match(html, /id="horizon-empty" aria-hidden="true" hidden/);
});

test("shows the empty row when there are no confirmed dates", () => {
  const html = renderPreview({ register: { asOf: "2026-09-26", items: [] }, changes: {}, editorial: {} });
  assert.match(html, /id="horizon-empty" aria-hidden="false"/);
  assert.doesNotMatch(html, /id="horizon-empty" aria-hidden="false" hidden/);
});
