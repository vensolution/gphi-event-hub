# Event Hub V15 (GitHub Pages)

One static website for the team: **HR Forms, Inventory, Assets/Links, Liquidation, Messages and Event Games** (Spin the Wheel, Physical Game Tracker, Post Event Report). Sign-in and saved data use your existing Firebase project. Event Games talk to your Google Apps Script (Sheets, Drive, Docs).

V15 = everything from V1 to V14 in one package, plus complete guides. Start with **HOW-TO-APPLY-V15.md**.

## What is in this folder
| File | What it is |
|---|---|
| `index.html` | The main website (HR Forms, Inventory, Assets/Links, Liquidation, Messages, Admin Console, Memos, Data Manager, Profile) |
| `ui-extras.js` | Dark/Light mode, Philippine Time, clock, Caps Lock warning, shared search box, button effects |
| `firebase-config.js` | Your Firebase project keys (unchanged since the first version) |
| `firestore.rules` | The data protection rules. Must be published in Firebase |
| `liquidation-config.js` | Web app link of the Liquidation sync (leave empty to turn it off) |
| `liquidation-sync.gs` | Apps Script that writes Liquidation rows to the `LIQUIDATION` and `EVENT LIQUIDATION` sheet tabs |
| `apps-script-COMPLETE-Post-Event-Report.gs` | The ONE complete Apps Script for Event Games (wheel, tracker, Post Event Report, Event Data, photos, Docs) |
| `bybet/admin.html` | ByBet Admin (passcode): Games, Spin the Wheel events, Event Data, Post Event Report, Event Details |
| `bybet/index.html` | Public Spin the Wheel page for players |
| `bybet/tracker.html` | Public Physical Game Tracker for staff |
| `bybet/config.js`, `bybet/sw.js`, `bybet/logo.webp` | ByBet settings, offline helper and logo |
| `quiz-tournament.gs`, `bybet/quiz*.html/js` | **Quiz Tournament** (Station 1 registration, QR join, rounds, live leaderboard, final results). Own Apps Script. See `docs/QUIZ-TOURNAMENT.md` |
| `.nojekyll` | Required by GitHub Pages. Keep it |
| `CHANGELOG.md` | Everything that changed, by date |
| `MEMO-V15.txt` | Ready text to post as a website memo |
| `docs/` | Older step-by-step guides (Phase 1 to 5) and the Event Games checklist |

## Modules
- **HR Forms:** Official Business, Rest Day Duty, Overtime (and Overtime without Official Business), Change Schedule, **Leave Application**. Entries autosave as a draft. Printable forms follow the paper forms and can carry your saved signature.
- **Inventory:** Stock In, Stock Out requests (quantity is reserved right away), approver decision with Box and Label, returns after cancelled events, dashboard (Merchandise, Event Supplies, Event Collaterals) with low-stock level.
- **Assets/Links:** shared links with edit history and a "who opened this link" log.
- **Liquidation:** its own tile (expenses, totals, print, copy for Google Sheet, CSV) plus a separate one-per-event liquidation inside Event Games.
- **Messages:** one-to-one chats, group chats and HR announcements.
- **Event Games (ByBet Admin):** live events first, Event Details tile, Event Data tab, Post Event Report with **Send everything**.
- **Profile:** photo, contact details, signature, Light/Dark mode, requests to change name or work details, "What's new" memos.
- **Admin Console (HR only):** Users & roles, Departments & approvers, Access/logo/requests, Lists & settings, Memos, Data Manager (Records, Trash, Activity log, Backup).

## Who can do what
- **HR:** one central account. Approves new accounts, sets managers and admins, edits lists, posts memos, uses the Data Manager.
- **Direct manager / Admin (per department):** approve requests in order: Direct manager, then Admin, then HR.
- **Inventory approvers:** as many as HR chooses. Only they (and HR) decide stock out.
- **Employees:** see only the tiles HR allows (Employee Access).

## Phone and computer
The same site works on both. On a phone the menu becomes a slide-in drawer, pop-ups open as sheets from the bottom, and entry tables become one card per row. On a computer nothing changes.

## Public links (no sign-in for players or staff)
- Wheel: `https://<you>.github.io/<repo>/bybet/index.html?e=EVENTCODE`
- Game tracker: `https://<you>.github.io/<repo>/bybet/tracker.html?g=GAMECODE`
- Quiz Tournament: player `bybet/quiz.html?e=EVENTCODE`, leaderboard `bybet/quiz-leaderboard.html?e=EVENTCODE`, Station 1 `bybet/quiz-station.html?e=EVENTCODE`
Event Games admin is protected by the passcode (`ADMIN_PASSCODE` in Apps Script properties).

## Things to know
- A public GitHub Pages site can be seen by anyone with the link. Firebase web keys are meant to be public. The Firestore rules protect the data.
- Backup does not include private chats, saved forms, photos or signatures.
- The Activity log records Admin Console actions, not what employees do in their own forms.
