# Phase 5: Reserved stock out + one-button Post Event Report

Changed files:
- `index.html`  (Inventory: stock out requests reserve the quantity)
- `bybet/admin.html`  (Post Event Report: Send everything, mandatory photos)
- `apps-script-COMPLETE-Post-Event-Report.gs`  (photo folder, 2 Docs)

`firestore.rules` does NOT change. Do not republish the rules.

## What changed

### A. Inventory: stock out
1. When an employee sends a stock out request, the quantity is reserved right away. The "available" number everyone sees drops immediately, even before the approver decides.
2. The real stock (qty) only drops when the approver approves.
3. Rejected or cancelled request: the reserved quantity goes back.
4. An employee cannot request more than what is left (stock minus reserved).
5. The approver sees "x reserved by pending requests" under the stock number. The Inventory dashboard shows "x reserved" beside the quantity.
6. Requests that were already pending before this update are not reserved (they keep working as before).

### B. Post Event Report: Send everything
Result for every event (all inside the existing event folder, the one named like the report):
- Google Sheet (outside the photo folder)
- Google Doc 1: `..._PHOTO_DOCUMENTATION` (report photos, outside the photo folder)
- Google Doc 2: `Promoters Photo` (all promoters, outside the photo folder)
- Photo folder: named like the report files (without `_POST_EVENT_REPORT`), contains ONLY the report photos, numbered 01.jpg, 02.jpg...

1. "Create the Google Doc" button is gone. Send everything now does: Sheet, photos, Photo Documentation Doc, Promoters Photo Doc, Event Details list.
2. Photos are mandatory: the Photos tab needs at least one photo or the "No photo (NA)" tick. Every promoter needs at least one photo or their own "No photo (NA)" tick. Sending is blocked with a message until then.
3. With NA, the Doc shows "NA" in place of the photos.
4. The promoter photos are uploaded to a temporary folder only to build the Doc. That temporary folder is deleted automatically after the Doc is made.
5. Old loose photos (01.jpg, 02.jpg...) left beside the Sheet by the previous version are moved to Trash on the next Send of that report.
6. The "Folder file" link in Event Details now opens the photo folder.

## 1. Back up first
Copy your GitHub repo (or make a branch). Copy your current Apps Script code into a text file.

## 2. Update Apps Script (required for part B)
1. Open your Apps Script project > Code.gs > delete everything.
2. Paste the whole `apps-script-COMPLETE-Post-Event-Report.gs`.
3. Deploy > Manage deployments > pencil > Version: New version > Deploy. (The web app link stays the same.)
4. If Google asks for permissions again, accept.

## 3. Upload to GitHub (same folders)
- `index.html` (main folder)
- `bybet/admin.html` (inside the `bybet` folder)
Commit, wait 1 to 3 minutes, then Ctrl+Shift+R (phone: private tab).

## 4. Quick test (about 10 minutes, use two accounts)
Inventory:
1. Employee: Inventory > Request stock out. Pick an item (for example 50 available), ask for 10, send.
2. Employee: open the list again. The item now says 40 available. The Inventory dashboard shows "10 reserved".
3. A second employee also sees 40 available.
4. Approver: the request shows "10 reserved by pending requests". Press Reject. Availability goes back to 50.
5. Send another request for 10 and press Approve. Stock is now 40 and reserved is 0.
6. Send another request for 5, then cancel it as the employee. Availability goes back to 40.

Post Event Report:
1. Open a Post Event Report. Leave Photos empty and press Send everything. You should get "Add at least one event photo, or tick No photo (NA)".
2. Add 3 photos. Leave the promoter without photos and without NA. Press Send everything. You should get "Add a photo or tick NA for Promoter 1".
3. Add a promoter name and 2 photos, press Send everything. All steps tick green.
4. Open Google Drive, the event folder. You should see: the Sheet, the Photo Documentation Doc, the Promoters Photo Doc, and one photo folder with 01.jpg, 02.jpg, 03.jpg only. No temporary folder.
5. Send again: the same files are replaced, no duplicates.
6. Try a test with both NA ticks: both Docs are made and show "NA".

## Known limits
- Reserved quantity is kept in the item itself ("reserved"). If it ever looks stuck, HR can set it to 0 in Admin Console > Data Manager > Inventory items.
- Two people sending requests at the exact same second could both reserve the last pieces. The approver still sees "not enough" and can reject.
- Event photos are limited to 20 and promoter photos to 20 each, as before.
- If you send a report with NA for event photos, no photo folder is created.

## Roll back
Put your backup `index.html`, `bybet/admin.html` back in GitHub and your old Apps Script code back, then redeploy a new version. Extra "reserved" values in Inventory do no harm.
