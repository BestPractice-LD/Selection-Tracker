# Selection tracker

A public page where people look up a constituency and see, in plain English, where
its Liberal Democrat parliamentary selection has got to.

- **Data:** the *England, Scotland and Wales* tab of the private "2024 – 2029 Selections
  Progress" sheet, read through the script in `apps-script/Code.gs` (cached for 5 minutes; if Google
  is unreachable the last good copy is served). Only columns **B** constituency, **D** status,
  **E** year and **F** quarter leave the sheet.
- **Setup:** paste the script into the sheet (Extensions → Apps Script), add a Script property
  `KEY` with a long random value, and deploy as a web app (execute as *Me*, access *Anyone*).
  Save the web app address as the Worker secret `SHEET_URL` and the same value as `SHEET_KEY`.
  After editing the script, publish a new version of the deployment.
- **Search:** forgiving of word order, case, punctuation, `&`/`and`, accents, St/Saint and small typos
  (`devon central` → Central Devon). Unclear queries return a "Did you mean…?" list.
- **Wording:** `src/prose.js` turns the shorthand status notes into sentences. Internal detail
  (people's names, committees, referrals) is deliberately never repeated. Blank / "Scheduled" statuses
  say "scheduled to run in Q4 of 2027" from columns E and F. Unrecognised notes fall back to a generic
  line, so a new shorthand never leaks onto the page. Add a rule + test when a new one appears.
- Every result carries the disclaimer: *If you have any questions regarding selections, please
  contact the candidates team at candidates@libdems.org.uk.*

## Layout

| Path | What |
|---|---|
| `public/index.html` | the page (no build step) |
| `src/worker.js`, `src/app.js` | Cloudflare Worker: `GET /api/search?q=` |
| `src/sheet.js` | CSV fetch + parse |
| `apps-script/Code.gs` | script in the sheet that serves the four columns |
| `src/match.js` | fuzzy constituency matching |
| `src/prose.js` | status → prose |
| `wrangler.toml` | Worker and assets config |

## Develop / deploy

```bash
npm install
npm test          # node's built-in test runner, no network needed
npm run dev       # local Worker + page
npm run deploy    # wrangler deploy (needs Cloudflare login)
```

Changing the sheet tab: edit `TAB` in `apps-script/Code.gs`.
