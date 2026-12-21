import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { rowsToSelections } from "../src/sheet.js";
import { search } from "../src/match.js";

const rows = rowsToSelections(readFileSync(new URL("./fixture.csv", import.meta.url), "utf8"));
const best = (q) => search(q, rows).match?.name;

test("csv: quoted commas and trimmed names", () => {
  assert.ok(rows.some((r) => r.name === "Oldham West, Chadderton and Royton"));
  assert.ok(rows.some((r) => r.name === "Central Devon"));
});

test("word order and case do not matter", () => {
  assert.equal(best("devon central"), "Central Devon");
  assert.equal(best("CENTRAL DEVON"), "Central Devon");
  assert.equal(best("Central Devon"), "Central Devon");
});

test("and / & / punctuation / accents", () => {
  assert.equal(best("great grimsby and cleethorpes"), "Great Grimsby & Cleethorpes");
  assert.equal(best("leigh and atherton"), "Leigh & Atherton");
  assert.equal(best("ynys môn"), "Ynys Mon");
  assert.equal(best("Buckingham and Bletchley"), "Buckingham & Bletchley");
});

test("St / Saint and typos", () => {
  assert.equal(best("Saint Albans"), "St Albans");
  assert.equal(best("exmouth and exter east"), "Exmouth and Exeter East");
  assert.equal(best("plymoth moor view"), "Plymouth Moor View");
});

test("partial names, alternative name in brackets", () => {
  assert.equal(best("carmarthen"), "Caerfyrddin (Carmarthen)");
  assert.equal(best("boston skegness"), "Boston and Skegness");
});

test("ambiguous query gives suggestions, not a guess", () => {
  const r = search("st", rows);
  assert.equal(r.match, null);
  assert.ok(r.suggestions.length >= 2);
});

test("nonsense matches nothing", () => {
  const r = search("zzzzqq", rows);
  assert.equal(r.match, null);
  assert.equal(r.suggestions.length, 0);
});
