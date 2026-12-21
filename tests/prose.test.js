import test from "node:test";
import assert from "node:assert/strict";
import { describe } from "../src/prose.js";

const NOW = new Date("2026-12-21T12:00:00Z");
const d = (status, year = "2026", quarter = "Q4") => describe({ status, year, quarter }, NOW);
const text = (r) => r.paragraphs.join(" ");

test("readvertising range with fewer-than-three reason", () => {
  const r = d("Re-advertising 4/1–18/1/2027 (fewer than 3 valid applicants)", "2026", "Q1");
  assert.equal(r.headline, "Readvertising");
  assert.equal(
    text(r),
    "This selection is being readvertised. This is due to fewer than three applicants. The advert will go out on 4 January 2027 and close on 18 January 2027.",
  );
});

test("blank status uses year and quarter", () => {
  assert.match(text(d("", "2027", "Q4")), /scheduled to run in Q4 of 2027\./);
  assert.match(text(d("Scheduled", "2027", "Q1")), /scheduled to run in Q1 of 2027\./);
});

test("quarter already over is not described as upcoming", () => {
  assert.doesNotMatch(text(d("", "2026", "Q3")), /is scheduled to run/);
  assert.match(text(d("", "2026", "Q3")), /was scheduled to run in Q3 of 2026/);
});

test("complete", () => assert.match(text(d("Complete ")), /complete/i));

test("closing date and time, year inferred", () => {
  assert.match(text(d("Re-advertised – closes 9am 25/12")), /closes at 9am on 25 December 2026/);
  assert.match(text(d("Advertised – closes 12 noon 22/12")), /at 12 noon on 22 December 2026/);
});

test("applications closed with hustings", () => {
  const t = text(d("Applications closed 7/12 – hustings Thu 17/12"));
  assert.match(t, /closed on 7 December 2026/);
  assert.match(t, /hustings is scheduled for 17 December 2026/);
});

test("no applications, readvertise later", () => {
  assert.match(text(d("Closed – no applications; re-advertise Jan 2027")), /readvertised in January 2027/);
  assert.match(text(d("Readvert closed – no applications; reopen Q2 2027")), /reopen in Q2 of 2027/);
  assert.match(text(d("Re-advert closed – no applications; re-advertise in new year")), /readvertised in the new year/);
});

test("proceeding with one candidate never repeats names", () => {
  const t = text(d("Proceeding – Joseph Otten + RON"));
  assert.doesNotMatch(t, /Otten/);
  assert.match(t, /one candidate/);
});

test("on hold hides internal reasons but keeps public timing", () => {
  const a = text(d("On hold – EDD referral (JCSC Chair)"));
  assert.doesNotMatch(a, /EDD|JCSC/);
  const b = text(d("On hold – awaiting candidate approval (Gabi); advert prob 29/1/2027", "2027", "Q1"));
  assert.doesNotMatch(b, /Gabi/);
  assert.match(b, /advert is expected around 29 January 2027/);
  assert.match(text(d("On hold – awaiting Ceredigion selection; advert prob late Feb 2027", "2027", "Q1")), /expected in late February 2027/);
  assert.match(text(d("On hold over Christmas – restarts Mon 4/1/2027")), /restarts on 4 January 2027/);
});

test("closed with one applicant never names the decision-maker", () => {
  const t = text(d("Closed – 1 applicant; awaiting Charles Dundas on proceed or re-advertise"));
  assert.doesNotMatch(t, /Dundas/);
  assert.match(t, /one applicant/);
});

test("unknown status falls back safely", () => {
  const r = d("Some brand new note about Sam");
  assert.doesNotMatch(text(r), /Sam/);
  assert.equal(r.state, "other");
});

test("no applicants does not mention the general pot", () => {
  const t = text(d("No applicants – general pot"));
  assert.equal(t, "No applications were received for this selection.");
});
