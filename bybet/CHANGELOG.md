# Changelog (V1 to V18)

Dates are the file dates in your packages. Phone-friendly notes are in the README.

## V18: Physical Game Tracker, several items per player
- Step 2 is tap-to-select: pick many prizes, set the quantity on each (capped at stock), review once, save once. "No merch" stays separate.
- Still recorded to the Google Sheet: one row per item, same columns. Void works per row.
- Sends one `trackmulti` request; if the Apps Script does not know it yet, it falls back to saving item by item with `track` (see `docs/TRACKER-MULTI-ITEM.md`).
- Files: `bybet/tracker.html`, `docs/TRACKER-MULTI-ITEM.md`.

## V17: Station 1 comes from your Spin the Wheel / Game Tracker sheet
- **No second registration.** The quiz reads your "SPIN THE WHEEL / GAME TRACKER BACK END" sheet (tabs `SPIN THE WHEEL - DATA` and `PHYSICAL GAME TRACKER - DATA`, read only). A player who is in either tab for the event is DONE. Only username + full name are read, never contact numbers. Voided tracker entries do not count.
- **Admin:** new field "Station 1 event name(s)" with a "Find event names in the sheet" picker (empty = any event).
- **New staff START page** `bybet/quiz-start.html?e=CODE` (separate link, station PIN): Station 1 count from the sheet, rounds, START / End round, rules, TV links. The old Station 1 page is now only a **manual override** for someone who played but is not in the sheet.
- **Leaderboard page shows the join QR** (top right).
- **TV: live rising podium** during questions and between them: the pedestals grow as scores change; podium after each round and at the end.
- New: `tests/quiz-sheet.test.js` (28 checks), `tests/e2e_v16.py` now covers the sheet, START page and QR.
- **Redeploy the quiz Apps Script** (paste `quiz-tournament.gs`, New version). The script must run under the Google account that can open the BACK END sheet; otherwise set Script property `WHEEL_SHEET_ID`.

## V16: Quiz Tournament, Kahoot-style (Station 2 of the passport)
- **Join with name or username.** Players scan the QR on the TV and type their name or ByBet username. No Participant ID. If Station 1 is not marked DONE they see: go to Station 1 first.
- **Station 1 page = one tap.** Staff type name + username (contact optional) and tap DONE, then stamp the paper passport. Already-registered people are marked DONE from the list.
- **Different questions order for every player** (and different answer order), so nobody can copy a neighbour. Same timeline for everyone, so rounds still stay in sync.
- **Leaving the quiz page = disqualified** (switch tab/app/lock screen during a running round). The server decides, it is logged as `system/auto`, and the admin can reinstate with a reason. Switch off per tournament in settings.
- **No ties.** Ranking was already unique; it is now also tested with 12 players who all score the same.
- **Smoother rounds.** Phones run the timer themselves and fetch the next question 2 s early (shown only when it opens); answers are written without the global lock; per-player answers and the board are cached; a board recalculation never stampedes. 30 phones answering at the same moment cost ~0 sheet reads per answer.
- **New TV screen** `bybet/quiz-host.html?e=CODE` (add `&kiosk=1` for the LED wall): QR + live player count + names, countdown, timer ring + "answered" counter, Top 5 between questions, podium after each round, final podium with confetti. Optional sound.
- **Game-style phone page**: big colour answer buttons, tap to answer, instant feedback.
- Files: `quiz-tournament.gs`, `bybet/quiz.html`, `bybet/quiz-host.html` (new), `bybet/quiz-station.html`, `bybet/quiz-admin.js`, `tests/quiz-v16.test.js`, `tests/e2e_v16.py`, `docs/QUIZ-V16-GUIDE.md`.
- **Redeploy the quiz Apps Script** (paste the new `quiz-tournament.gs`, Deploy > Manage deployments > New version). The link and the Sheet stay the same.

## Nov 20: original setup
HR Forms, Inventory, Assets/Links, Event Games. Files unchanged since: `firebase-config.js`, `bybet/tracker.html`, `bybet/config.js`, `bybet/sw.js`, logo, `.nojekyll`.

## Nov 24-25 (V2-V4)
- Liquidation tile (expenses, totals, print, Copy for Google Sheet, CSV) and Google Sheet sync (`liquidation-config.js`, `liquidation-sync.gs`).
- Event Games: live events first, Event Details tile, Event Data tab, event location, Promoter's Details.
- Assets/Links: "who opened this link" log. HR Forms: draft autosave, Overtime without Official Business, printable forms show saved details only.
- Public wheel (`bybet/index.html`): when a prize runs out the wheel refreshes, drops it and keeps spinning.
- Liquidation moved inside Event Games (one per event, `event_liquidations`, sheet tab `EVENT LIQUIDATION`).

## Nov 27-28 (V5-V10)
- `ui-extras.js`: Dark/Light mode, Philippine Time everywhere with a clock, Caps Lock warning, shared search box, button effects, bigger tap targets.
- Profile (photo, contact details, requests to change name or work details), HR logo change, Employee Access (features per person).
- Many promoters per report, each with photos and Doc. Event Data counts each game's own players.
- Inventory: several stock out approvers, Box and Label, returns after cancelled events, dashboard split into Merchandise, Event Supplies, Event Collaterals.
- Liquidation returned as its own tile, plus the per-event version in Event Games.

## Dec 2 (V11-V13)
- Admin Console: Users & roles, Departments & approvers, Access/logo/requests, Lists & settings, Memos, Data Manager (Records, Trash, Activity log, Backup zip).
- Signature on forms (draw or upload, print on/off).
- Leave Application and Messages (fix for the blank Messages screen).
- Inventory: stock out requests reserve the quantity immediately.
- Post Event Report: **Send everything** (Sheet, photos, Photo Documentation Doc, Promoters Photo Doc, Event Details list). Photos required, or tick "No photo (NA)". Numbered photo folder.
- Firestore rules for: `config/lists`, `chats`, `memos`, `memo_reads`, `activity`, `trash`, `stock_returns` and the earlier collections.

## Dec 3 (V14-V15)
- **Leave Application** now copies the paper Leave Application Form: logo, Type of Leave 1-7 (Sick Leave Paid/Unpaid, Condolence, Casual, SIL, Emergency, Maternity, Others), 3 date rows with Approved by Department Supervisor/Manager and HR, Note, Notes/Remarks, Reason. Type is chosen per row. Two copies per page (HR and Employee).
- **Messages fix:** "Could not start chat: permission-denied" when starting a new one-to-one chat.
- **ByBet New game:** Event name + Event location (saved as "Event Name - Event Location").
- **Phone layout:** slide-in menu, bottom-sheet pop-ups, one card per row for entry tables. Computer layout unchanged.
- **V15:** version label in the sidebar and login page now says "Event Hub V15", so you can see the update arrived. Complete guides added.

## Quiz Tournament (add-on to V15)
- **New:** Quiz Tournament in ByBet Admin (new tile): Station 1 registration + qualification, QR joining, rounds of 3+ players, server-side scoring, no-tie ranking, live LED-wall leaderboard, final results, audit log, CSV export. Own Apps Script (`quiz-tournament.gs`), link in `bybet/quiz-config.js`. Guide: `docs/QUIZ-TOURNAMENT.md`.
- **Changed:** `bybet/admin.html` (tile + view + 3 script lines), `bybet/sw.js` (quiz pages excluded from the wheel's offline cache, cache `spin-v13`).
- Not changed: HR site, Firestore rules, wheel, tracker, Post Event Report, Liquidation.
