// Runs from script.google.com (or the sheet's Extensions → Apps Script) as an
// account that can open the private selections sheet.
// Returns only constituency, status, year and quarter as CSV, and only to a
// caller who sends the key saved in Script properties as KEY.
// Columns keep their positions (B, D, E, F); A and C are always blank.

const TAB = "England, Scotland and Wales";
const SHEET_ID = "1zU6g_xlFKezDbJi2KtRx2GADhEP_UuzIupiydq7zwPY";

function doGet(e) {
  const key = PropertiesService.getScriptProperties().getProperty("KEY");
  if (!key || e.parameter.key !== key) return ContentService.createTextOutput("Forbidden");

  const csv = SpreadsheetApp.openById(SHEET_ID)
    .getSheetByName(TAB)
    .getDataRange()
    .getDisplayValues()
    .map((r) => ["", r[1], "", r[3], r[4], r[5]].map(quote).join(","))
    .join("\n");
  return ContentService.createTextOutput(csv).setMimeType(ContentService.MimeType.CSV);
}

function quote(value) {
  return '"' + String(value == null ? "" : value).replace(/"/g, '""') + '"';
}
