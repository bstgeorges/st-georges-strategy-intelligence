import assert from "node:assert/strict";
import test from "node:test";
import { fetchUrl } from "./verify_generated_links.mjs";

const citation = "https://eur-lex.europa.eu/eli/reg/2024/3005/oj";
const timeout = new DOMException("The operation was aborted", "AbortError");

function respond(t, ...outcomes) {
  return t.mock.method(globalThis, "fetch", async () => {
    const next = outcomes.shift();
    if (next instanceof Error) throw next;
    assert.ok(next, "unexpected request");
    return next;
  });
}

test("a previously checked citation needs three consecutive timeouts", async (t) => {
  const request = respond(t, timeout, timeout, timeout);
  const result = await fetchUrl(citation);
  assert.equal(request.mock.callCount(), 3);
  assert.equal(result.ok, true);
  assert.equal(result.note, "unavailable");
});

test("a new EUR-Lex URL is still subject to normal validation", async (t) => {
  respond(t, timeout, timeout, timeout);
  assert.equal((await fetchUrl(citation + "/new")).ok, false);
});

test("mixed transport errors do not count as consecutive timeouts", async (t) => {
  respond(t, timeout, new TypeError("fetch failed"), timeout);
  assert.equal((await fetchUrl(citation)).ok, false);
});

test("a recovered endpoint is reported as available", async (t) => {
  respond(t, timeout, new Response(), new Response("Regulation"));
  const result = await fetchUrl(citation);
  assert.equal(result.ok, true);
  assert.equal(result.note, "");
});

for (const [name, head, get] of [
  ["404", 200, new Response(null, { status: 404 })],
  ["negative HEAD then timeout", 404, timeout],
  ["soft 404", 200, new Response("<title>404 Not Found</title>", { headers: { "content-type": "text/html" } })],
]) {
  test(name + " remains a failure after timeouts", async (t) => {
    respond(t, timeout, timeout, new Response(null, { status: head }), get);
    assert.equal((await fetchUrl(citation)).ok, false);
  });
}
