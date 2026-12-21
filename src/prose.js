// Turns the shorthand in the sheet's Status column (plus Year / Quarter) into
// plain-English sentences for the public page.
//
// Only what is safe to say publicly is used. Names of staff, committees and
// internal referrals in the notes are deliberately never repeated.

export const DISCLAIMER =
  "If you have any questions regarding selections, please contact the candidates team at candidates@libdems.org.uk";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];
const MONTH_RE = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";

const DAY_MS = 86400000;

function fmtDate(d) {
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** dd/mm with no year → the year that puts it closest to today. */
function inferYear(day, month, now) {
  let d = new Date(Date.UTC(now.getUTCFullYear(), month - 1, day));
  if (d.getTime() < now.getTime() - 180 * DAY_MS) d = new Date(Date.UTC(now.getUTCFullYear() + 1, month - 1, day));
  else if (d.getTime() > now.getTime() + 185 * DAY_MS) d = new Date(Date.UTC(now.getUTCFullYear() - 1, month - 1, day));
  return d;
}

function mkDate(day, month, year, now) {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  if (year == null) return inferYear(day, month, now);
  const y = year < 100 ? 2000 + year : year;
  return new Date(Date.UTC(y, month - 1, day));
}

/**
 * All dd/mm[/yy[yy]] dates in a string, in order. A range such as
 * "4/1–18/1/2027" gives the year on the end to the start as well.
 */
export function extractDates(text, now) {
  const found = [];
  const re = /(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/g;
  let m;
  while ((m = re.exec(text))) {
    found.push({ day: +m[1], month: +m[2], year: m[3] ? +m[3] : null });
  }
  for (let i = found.length - 2; i >= 0; i--) {
    if (found[i].year == null && found[i + 1].year != null) found[i].year = found[i + 1].year;
  }
  return found.map((f) => mkDate(f.day, f.month, f.year, now)).filter(Boolean);
}

function extractTime(text) {
  const m = /(\d{1,2}(?::\d{2})?\s?(?:am|pm)|12 noon|noon)/i.exec(text);
  return m ? m[1].replace(/\s+/g, "").replace(/^12noon$/i, "12 noon").toLowerCase() : null;
}

/** "in January 2027", "in late January or early February 2027", "in the new year", "in Q2 2027" */
function extractWhen(text) {
  let m = new RegExp(`\\b(late|early|mid)?\\s*(${MONTH_RE})\\b\\s*(?:/|or)?\\s*(early|late)?\\s*(?:(${MONTH_RE})\\b)?\\s*(\\d{4})?`, "i").exec(text);
  const q = /\bQ([1-4])\s*(\d{4})?/i.exec(text);
  if (q) return `Q${q[1]}${q[2] ? ` of ${q[2]}` : ""}`;
  if (/new year/i.test(text)) return "the new year";
  if (m) {
    const full = (s) => {
      const hit = MONTHS.find((x) => x.toLowerCase().startsWith(s.toLowerCase().slice(0, 3)));
      return hit ?? s;
    };
    const [, pre, mon1, post, mon2, yr] = m;
    let out = "";
    if (mon2 && post) out = `${pre ? pre.toLowerCase() + " " : ""}${full(mon1)} or ${post.toLowerCase()} ${full(mon2)}`;
    else out = `${pre ? pre.toLowerCase() + " " : ""}${full(mon1)}`;
    return yr ? `${out} ${yr}` : out;
  }
  return null;
}

function scheduled(year, quarter, now) {
  if (!year || !/^Q[1-4]$/.test(quarter)) {
    return "This selection has not yet started. A date has not yet been set.";
  }
  const qEnd = Date.UTC(+year, +quarter[1] * 3, 1); // first day after the quarter
  if (qEnd <= now.getTime()) {
    return `This selection was scheduled to run in ${quarter} of ${year}. It has not yet been advertised and a confirmed timetable has not yet been published.`;
  }
  return `This selection has not yet started. It is scheduled to run in ${quarter} of ${year}.`;
}

/**
 * @param {{status:string, year:string, quarter:string}} row
 * @param {Date} now
 * @returns {{state:string, headline:string, paragraphs:string[]}}
 */
export function describe(row, now = new Date()) {
  const raw = (row.status ?? "").replace(/[\u2012-\u2015]/g, "-").replace(/\s+/g, " ").trim();
  const s = raw.toLowerCase();
  const dates = extractDates(raw, now);
  const time = extractTime(raw);
  const when = extractWhen(raw);
  const out = (state, headline, ...paragraphs) => ({ state, headline, paragraphs: paragraphs.filter(Boolean) });

  // ---- Not yet open -------------------------------------------------------
  if (!s || /^(scheduled|in diary|awaiting ro|ro confirmed)\b/.test(s)) {
    return out("scheduled", "Not yet open", scheduled(row.year, row.quarter, now));
  }

  if (/^advert ready/.test(s)) {
    const d = dates[0];
    const text = !d
      ? "The advert for this selection is ready."
      : d.getTime() <= now.getTime()
        ? `The advert for this selection was due to go live on ${fmtDate(d)}.`
        : `The advert for this selection is ready and will go live on ${fmtDate(d)}.`;
    return out("open", "Advert ready", text);
  }

  // ---- Finished -----------------------------------------------------------
  if (/^complete\b/.test(s)) {
    return out("complete", "Complete", "This selection is complete. A candidate has been selected.");
  }
  if (/^by-?election/.test(s)) {
    return out("other", "By-election", "This seat is being handled separately as part of a by-election process, outside the normal selection timetable.");
  }

  // ---- Paused / stopped ---------------------------------------------------
  if (/^on hold/.test(s)) {
    const advert = /advert prob/i.test(raw) ? extractAdvertWhen(raw, dates) : null;
    let reason = "This selection is currently on hold.";
    if (/over christmas/.test(s)) {
      reason = `This selection is on hold over Christmas${dates[0] ? ` and restarts on ${fmtDate(dates[0])}` : ""}.`;
    } else if (/appeal/.test(s)) {
      reason = "This selection is on hold until the outcome of a related appeal is known.";
    } else if (/awaiting .* selection/.test(s)) {
      reason = "This selection is on hold until a neighbouring selection has concluded.";
    } else if (/awaiting candidate approval/.test(s)) {
      reason = "This selection is on hold while candidate approvals are completed.";
    }
    return out("onhold", "On hold", reason, advert && `The advert is expected ${advert}.`);
  }
  if (/^paused/.test(s)) {
    return out("onhold", "Paused", "This selection is paused. It is not being readvertised for now.");
  }
  if (/^stopped/.test(s)) {
    return out("onhold", "Stopped", "The only candidate withdrew, so this selection has stopped for now.");
  }
  if (/appeal/.test(s)) {
    return out(
      "onhold",
      "Appeal",
      /reselection/.test(s)
        ? "There is an outstanding appeal, which may lead to a reselection."
        : "An appeal has been lodged in relation to this selection.",
    );
  }

  // ---- Candidates stage ---------------------------------------------------
  const nCand = /(\d+)\s*(?:candidate|shortlisted)/i.exec(raw);
  if (/^voting open/.test(s)) {
    return out("voting", "Voting open", `Voting is open${nCand ? `. There are ${nCand[1]} candidates` : ""}.`);
  }
  if (/^campaign underway/.test(s)) {
    const n = /(\d+)/.exec(raw);
    return out("voting", "Campaign under way", `The campaign is under way${n ? ` with ${n[1]} candidates` : ""}.`);
  }
  if (/^shortlisted/.test(s)) {
    const n = /(\d+)/.exec(raw);
    return out("voting", "Shortlisted", `Candidates have been shortlisted${n ? `: ${n[1]} candidates` : ""}.`);
  }
  if (/^proceeding/.test(s)) {
    const one = /1 candidate|^proceeding - [a-z ]+ \+ ron/i.test(raw);
    return out(
      "voting",
      "Proceeding",
      one
        ? "Only one candidate applied, so the selection is proceeding with that candidate. Members will also have the option to vote to re-open nominations (RON)."
        : "This selection is proceeding.",
    );
  }

  // ---- Applications received / outcomes ----------------------------------
  if (/^no applicants/.test(s)) {
    return out("closed", "No applicants", "No applications were received for this selection. The seat has been moved to the general pot.");
  }

  if (/^re-?advert(?:ised)? closed|^re-?advert closed/.test(s)) {
    const closed = dates[0] ? ` on ${fmtDate(dates[0])}` : "";
    if (/no applications/.test(s)) {
      const next = /re-?open/.test(s) ? `The selection will reopen in ${when}.` : when ? `The selection will be readvertised in ${when}.` : "The selection will be readvertised.";
      return out("closed", "Readvertisement closed", `The readvertisement closed${closed} with no applications. ${next}`);
    }
    return out("closed", "Readvertisement closed", `The readvertisement closed${closed}. The outcome has not yet been confirmed.`);
  }

  if (/^closed\b/.test(s)) {
    if (/no applications/.test(s)) {
      return out(
        "closed",
        "Closed, no applications",
        `Applications closed with no applicants. The selection will be readvertised${when ? ` in ${when}` : ""}.`,
      );
    }
    if (/will re-?advertise/.test(s)) {
      return out("closed", "Closed", "Applications have closed. The selection will be readvertised.");
    }
    if (/1 applicant/.test(s)) {
      return out(
        "closed",
        "Closed, one applicant",
        "Applications closed with one applicant. A decision is awaited on whether the selection will proceed or be readvertised.",
      );
    }
    if (/proceeding/.test(s)) {
      return out("closed", "Closed", "Applications have closed and the selection is proceeding.");
    }
    return out("closed", "Closed", "Applications have closed.");
  }

  if (/^applications closed/.test(s)) {
    const hustings = /hustings/.test(s) ? dates[1] : null;
    return out(
      "closed",
      "Applications closed",
      `Applications closed${dates[0] ? ` on ${fmtDate(dates[0])}` : ""}. The applications are now being considered.`,
      hustings && `A hustings is scheduled for ${fmtDate(hustings)}.`,
    );
  }

  // ---- Advertising --------------------------------------------------------
  if (/^to re-?advertise/.test(s)) {
    return out("readvertising", "Readvertising", "This selection will be readvertised. Dates have not yet been confirmed.");
  }
  if (/^re-?advertis/.test(s)) {
    const fewer = /fewer than 3|fewer than three/.test(s);
    const closesOnly = /closes/.test(s);
    const parts = [];
    if (fewer) parts.push("This is due to fewer than three applicants.");
    if (dates.length >= 2 && !closesOnly) {
      const [a, b] = dates;
      const future = a.getTime() > now.getTime();
      parts.push(
        future
          ? `The advert will go out on ${fmtDate(a)} and close on ${fmtDate(b)}.`
          : `The advert went out on ${fmtDate(a)} and closes on ${fmtDate(b)}.`,
      );
    } else if (closesOnly && dates[0]) {
      parts.push(`The advert closes ${time ? `at ${time} ` : ""}on ${fmtDate(dates[0])}.`);
    }
    return out("readvertising", "Readvertising", "This selection is being readvertised.", ...parts);
  }
  if (/^advertised/.test(s)) {
    return out(
      "open",
      "Advertised",
      "This selection has been advertised and is open for applications.",
      dates[0] && `Applications close ${time ? `at ${time} ` : ""}on ${fmtDate(dates[0])}.`,
    );
  }

  // ---- Anything we don't recognise: stay safe, say nothing internal ------
  return out("other", "In progress", "This selection is in progress. Please contact the candidates team below for the latest detail.");
}

function extractAdvertWhen(raw, dates) {
  const after = raw.slice(raw.search(/advert prob/i) + "advert prob".length);
  if (dates.length) return `around ${fmtDate(dates[dates.length - 1])}`;
  const w = extractWhen(after);
  return w ? `in ${w}` : null;
}
