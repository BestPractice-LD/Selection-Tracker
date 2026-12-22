import { fetchSelections } from "./sheet.js";
import { search } from "./match.js";
import { describe, DISCLAIMER } from "./prose.js";

const CACHE_MS = 5 * 60 * 1000;

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extra,
    },
  });

/** What the browser sees for one constituency. Nothing from the sheet beyond these fields. */
function publicView(row, now) {
  const d = describe(row, now);
  return {
    constituency: row.name,
    state: d.state,
    headline: d.headline,
    paragraphs: d.paragraphs,
    disclaimer: DISCLAIMER,
  };
}

/**
 * Builds the request handler. `env` needs SHEET_URL and SHEET_KEY.
 * Parsed rows are cached in memory for five minutes; if the sheet can't be
 * reached, the last good copy is served rather than an error.
 */
export function createHandler({ fetchImpl = fetch, now = () => new Date() } = {}) {
  let cache = null; // { at, rows }

  async function load(env) {
    if (cache && Date.now() - cache.at < CACHE_MS) return cache.rows;
    try {
      const rows = await fetchSelections(env.SHEET_URL, env.SHEET_KEY, fetchImpl);
      cache = { at: Date.now(), rows };
    } catch (err) {
      console.error("sheet load failed:", err.message);
      if (!cache) throw err;
    }
    return cache.rows;
  }

  return async function handle(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/search") return json({ error: "Not found" }, 404);
    if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, { allow: "GET" });

    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    if (!q) return json({ error: "Please enter a constituency name." }, 400);

    let rows;
    try {
      rows = await load(env);
    } catch {
      return json({ error: "We couldn't load the latest selection information. Please try again in a few minutes." }, 502);
    }

    const t = now();
    const { match, suggestions } = search(q, rows);
    if (match) return json({ result: publicView(match, t), disclaimer: DISCLAIMER });
    return json({
      result: null,
      suggestions: suggestions.map((s) => s.name),
      disclaimer: DISCLAIMER,
    });
  };
}
