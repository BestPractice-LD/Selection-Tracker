// Reads the selections sheet (published as "Anyone with the link → Viewer")
// through Google's CSV export and keeps only the four columns the public
// page needs. Columns: B = constituency, D = status, E = year, F = quarter.

export function csvUrl(sheetId, gid) {
  return `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=csv&gid=${gid}`;
}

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
    throw new Error("Got a web page instead of CSV: is the sheet shared with 'Anyone with the link'?");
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

export async function fetchSelections(sheetId, gid, fetchImpl = fetch) {
  const res = await fetchImpl(csvUrl(sheetId, gid), {
    redirect: "follow",
    headers: { accept: "text/csv" },
  });
  if (!res.ok) throw new Error(`Sheet fetch failed: ${res.status}`);
  return rowsToSelections(await res.text());
}
