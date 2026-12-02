# Phase 3: Admin Console + Form Signature
(also includes the earlier Leave Application and Messages from the previous step)

Changed files: `index.html` and `firestore.rules`. No Apps Script change.

## 1. Back up
Copy your GitHub repo (or make a branch). Copy your current Firestore rules into a text file.

## 2. Upload to GitHub (same folders)
`index.html` and `firestore.rules`. Commit, wait 1 to 3 minutes, Ctrl+Shift+R (phone: private tab).

## 3. Publish the rules (required)
Firebase console > Firestore Database > Rules > paste the whole `firestore.rules` > Publish.
New in this phase: `config/lists` (HR edits the lists, approved members read them). Also included: `chats` (Messages).
Without this, Lists & settings and Messages show "permission denied".

## 4. Test: Admin Console (sign in as HR)
Sidebar > HR Forms > "Admin Console". A bar at the top has four buttons:
1. Users & roles (new): search anyone. "Edit / roles" lets you
   - change name, ID number, position, department,
   - make the person Direct manager or Admin of a department (the old person is replaced after you confirm),
   - tick "Inventory approver" (add as many as you need),
   - turn the account off or back on (a turned-off person cannot use the system).
2. Departments & approvers: the old HR Admin page (approve new accounts, add departments).
3. Access, logo & requests: the old Employee Access page (features per person, logo, profile requests).
4. Lists & settings (new): add or remove Inventory categories, box labels, units, the Low stock level, and Leave types. Built-in items are greyed. Members get the change when they refresh.

## 5. Test: Form signature (any employee)
1. PROFILE > "My signature on forms". Draw with finger or mouse, press "Save drawn signature" (or upload a picture of your signature).
2. Open the Official Business, Rest Day Duty and Leave Application tabs. Your signature prints above your name / on the "Employee signature" line.
3. Untick "Print my signature on my forms" to hide it. "Remove saved signature" deletes it. Only you can see it.

## 6. Test: Leave Application and Messages
See the earlier steps: Leave Application card in Encode / Request, and the MESSAGES tile (use two accounts).

## Known limits
- Roles are: HR (one account), Direct manager and Admin per department, Inventory approvers, and employees. A second HR account is not possible (the rules protect the one HR account).
- Turning an account off does not delete its data.
- Removing a category or leave type does not change old records.
- The signature is not printed on the Overtime and Change Schedule forms, because those forms have no employee signature line. Approver signatures are not added.
- The Leave form layout is still based on your text list. Send the paper form photo to match exactly.

## Roll back
Put your backup files back in GitHub and republish the old rules.
