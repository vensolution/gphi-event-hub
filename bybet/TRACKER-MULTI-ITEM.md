# Physical Game Tracker: several items per player (V18)

## What staff see
Step 2 is now tap-to-select. Tap every prize the player won, set the quantity with - / +, then tap REVIEW & SAVE. One confirmation lists all items. "No merch" still works on its own.

## What goes to the Google Sheet
One row per item in `PHYSICAL GAME TRACKER - DATA` (same columns as before: same time and player on each row). Event Data, Post Event Report and the quiz Station 1 check count players by username, so they keep working. Void works per row.

## Works with your current Apps Script right away (fallback)
If the script has no `trackmulti` action, `tracker.html` saves item by item with the existing `track` action. The 1st item runs the normal duplicate check. The 2nd item onward is sent with `force:true`.
Limits of the fallback: it is NOT all-or-nothing (if item 2 fails, item 1 is already saved; staff see which were saved and only the rest are re-sent), and it needs `force:true` to skip the duplicate check in your script. Test with one player and two items before the event.

## Recommended: add `trackmulti` to the Apps Script (all-or-nothing)
Request (POST):
`{ action:'trackmulti', g, username, fullname, age, contact, team, note, force, items:[{merch,qty},...] }`

The handler should, under one LockService lock:
1. Run the same duplicate check as `track` (unless `force` is true).
2. Check stock for EVERY item first. If any item is short, write nothing and return `{error:'<merch>: only N left of ...'}`.
3. Write one row per item with the same timestamp, and reduce stock.
4. Return `{ok:true, items:[{merch,qty},...], list:<same merch list that track returns>}`.
Duplicate player: `{duplicate:true, field:'username'|'contact'}` (same as `track`).
