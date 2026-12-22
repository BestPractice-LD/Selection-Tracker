import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHandler } from "../src/app.js";

const csv = readFileSync(new URL("./fixture.csv", import.meta.url), "utf8");
const env = { SHEET_URL: "https://script.google.com/macros/s/x/exec", SHEET_KEY: "test-key" };
const now = () => new Date("2026-12-21T12:00:00Z");
const okFetch = async () => new Response(csv);
const get = (h, q) => h(new Request("https://t/api/search?q=" + encodeURIComponent(q)), env);

test("returns prose and disclaimer, and no internal fields", async () => {
  const h = createHandler({ fetchImpl: okFetch, now });
  const body = await (await get(h, "exeter east exmouth")).json();
  const raw = JSON.stringify(body);
  assert.match(raw, /fewer than three applicants/);
  assert.match(raw, /candidates@libdems\.org\.uk/);
  assert.doesNotMatch(raw, /Tattersall|McDonald|Re-advertising 4\/1/);
});

test("empty query is a 400", async () => {
  const h = createHandler({ fetchImpl: okFetch, now });
  assert.equal((await get(h, "  ")).status, 400);
});

test("sheet down with no cache → friendly 502", async () => {
  const h = createHandler({ fetchImpl: async () => new Response("no", { status: 403 }), now });
  const res = await get(h, "putney");
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /try again/);
});

test("sheet that is a login page is rejected", async () => {
  const h = createHandler({ fetchImpl: async () => new Response("<!DOCTYPE html><html>"), now });
  assert.equal((await get(h, "putney")).status, 502);
});

test("sheet fetched once within the cache window", async () => {
  let calls = 0;
  const h = createHandler({ fetchImpl: async () => (calls++, new Response(csv)), now });
  await get(h, "putney");
  await get(h, "st albans");
  assert.equal(calls, 1);
});
