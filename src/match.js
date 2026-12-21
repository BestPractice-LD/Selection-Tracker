// Best-match constituency search: order, case, punctuation, accents, "&" vs
// "and", "St"/"Saint" and small typos don't matter, so "devon central" finds
// "Central Devon".

const STOP = new Set(["and", "the", "of", "a", "bc", "constituency"]);

export function tokens(s) {
  return (s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((t) => (t === "saint" ? "st" : t === "mount" ? "mt" : t))
    .filter((t) => !STOP.has(t));
}

function lev(a, b) {
  const m = a.length;
  const n = b.length;
  const d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++)
    for (let j = 1; j <= n; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

/** 1 = same word, ~0.85 = typo or prefix, 0 = unrelated. */
function tokenSim(q, t) {
  if (q === t) return 1;
  if (q.length >= 3 && t.startsWith(q)) return 0.85; // "newc" ~ "newcastle"
  const allowed = t.length >= 8 ? 2 : t.length >= 4 ? 1 : 0;
  if (allowed && lev(q, t) <= allowed) return 0.85;
  return 0;
}

/** How well a query matches one constituency name, 0..1. */
export function score(query, name) {
  const q = tokens(query);
  const n = tokens(name);
  if (!q.length || !n.length) return 0;
  if (q.join(" ") === n.join(" ")) return 1;

  // Each query word takes its best unused name word.
  const used = new Set();
  let sum = 0;
  for (const qt of q) {
    let best = 0;
    let bestIdx = -1;
    n.forEach((nt, i) => {
      if (used.has(i)) return;
      const s = tokenSim(qt, nt);
      if (s > best) {
        best = s;
        bestIdx = i;
      }
    });
    if (bestIdx >= 0) used.add(bestIdx);
    sum += best;
  }
  const recall = sum / q.length; // how much of what was typed is explained
  const coverage = sum / n.length; // how much of the name was typed
  // All words found in a different order scores ~0.97; a partial name is lower.
  return Math.min(0.97, 0.7 * recall + 0.3 * coverage);
}

/**
 * Returns { match, suggestions }. `match` is set when one answer is clearly
 * right; otherwise `suggestions` holds up to 5 near misses.
 */
export function search(query, selections) {
  const scored = selections
    .map((s) => ({ s, score: score(query, s.name) }))
    .filter((x) => x.score >= 0.45)
    .sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name));
  if (!scored.length) return { match: null, suggestions: [] };
  const [top, second] = scored;
  const clear = top.score >= 0.85 && (!second || top.score - second.score >= 0.15);
  if (clear) return { match: top.s, suggestions: [] };
  return { match: null, suggestions: scored.slice(0, 5).map((x) => x.s) };
}
