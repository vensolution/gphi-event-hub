# Changelog (V1 to V15)

Dates are the file dates in your packages. Phone-friendly notes are in the README.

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
