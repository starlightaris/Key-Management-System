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
| ADM001   | `Admin@123` | Admin, Head Office           |
| EMP101   | `Staff@123` | Nadia Perera, Main Street    |
| EMP102   | `Staff@123` | Kasun Silva, Main Street     |
| EMP103   | `Staff@123` | Amara Fernando, Main Street  |
| EMP201   | `Staff@123` | Dinesh Kumar, Lakeside       |
| EMP202   | `Staff@123` | Farah Nazeer, Lakeside       |
| EMP301   | `Staff@123` | Sanjay de Silva, IT          |
| EMP104   | `Staff@123` | Waiting for approval         |
| EMP203   | `Staff@123` | Deactivated                  |

## Test QR codes

- In the app: **Test QR codes** on the sign-in screen (printable).
- As image files: the `test-qr` folder. Recreate with `npm run qr`.

| Code         | Key               | Starting state                      |
| ------------ | ----------------- | ----------------------------------- |
| BR001-VLT-A  | Main Vault Key A  | Held by EMP101                      |
| BR001-VLT-B  | Main Vault Key B  | In storage                          |
| BR001-CSH-01 | Cash Cabinet      | EMP103 is transferring it to EMP101 |
| BR001-ATM-01 | ATM Cassette Room | In storage                          |
| BR001-ENT-01 | Front Entrance    | Held by EMP102                      |
| BR002-VLT-A  | Vault Key A       | Held by EMP201                      |
| BR002-VLT-B  | Vault Key B       | Held by EMP202                      |
| BR002-ENT-01 | Front Entrance    | Held by EMP201, overdue             |
| DP010-SRV-01 | Server Room       | In storage                          |

Hold the QR up to the webcam from your phone, or print it at 4 cm or larger. Scanning
is the only way to check a key in or out, so have one of these ready.

## Suggested demo

Open two tabs: each tab has its own sign-in, and both share the same data.

1. **Accept a handover.** As EMP101, press Take key, show `BR001-CSH-01`, then Accept.
   The sample handover expires 10 minutes after a reset, so reset just before.
2. **Dual custody.** As EMP101, press Take key and show `BR001-VLT-B`. Taking it is refused.
3. **New user.** Request access, then approve it as ADM001.
4. **New key.** As an employee, request a key. As ADM001, approve it and print its tag.
5. **Accountability.** As ADM001, open Overview, then any key to see its history.

**Reset demo data** on the sign-in screen restores the starting state.

## Export

**Activity log > Export CSV** (admin) downloads the entries currently shown, so the
search and branch filters apply. The file opens in Excel.

## Rules the demo enforces

- A transfer moves responsibility only when the receiver scans and accepts.
- A transfer not accepted within 10 minutes expires, and the sender stays responsible.
  Change `TRANSFER_MINUTES` in `src/data/rules.ts` to adjust it.
- Taking, returning and accepting a key need the QR scanned by the camera.
- One person cannot hold two vault keys of the same branch.
- A key still out after closing time is flagged overdue.
- A user holding a key cannot be deactivated.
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
