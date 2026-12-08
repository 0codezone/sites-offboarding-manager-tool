# Site Offboarding Manager (Local Web Application)

A local, offline-first browser web application for managing website offboarding records, domains, URLs, DNS/Cloudflare/Route53 state, monitoring, Excel import/export, and 90-day deletion tracking.

## Features

- **Runs in Your Browser on `localhost`**: No desktop installer or Electron window—access the full dashboard directly in Chrome, Edge, or any modern browser.
- **100% Local SQLite Storage**: Uses an embedded SQLite database (`offboarding.db`) stored locally at `%USERPROFILE%\.site-offboarding-manager\offboarding.db` (or `OFFBOARDING_DATA_DIR`). No cloud databases or external servers required.
- **Spreadsheet-Like Site Manager**: 18-column Excel-style table with sticky domain/actions columns, horizontal scrolling, column sorting, pagination, multi-field search (domain, ticket, URLs), and filters (Cloudflare plan, zone, Route53, monitoring, 90-day status, creation/due date ranges).
- **Automatic 90-Day Calendar Tracking**:
  - `Deletion Due Date = Offboarding Creation Date + 90 calendar days`
  - Statuses: `Monitoring` (> 15 days), `Upcoming Deletion` (1–15 days), `Deletion Due` (today), `Overdue` (past due), and `Deleted` (only after explicit manual confirmation).
  - Never automatically deletes websites or database rows.
- **Startup & Browser Reminders**: In-app summary modal on launch for due/overdue sites (plus a "Review Reminders" button) and optional browser Notification API alerts.
- **Excel Import & Export (`.xlsx` / `.xls`)**:
  - Browser file upload with worksheet picker, smart column auto-mapping + manual override, unmapped column preservation in Notes, duplicate domain detection, 3 import modes (`Add New Records Only`, `Update Existing + Add New Records`, `Skip Duplicates`), validation preview, and `.xlsx` downloads (All, Filtered, Pending Deletion, Deleted).
- **Backup & Restore**: Download `.json` or `.db` SQLite backups in your browser (a copy is also saved locally), and validate/restore from `.json` or `.db` files with automatic `pre-restore-*.db` safety backups.

## Running from VS Code

### Option 1: Development Mode (Vite + Local API Server)
```powershell
npm.cmd run dev
```
Open your browser to: **http://localhost:5173**

### Option 2: Single-Server Production Mode
```powershell
npm.cmd run build
npm.cmd start
```
Open your browser to: **http://127.0.0.1:3001**

*(If PowerShell blocks `npm` scripts due to execution policy, use `npm.cmd` as shown above.)*

## Running Automated Tests

```powershell
npm.cmd test
```

## Database & Backup Locations

- **SQLite Database**:
  `%USERPROFILE%\.site-offboarding-manager\offboarding.db`
  *(Shown in **Settings → Local Storage & Application Info**. Override directory with `OFFBOARDING_DATA_DIR`.)*
- **Backups**:
  Local backup copies and automatic `pre-restore-*.db` safety backups are saved in `%USERPROFILE%\.site-offboarding-manager\backups` (configurable in **Settings**), and backups also download directly through your browser.

## How to Import Your Existing Excel Spreadsheet

1. Open **Import / Export** from the sidebar.
2. Click **Select Excel File** and choose your `.xlsx` or `.xls` workbook.
3. Choose the worksheet and review the auto-detected **Column Mapping** (ensure **Domain Name** and **Offboarding Creation Date** are mapped; any extra columns can be preserved automatically in **Notes**).
4. Choose how duplicates (matched by normalized domain) should be handled (`Add New Records Only`, `Update Existing + Add New Records`, or `Skip Duplicates`).
5. Review the live validation summary and preview table, then click **Review & Commit Import** and confirm.
