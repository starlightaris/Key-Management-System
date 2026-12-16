# KeyTrack (demo)

Physical key custody tracking for a bank. Demonstration only: there is no server,
and all data is sample data kept in your browser.

## Run

```powershell
npm install
```

```powershell
npm run dev
```

Then open http://localhost:5173

## Test accounts

Demo values only. The sign-in screen can fill them in for you.

| Staff ID | Password    | Who                          |
| -------- | ----------- | ---------------------------- |
| ADM001   | `Admin@123`   | Head Office                  |
| MGR101   | `Manager@123` | Branch manager, Colombo Fort |
| MGR201   | `Manager@123` | Branch manager, Kandy        |
| EMP101   | `Staff@123`   | Nadia Perera, Colombo Fort   |
| EMP102   | `Staff@123`   | Kasun Silva, Colombo Fort    |
| EMP103   | `Staff@123`   | Amara Fernando, Colombo Fort |
| EMP201   | `Staff@123`   | Dinesh Kumar, Kandy          |
| EMP202   | `Staff@123`   | Farah Nazeer, Kandy          |

## Roles

- **Employee:** signs in, changes their password, takes and returns the keys assigned to
  them, and hands a key to its other assigned people. They see only their own keys and a
  history of those keys, not where the branch's other keys are. The transfer list shows everyone in
  the branch and highlights the assigned partner. Choosing anyone else turns the button into
  **Request approval**, which goes to the branch manager.
- **Branch manager** (one branch): creates employee accounts, deactivates or reactivates
  them, creates keys, chooses who each key is assigned to, and approves or rejects handovers
  outside the assigned people. Managers do not handle keys.
- **Head Office:** read-only overview, keys, people and activity log across every branch.
  Creates branch managers and can deactivate them.

There is no self sign-up. Accounts exist only because a manager or Head Office created them,
with a starting password they hand over.

## Test QR codes

The app shows only the QR and key name. The codes below are the image file names.

- In the app: **Test QR codes** on the sign-in screen (printable).
- As image files: the `test-qr` folder. Recreate with `npm run qr`.

| Code         | Key               | Starting state                      |
| ------------ | ----------------- | ----------------------------------- |
| CFB-VLT-A  | Main Vault Key A  | Held by EMP102. Assigned: EMP102                              |
| CFB-VLT-B  | Main Vault Key B  | In storage. Nobody assigned                                   |
| CFB-CSH-01 | Cash Cabinet      | EMP103 is transferring it to EMP101. Assigned: EMP103, EMP101 |
| CFB-ATM-01 | ATM Cassette Room | In storage. Nobody assigned                                   |
| CFB-ENT-01 | Front Entrance    | In storage. Nobody assigned                                   |
| KDY-VLT-A  | Vault Key A       | Held by EMP202. Assigned: EMP202                              |
| KDY-VLT-B  | Vault Key B       | In storage. Nobody assigned                                   |
| KDY-ENT-01 | Front Entrance    | Held by EMP201. Assigned: EMP201                              |

Hold the QR up to the webcam from your phone, or print it at 4 cm or larger. Scanning
is the only way to check a key in or out, so have one of these ready.

## Suggested demo

Open two tabs: each tab has its own sign-in, and both share the same data.

1. **Accept a handover.** As EMP101, press Take key, show the Cash Cabinet QR, then Accept.
   The sample handover expires 10 minutes after a reset, so reset just before.
2. **Own key only.** Press Take key and show the ATM Cassette Room QR. It is refused because
   Nadia is not assigned to it.
3. **New employee.** As MGR101, open Employees and create EMP105. Sign in as them and change
   the password under Account.
4. **Assigned partners and approval.** As EMP101, open Cash Cabinet and press Transfer. Amara
   is highlighted as the assigned partner. Pick EMP105 and the button becomes Request approval.
   As MGR101, approve it on Overview. As EMP105, scan the key and accept.
5. **New key.** As MGR101, open Keys, create one and tick EMP105, then print its tag.
6. **Audit.** As ADM001, open Overview, Keys and Activity. Everything is view only.

**Reset demo data** on the sign-in screen restores the starting state.

## Export

**Activity log > Export CSV** (admin) downloads the entries currently shown, so the
search and branch filters apply. The file opens in Excel.

## Branches

`src/data/branches.json` holds the branch list as abbreviation and full name. Edit that
file to add or rename a branch. The abbreviation starts each key code.

## Rules the demo enforces

- A transfer moves responsibility only when the receiver scans and accepts.
- A transfer not accepted within 10 minutes expires, and the sender stays responsible.
  Change `TRANSFER_MINUTES` in `src/data/rules.ts` to adjust it.
- Taking, returning and accepting a key need the QR scanned by the camera.
- One person holds one key at a time. An unanswered handover offer counts as a key.
- A key has one or more assigned people, but each person is assigned to one key only. To move
  someone, the manager takes them off their current key first.
- A key can be taken only by the people it is assigned to, and handed directly only to them.
  Anyone else needs the branch manager's approval first.
- A user holding a key cannot be deactivated. Deactivating someone takes them off their key.
- Employees handle only their own branch's keys.

## Hosting

`.github/workflows/deploy.yml` tests, builds and publishes the site to GitHub Pages
on every push to `master`. One-time setup: in the repository, **Settings > Pages >
Build and deployment > Source: GitHub Actions**.

Site address: https://starlightaris.github.io/Key-Management-System/

## Notes

- The camera needs `localhost` or HTTPS. To use it on a phone, host the output of
  `npm run build` (the `dist` folder) on any static HTTPS host.
- Data is per browser. A phone and a laptop do not share it.
- Passwords are stored unprotected in the browser, which is acceptable only for a demo.
  A real system needs a server, proper authentication and a tamper-proof audit log.
