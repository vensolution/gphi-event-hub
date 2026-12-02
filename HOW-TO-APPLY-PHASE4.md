# Phase 4: Website Memos, Data Manager, Activity log, Backup

Changed files: `index.html` and `firestore.rules`. No Apps Script change.
This builds on the files you uploaded (Leave Application + Messages). It ALSO includes the Admin Console, Lists and Signature from the earlier step, so upload both files even if you have not applied those yet.

## Fix included: Messages was blank
Cause: the page already had an element named `v-msg` (the "Confirm your email" box), so Messages was drawn inside that hidden box. The Messages view is now named `v-chat`. Only `index.html` changed for this fix. If Messages was blank for you, upload this `index.html`, hard refresh (Ctrl+Shift+R), then open MESSAGES again.

## 1. Back up first
Copy your GitHub repo (or make a branch). Copy your current Firestore rules into a text file.

## 2. Upload to GitHub (same folders)
`index.html` and `firestore.rules`. Commit, wait 1 to 3 minutes, then Ctrl+Shift+R (phone: private tab).

## 3. Publish the rules (required)
Firebase console > Firestore Database > Rules > paste the whole `firestore.rules` > Publish.
New collections: `memos`, `memo_reads`, `activity`, `trash`, and `config/lists`.
HR can now also restore or correct records in the modules. Without the new rules you get "permission denied".

## 4. Admin Console (sign in as HR)
HR Forms > Admin Console. The bar at the top now has six buttons:
Users & roles | Departments & approvers | Access, logo & requests | Lists & settings | Memos | Data Manager

### Memos (new)
1. Open Memos. Type a Title and Details. Tick "Important" if needed. Press Post memo.
   - "Fill in the memo for this update" gives you a ready memo about the new features. Edit it, then post.
2. Everyone sees a pop-up "What's new" the next time they open the site. They press "Got it" and it does not show again for them.
3. Memos stay in PROFILE > "What's new". A red number on the PROFILE tile shows unread memos.
4. HR sees "x of y read" for each memo and can Edit or Delete it.

### Data Manager (new)
Tabs: Records | Trash | Activity log | Backup
- Records: choose a module (Inventory items, Stock history, Stock out requests, Returns, Assets/Links, Liquidation reports, Event liquidations, Schedules). Search. Click a record to fix its fields (for example a wrong quantity) and Save.
- Delete: moves the record to Trash (you are asked first). Nothing is lost.
- Trash: Restore puts it back. "Delete forever" cannot be undone.
- Activity log: who did what and when (Philippine Time): account edits, roles, lists, memos, deletes, restores and backups.
- Backup: "Download all data" gives one .zip with a CSV per module (opens in Excel) and a README.txt. Do this before big changes, and about once a week.

## 5. Quick test (about 10 minutes, use two accounts)
1. HR: post a memo. Employee account: refresh, you should see the pop-up. Press Got it. Open PROFILE > What's new.
2. HR: Data Manager > Records > Inventory items > open one > change qty > Save. Check Inventory shows the new number.
3. HR: delete a test record, open Trash, Restore it.
4. HR: open Activity log, you should see these actions.
5. HR: Backup > Download all data. Open the zip and a CSV.

## Known limits
- Changing or deleting Stock history does not change item quantities. To fix a quantity, edit the item.
- Data Manager edits simple fields (text, numbers, yes/no). Lists inside a record (like the items of a request) are shown read only.
- The Activity log records actions done in the Admin Console, not what employees do in their own forms.
- Backup does not include private chats, each person's saved forms, profile photos or signatures.
- Memos are shown in the website only (no email or phone push).
- Restoring a record brings back its saved data, but a record deleted a long time ago can be out of date with other records.

## Roll back
Put your backup files back in GitHub and republish your old rules. The new data (memos, trash, activity) stays in Firebase and does no harm.
