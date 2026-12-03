# How to apply V15 (step by step)

V15 includes everything from every earlier version. You can upgrade from ANY older version by following this one guide. You do not need the older guides (they are kept in `docs/older-guides/`).

Time needed: about 30 minutes, plus 10 minutes of testing.

## What you will update
| Where | What | Needed? |
|---|---|---|
| GitHub | all files in this folder | Yes |
| Firebase | `firestore.rules` | Yes (Messages, Memos, Admin Console and Data Manager need it) |
| Google Apps Script | `apps-script-COMPLETE-Post-Event-Report.gs` | Yes (Post Event Report, Event Data, photos, Docs) |
| Google Apps Script (Liquidation sync) | `liquidation-sync.gs` | Only if you use the Liquidation Google Sheet sync |

## 1. Back up first
1. GitHub: make a copy of your repo or create a branch called `backup-before-v15`.
2. Firebase console > Firestore Database > Rules: copy the current rules into a text file.
3. Apps Script: copy your current code into a text file.
4. Website: sign in as HR > HR Forms > Admin Console > Data Manager > Backup > Download all data (if your current version has it).

## 2. Upload to GitHub
1. Open your repository > Add file > Upload files.
2. Upload EVERYTHING in this folder, keeping the structure:
   - main folder: `index.html`, `ui-extras.js`, `firebase-config.js`, `firestore.rules`, `liquidation-config.js`, `liquidation-sync.gs`, `apps-script-COMPLETE-Post-Event-Report.gs`, `README.md`, `CHANGELOG.md`, `HOW-TO-APPLY-V15.md`, `MEMO-V15.txt`, `.nojekyll`
   - `bybet` folder: `admin.html`, `index.html`, `tracker.html`, `config.js`, `sw.js`, `logo.webp`
   - `docs` folder: the older guides (optional)
3. Keep your own links in these two files. They already contain your Apps Script addresses. Do not replace them with blank ones:
   - `bybet/config.js` (wheel and admin Apps Script link)
   - `liquidation-config.js` (Liquidation sync link)
   If you are unsure, upload V15 and check that both files still show your `https://script.google.com/macros/s/.../exec` links.
4. Commit. Wait 1 to 3 minutes.
5. Open the website and press Ctrl+Shift+R (phone: open a private tab). The sidebar and login page should say **Event Hub V15**. If they still say v2.0, the new files are not live yet.

## 3. Publish the Firestore rules (required)
1. Firebase console > Firestore Database > Rules.
2. Select everything, delete, paste the whole `firestore.rules`.
3. Press Publish. Wait about a minute.
Without this you will see "permission-denied" in Messages, Memos, Admin Console and Data Manager.

## 4. Update the Apps Script (required for Event Games)
1. Open your Apps Script project > Code.gs > Ctrl+A > Delete.
2. Open `apps-script-COMPLETE-Post-Event-Report.gs`, copy all, paste.
3. Project Settings > Script properties: check `ADMIN_PASSCODE` is still there (and `GEMINI_API_KEY` if you use "Improve writing").
4. Save. Deploy > Manage deployments > pencil > Version: New version > Deploy. The web app link stays the same.
5. If Google asks for permissions, accept.

If you use the Liquidation sheet sync, do the same with `liquidation-sync.gs` in the Apps Script bound to the liquidation Google Sheet, then paste its `/exec` link in `liquidation-config.js`.

## 5. Post the memo
Sign in as HR > HR Forms > Admin Console > Memos. Open `MEMO-V15.txt`, paste the TITLE and DETAILS, tick Important if you like, press Post memo. Everyone sees a "What's new" pop-up the next time they open the site.

## 6. Test (about 10 minutes, use two accounts: HR and an employee)
Sign-in and look
1. Login page and sidebar say Event Hub V15.
2. Tap the moon or sun: Light/Dark switches and is remembered.
3. The top bar shows Philippine Time.
4. On a phone: the menu opens from the left, pop-ups open from the bottom.

HR Forms
5. Encode / Request > Leave Application. Add a row: choose Sick Leave > Paid, set dates. Save, then open the Leave Application tab. You should see two copies (HR COPY and EMPLOYEE COPY), the logo, Type of Leave 1 to 7 with the used type circled and Paid crossed, the date table with 3 rows, Note, Notes/Remarks and Reason. Print preview at 100%, margins none.
6. PROFILE > My signature on forms: draw and save. It prints on the forms.

Messages
7. MESSAGES > + New > pick one person > Start chat. It opens (no "permission-denied"). Send a message from the other account. Try a group of two or more.

Inventory
8. Employee: Stock Out request of 10 from an item with 50. Availability drops to 40 right away. Approver rejects: back to 50. Request again and approve: stock is 40.

Admin Console (HR)
9. Users & roles, Lists & settings, Memos, Data Manager (Records, Trash, Activity log, Backup) all open. Delete a test record, restore it from Trash.

Event Games
10. Event Games > ByBet Admin (passcode) > Games > New game. You see Event name and Event location. Save: the game shows as "Event Name - Event Location".
11. The live event is first and green. Each event has an Event Details tile beside Post Event Report.
12. Event Data tab: each game shows its own player count. If every game shows the same numbers, the Apps Script is reading the wrong sheet tab.
13. Post Event Report: leave photos empty > Send everything: it asks for a photo or "No photo (NA)". Add 2 promoters with photos and send. In Drive, the event folder shows the Sheet, the Photo Documentation Doc, the Promoters Photo Doc and one numbered photo folder.
14. Wheel: make a test prize with quantity 1. Player 1 wins it, player 2 still gets a prize (the wheel drops the finished prize and keeps going).

## If something is wrong
| What you see | What to do |
|---|---|
| Still says v2.0 or old screens | GitHub files not live yet. Wait, then Ctrl+Shift+R. On phone use a private tab. Check the files are in the right folders |
| "permission-denied" anywhere | Publish `firestore.rules` (step 3). Make sure you pasted the whole file |
| "Could not start chat: permission-denied" | V15 already has the fix. If it still shows, publish the rules and hard refresh |
| Messages blank | Upload the V15 `index.html` and hard refresh |
| Post Event Report or Event Data errors | Redo step 4 (paste the whole script, New version). Check `ADMIN_PASSCODE` |
| Wheel or admin cannot reach the server | Check the link in `bybet/config.js` matches your current Apps Script deployment |
| Liquidation does not reach the sheet | Check the link in `liquidation-config.js`, and deploy `liquidation-sync.gs` as a Web app (Execute as: Me, Access: Anyone) |
| An account cannot sign in | Admin Console > Users & roles: check the account is active |

## Known limits
- Roles: one HR account; Direct manager and Admin per department; Inventory approvers; employees. A second HR account is not possible.
- Reserved stock is kept in the item. If it looks stuck, HR can set it to 0 in Data Manager > Inventory items.
- Two people requesting the last pieces at the same second could both reserve. The approver can reject.
- Event photos max 20, promoter photos max 20 each.
- Changing Stock history in Data Manager does not change item quantities. Edit the item instead.
- Backup does not include private chats, saved forms, profile photos or signatures.
- The Leave form prints 3 rows per page. More rows print on extra pages.
- Admin Console > Lists > Leave types still controls the dropdown. Types that are not on the paper form print under "7. Others". For an exact match use: Sick Leave, Condolence Leave, Casual Leave, SIL, Emergency Leave, Maternity Leave.

## Roll back
Put your backup files back in GitHub, paste your old rules in Firebase and your old script in Apps Script, then deploy a new version. New data (memos, chats, trash) stays in Firebase and does no harm.
