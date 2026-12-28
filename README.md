# Darul Ma'rifah Academy — Result Slip & Staff Portal

A bilingual (English / Arabic) student result checker and a protected staff portal, built with Next.js 15. All data stays in the school's Google Sheet.

- **Public page**: `/result?token=DMA-2026-012` shows one printable A4 result slip. No link to it from the home page.
- **Hidden staff login**: `/login` — the admin and teachers log in here.
- **Admin panel**: `/admin` — classes, subjects, teachers, sessions, school settings.
- **Result entry**: `/teacher` — admin and teachers enter marks.
- **Teacher dashboard**: `/teacher/dashboard` — each teacher sees their classes, terms and how many students still need marks.
- **Result entry status**: `/teacher/status` — lists every class and term with the students who still have empty marks, and a link to fix each one.
- **Broadsheet**: `/broadsheet` — one printable table for one class and one term: every student, subject totals, total, average and grade.
- **Result tokens**: `/admin/tokens` — admin page that lists every student result token for printing, with a CSV download.

## Features

### Result slip (`/result`)
- Prints on one A4 page, English and Arabic side by side.
- No position in class. Averages are capped at 100%.
- A subject with empty CA and Exam is hidden.
- Attendance row: School opened, Times present, Attendance %, and Next term begins.
- The slip shows the current session and prefers its **active term** when the student has marks there. Otherwise it shows the latest term with marks.
- The public slip reads the sheet directly, so it works even when the portal bridge is offline.

### Admin panel (`/admin`)
- **Classes & subjects**: create classes, rename a class, delete a class, set the stage (SS, JSS, Primary, Nursery), pick the subjects each class shows. Delete a class removes it from the portal and from teachers; student rows stay in the sheet. Renaming a class also updates the class name in the session sheets and moves its teachers and promotion choices to the new name.
- **Subjects**: create a subject and choose its class from the dropdown; this adds two columns (`NAME CA`, `NAME Exam`) to the sheet and turns the subject on for that class only. Tick or untick it later in the class list. Rename a subject (this updates the sheet column headers) or delete it (this hides it on every class and on the slip; its columns and marks stay in the sheet). Creating a subject with the same name again brings it back. A subject that exists in the sheet but is missing from the portal config is added automatically.
- **Teachers**: add, edit and remove teachers. Set their username, password and classes. Reset a teacher's password at any time (enter the new password twice).
- **Session**:
  - Every session is one sheet tab named after the session, and holds three terms: First Term, Second Term, Third Term.
  - Edit a session name (renames the sheet tab) and pick its active term.
  - Make a session current. The slip reads the current session.
  - Start the next term: copies students into rows for the next term with empty marks, and makes that term active.
  - Create a new session: tick students to promote, pick their new class, add new students. The new sheet starts with First Term and empty marks.
  - Delete a session. You must confirm first, because this deletes its sheet tab and all its results. The current session cannot be deleted: make another session current first. The only remaining session also cannot be deleted.
- **Settings**: number of times school opened, the date the next term begins, and the admin password.
  - The admin changes their own password here. Enter the current password, then the new one twice.

### Result tokens (`/admin/tokens`)
- Admin only. Lists every student result token in the workbook, grouped by session, with student name, admission number and class.
- A student with several term rows in one session is listed once.
- **Print list** prints a clean A4 portrait list with the school header.
- **Download CSV** (`/admin/tokens/csv`) downloads `result-tokens.csv` with the columns Session, Class, Admission No, Student Name, Token. The file starts with a byte-order mark so Excel shows Arabic names correctly.
- The admin panel nav has a **Tokens · رموز النتائج** link to this page.

### Teacher dashboard (`/teacher/dashboard`)
- Lists each session of the workbook, with the teacher's classes and the terms in the sheet.
- For each class and term it shows: students, students with all offered subjects filled, and students who still need marks.
- A student needs marks when at least one offered subject for that class has no CA and no exam yet.
- Each row links to result entry for that session, class and term, and to the broadsheet for that class and term.
- The admin sees all classes; a teacher sees only their classes.

### Result entry status (`/teacher/status`)
- Lists each session of the workbook, then every class and term.
- For each class and term it shows the students who still have at least one offered subject with no CA and no exam. Complete class and term show "All marks are complete".
- Each student has a **Fix** link that opens result entry for that session, class, term and student.
- The admin sees all classes; a teacher sees only their classes.

### Broadsheet (`/broadsheet`)
- Staff page (admin and teachers). Choose the session, class and term; it starts on the current session, your first class and the session's active term.
- One table lists every student of that class and term: name, admission number, each class subject total, total score, average and grade.
- Subject totals use the same rules as the result slip: CA + Exam, out of 100, and an empty subject shows a dash. The average is the mean of the subjects that have marks.
- Unticked class subjects are left out of the table. A teacher sees only their own classes.
- Prints on A4 landscape, with the school header, class, term and session.

### Result entry (`/teacher`)
- Flow: session → class → term → student → marks.
- The term starts on the session's active term.
- The teacher sees only the classes assigned to them. The admin sees all classes.
- Enter CA, Exam, times present, and a promotion choice for the next session.
- **Subjects for the class**: the page lists the subjects the class offers, each with a **Remove** button. Removing a subject hides it for that class on the entry form and on the slip; its columns and marks stay in the sheet. Use the **Add subject** dropdown to put a removed subject back. A class always keeps at least one subject. A teacher can do this only for their own classes; the admin can do it for any class.
- **Create a subject**: enter an English name (and an optional Arabic name). This adds two columns to the session sheet (`NAME CA`, `NAME Exam`) and turns the subject on for the selected class only. If the admin deleted the subject earlier, creating it with the same name restores it.

## How data is stored

The Google Sheet is the only database. Its layout is not changed.

- **Session tabs** (for example `Sheet1`, `2027-2028`): student rows with the meta columns and 23 subject pairs (CA, Exam). One tab holds all terms of a session.
- **`Portal` tab**: key/value rows with JSON. It holds `settings`, `subjects`, `classes`, `teachers`, `promotions` and `sessions`.

The portal writes through a small **Google Apps Script bridge** (`google-apps-script/Code.gs`) that runs inside the spreadsheet. Each call sends JSON with the bridge secret.

## Setup

### 1. Environment variables

Copy `.env.example` to `.env.local` (or add the variables in Vercel):

| Variable | Meaning |
| --- | --- |
| `GOOGLE_SHEET_ID` | The spreadsheet ID from its URL. |
| `GOOGLE_SHEET_TAB` | Tab used when no session is set yet (default `Sheet1`). |
| `GOOGLE_SHEET_CSV_URL` | Optional: published CSV link. |
| `PORTAL_SECRET` | Long random string that signs the staff login cookie. |
| `ADMIN_USERNAME` | Admin login name (for example `admin`). |
| `ADMIN_PASSWORD` | Admin login password (used until the admin changes it in Settings). |
| `PORTAL_BRIDGE_URL` | The Apps Script web app URL. |
| `PORTAL_BRIDGE_SECRET` | The same secret that is in `Code.gs`. |

### 2. Apps Script bridge

1. Open the school spreadsheet → **Extensions → Apps Script**.
2. Paste the content of `google-apps-script/Code.gs`.
3. Put the bridge secret in place of `PASTE_SECRET_HERE`. It must match `PORTAL_BRIDGE_SECRET`.
4. **Deploy → New deployment → Web app**. Execute as: **Me**. Who has access: **Anyone**.
5. Copy the web app URL into `PORTAL_BRIDGE_URL` and redeploy the site.

Without the bridge the public slip still works, but the portal cannot save anything and shows "storage not connected".

### 3. Run locally

```bash
npm install
npm run dev
```

Open http://127.0.0.1:3000, http://127.0.0.1:3000/login or http://127.0.0.1:3000/result?token=DMA-2026-012.

## Deploy

The site runs on Vercel (project `daarulmarifah-results`, live at https://daarulmarifah-results.vercel.app). Add the environment variables above for Production, then deploy. After a bridge or env change, redeploy.

## Project files

- `app/result` — public result slip and its config overlay.
- `app/login` — staff login page.
- `app/admin` — admin panel, and the result token list at `app/admin/tokens` with its CSV download route.
- `app/teacher` — result entry pages, the teacher dashboard (`app/teacher/dashboard`) and the entry status page (`app/teacher/status`).
- `app/broadsheet` — printable class broadsheet for one term.
- `app/api` — login, logout, admin and teacher actions.
- `lib/portal.ts` — config model, sessions, terms, classes, subjects.
- `lib/broadsheet.ts` — builds the broadsheet table for one class and term.
- `lib/tokens.ts` — collects student result tokens from every session sheet and builds the CSV.
- `lib/bridge.ts` — Apps Script bridge client and read/save helpers.
- `lib/sheet.ts` — CSV parsing and result lookup.
- `lib/sheet-layout.ts` — reads the sheet header row and maps columns.
- `lib/auth.ts` — password hashing (scrypt) and signed login cookie.
- `google-apps-script/Code.gs` — the Apps Script bridge code.
