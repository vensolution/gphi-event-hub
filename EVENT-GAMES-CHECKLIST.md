# V14: Event Games changes, where they are and how to check them

V14 = V12 (everything, including Phase 5) kept whole. V13 "updated" was NOT used because it only has `index.html` and `firestore.rules`, and its `index.html` is missing the phone menu and the paper-style Leave Application form that V12 has.

## Which file holds what
| Change | File |
|---|---|
| Event Details tile beside Post Event Report | `bybet/admin.html` |
| Live events on top (green highlight) | `bybet/admin.html` |
| Event Data tab (Spin the Wheel and Physical Games): each game shows its own players, one per username | `bybet/admin.html` (reads the data your Apps Script returns) |
| Promoters: many promoters, photos shrunk, reorder with arrows, up to 20 photos each | `bybet/admin.html` |
| Send everything (Sheet, photos, Photo Documentation Doc, ONE Promoters Photo Doc, Event Details list), photos or "No photo (NA)" required | `bybet/admin.html` + Apps Script |
| Spin the wheel keeps playing when a prize is out of stock | `bybet/index.html` |
| Liquidation as its own tile, separate from Event Games | `index.html` + `firestore.rules` |
| Reserved quantity for stock out requests | `index.html` |

## What to upload
1. `index.html` (main folder)
2. `bybet/admin.html` and `bybet/index.html` (inside the `bybet` folder)
3. Apps Script: delete everything, paste `apps-script-COMPLETE-Post-Event-Report.gs`, then Deploy > Manage deployments > pencil > New version > Deploy. Check that ADMIN_PASSCODE and GEMINI_API_KEY are still in Script properties.
4. `firestore.rules`: no change since the last version. Publish it only if you have not published the Phase 4 rules yet.
Commit, wait 1 to 3 minutes, Ctrl+Shift+R (phone: private tab).

## Quick check (10 minutes)
- Event Games > open an event list: the live event is first and green. Each event has an Event Details tile beside Post Event Report.
- Physical Game Tracker > Event Data: each game shows a different player count. If every game shows the same numbers, the Apps Script is returning the wrong sheet tab. Send me that part of the script.
- Post Event Report: add 2 promoters with photos, press Send everything. In Drive you should see the Sheet, the Photo Documentation Doc, the Promoters Photo Doc and one photo folder.
- Wheel: make a test prize with quantity 1, win it with one player, then a second player should still get a prize.

## Not verified here
I cannot reach your Google Drive, Sheets or Apps Script, so the Drive output and the Sheet data were not run against your real accounts.
