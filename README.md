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
| EMP101   | `Staff@123` | Nadia Perera, Colombo Fort    |
| EMP102   | `Staff@123` | Kasun Silva, Colombo Fort     |
| EMP103   | `Staff@123` | Amara Fernando, Colombo Fort  |
| EMP201   | `Staff@123` | Dinesh Kumar, Kandy       |
| EMP202   | `Staff@123` | Farah Nazeer, Kandy       |
| EMP104   | `Staff@123` | Waiting for approval         |

## Test QR codes

The app shows only the QR and key name. The codes below are the image file names.

- In the app: **Test QR codes** on the sign-in screen (printable).
- As image files: the `test-qr` folder. Recreate with `npm run qr`.

| Code         | Key               | Starting state                      |
| ------------ | ----------------- | ----------------------------------- |
| CFB-VLT-A  | Main Vault Key A  | Held by EMP102                      |
| CFB-VLT-B  | Main Vault Key B  | In storage                          |
| CFB-CSH-01 | Cash Cabinet      | EMP103 is transferring it to EMP101 |
| CFB-ATM-01 | ATM Cassette Room | In storage                          |
| CFB-ENT-01 | Front Entrance    | In storage                          |
| KDY-VLT-A  | Vault Key A       | Held by EMP202                      |
| KDY-VLT-B  | Vault Key B       | In storage                          |
| KDY-ENT-01 | Front Entrance    | Held by EMP201, overdue             |

Hold the QR up to the webcam from your phone, or print it at 4 cm or larger. Scanning
is the only way to check a key in or out, so have one of these ready.

## Suggested demo

Open two tabs: each tab has its own sign-in, and both share the same data.

1. **Accept a handover.** As EMP101, press Take key, show the Cash Cabinet QR, then Accept.
   The sample handover expires 10 minutes after a reset, so reset just before.
2. **One key at a time.** After accepting, press Take key and show the ATM Cassette Room QR. Taking it is refused.
3. **New user.** Request access, then approve it as ADM001.
4. **New key.** As an employee, request a key. As ADM001, approve it and print its tag.
5. **Accountability.** As ADM001, open Overview, then any key to see its history.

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
