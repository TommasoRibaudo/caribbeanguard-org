# Reports: plan and setup

Question the system answers: **where, when and why do people get in trouble on this coast?**

This repository is public. Member codes, secrets and real reports never go in it.

## How it works

| Who | Where | What they can do |
| --- | --- | --- |
| Anyone | `/reportar?p=12` (QR on a station), the map, or `/reportar` | Send a report. It waits for review. |
| Member with a code | Same form | The report counts at once. |
| Member with a code | `/guardavidas`, Patrullas | Log patrol hours, and take back their own. |
| Member with a code | `/guardavidas` | See every report on the map, filter by dates, hours, holidays, cause, station and more, add map layers. |
| Core member | `/guardavidas` | All of that, plus confirm, discard, undo, correct a report, remove any patrol and download for Excel. |

Rates are reports for every 100 patrol hours. They count only what happened during a patrol, count two patrols at
the same time once, and stay empty under 20 hours (`web/report-hours.js`).

The three events:

| Event | Counts when |
| --- | --- |
| Prevention | A person was warned before anything happened: whistle, signal, conversation. |
| Incident | A person needed care and their life was not in danger. Minor or serious. |
| Rescue | A person in danger was helped out of the water. |

## Where things live

| Part | Path |
| --- | --- |
| Word lists (events, causes, helpers, beaches) | `web/report-vocab.js` |
| Holidays, Semana Santa, hours | `web/report-calendar.js` |
| Report form | `web/report.html`, `.css`, `.js` |
| Guard map | `web/guard.html`, `.css`, `.js` |
| API | `api/*.js` call `server/reports/` |
| Database | `db/migrations/` (plain Postgres, any host) |
| Tools | `tools/reports/` |

`raw_reports` keeps what arrived, word for word. `events` holds what we understood from it. Anything
without a column goes to `events.extra`. If the model changes, events are rebuilt from the raw rows.
A new cause is one line in the word list and needs no migration.

## Try it on your computer

```
npm run setup
npm run dev:reports                                  sample data, codes printed in the terminal
npm run dev:reports -- --codes C:\private\codes.csv  the real member list
npm run test:reports
python -m pytest tools/tests/test_reports_ui.py
```

It runs a real Postgres in memory. Nothing is kept. Set `REPORTS_TEST_URL` to an empty database to run the API tests
against a Postgres server.

## Turn it on

Until both settings below exist, the API answers 503 and the public map hides its report button.

1. Create a Postgres database. Any host works.
2. In Vercel add `DATABASE_URL` and `REPORTS_SECRET` (32 random characters or more). Keep the secret:
   changing it cancels every code and signs everyone out.
3. `npm run reports:migrate`
4. `npm run reports:members -- make --out C:\private\codes.csv`, outside this repository.
5. `npm run reports:members -- load --in C:\private\codes.csv`
6. On a preview deployment send one report without a code and one with a code, then confirm the first.
7. Open that preview's `/api/status` and check that its headers still say `vary: *`. Together with `web/sw.js` it keeps
   every phone from saving reports, including phones that still run the earlier offline worker.
8. Hand each person their code in private.

To stop a code: `npm run reports:members -- off --name "Full Name"`.

## Bring in the real data

1. Save the spreadsheet as CSV UTF-8, outside this repository.
2. Copy `tools/reports/mappings/example-patrol.json` (one row per event) or `example-tally.json`
   (one row per shift with totals). Write which column is which.
3. `npm run reports:import -- data.csv mapping.json` shows totals and every line it could not read. It writes nothing.
4. Compare the totals with the source. Fix the mapping.
5. Add `--commit`.

Running it again updates the same rows. If the file has no report number, a row is recognised by its
content, so an edited row enters as a new one: use the `id` setting when the file has any number.
Rows it cannot read are listed and never guessed.

## Member codes

A code is the member's initials plus `CODE_DIGITS` random digits (`server/reports/codes.js`). Wrong codes are
limited per connection and per set of initials. The database stores a keyed hash, never the code. A stopped code
signs that person out of every phone. To change the length, edit the number and run steps 4 and 5 again.

## Before real reports

| Open point | Why |
| --- | --- |
| Access review | Decide with the core team how a new phone gets to see every report. |
| Legal check on Ley 8968 | Comments may hold health facts about a person. The form asks for no names, but people may write them. Ask a Costa Rican lawyer. |
| How long comments are kept | Not decided. Totals do not need them. |
| Who reviews, and how fast | Reports without a code wait until a core member looks. |
| One day on the beach | Bright sun, wet hands and weak signal have only been simulated. |

## Not built yet

| Next | What it needs |
| --- | --- |
| Public impact numbers | Real data, reviewed. Totals only, never comments. |
| QR on the station signs | `tools/reports/qr_labels.py` makes one label per installed station. Print only after the form is live. |
| Erasing a comment for good | A correction hides it, but the original stays in `raw_reports` and `event_log`. Needs a retention rule. |
