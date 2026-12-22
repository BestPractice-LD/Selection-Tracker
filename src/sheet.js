// Reads the private selections sheet through the Apps Script web app in
// apps-script/Code.gs, which returns CSV holding only the four columns the
// public page needs: B = constituency, D = status, E = year, F = quarter.

/** Minimal RFC-4180 CSV parser (quoted fields, escaped quotes, CRLF). */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const clean = (s) => (s ?? "").replace(/\s+/g, " ").trim();

/** CSV text → [{ name, status, year, quarter }] (header row skipped). */
export function rowsToSelections(csvText) {
  if (/^\s*<(!doctype|html)/i.test(csvText)) {
    throw new Error("Got a web page instead of CSV: is the script deployed with access 'Anyone'?");
  }
  if (csvText.trim() === "Forbidden") {
    throw new Error("The script refused the key: SHEET_KEY must match its KEY property");
  }
  const out = [];
  for (const r of parseCsv(csvText).slice(1)) {
    const name = clean(r[1]);
    if (!name) continue;
    out.push({
      name,
      status: clean(r[3]),
      year: clean(r[4]),
      quarter: clean(r[5]).toUpperCase(),
    });
  }
  return out;
}

export async function fetchSelections(scriptUrl, key, fetchImpl = fetch) {
  if (!scriptUrl || !key) throw new Error("SHEET_URL and SHEET_KEY secrets are not set");
  const url = new URL(scriptUrl);
  url.searchParams.set("key", key);
  const res = await fetchImpl(url.toString(), { redirect: "follow" });
  if (!res.ok) throw new Error(`Sheet fetch failed: ${res.status}`);
  return rowsToSelections(await res.text());
}
