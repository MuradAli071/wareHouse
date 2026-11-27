# Warehouse Asset Management System

This repository separates the React/Vite frontend from the Express backend.
The backend is the source of truth for warehouse asset records and photographs;
the frontend communicates with it through the REST API.

## Requirements

- Node.js 20.19+ or 22.12+ (Node.js 24 is also supported by Vite)
- npm
- VS Code (optional)

## Project layout

```text
frontend/
  src/
    components/       Reusable UI and layout components
    hooks/            Reusable React hooks
    pages/            Route-level views
    services/api/     Axios client and API modules
    utils/            Shared frontend utilities
backend/
  server.js
  src/
    app.js
    config/           Backend configuration
    controllers/      HTTP request handlers
    database/         SQLite connection and migration runner
      migrations/     Numbered SQL migrations
    middleware/       Express middleware
    repositories/     Parameterized database operations
    routes/           REST API route definitions
    services/         Asset API business logic
    utils/            Shared backend utilities
    uploads/          Local image-upload destination
```

## Setup on Windows

Run these commands from the repository root in the VS Code terminal (PowerShell
or Command Prompt):

1. `cd frontend` — enter the frontend project.
2. `npm.cmd install` — install React, Vite, Tailwind CSS, React Router, Axios,
   Lucide React, and the frontend build tooling.
3. `Copy-Item .env.example .env` (PowerShell), or
   `copy .env.example .env` (Command Prompt) — create local frontend
   configuration. `VITE_API_BASE_URL` points to the backend API and must end
   with `/api`.
4. `npm.cmd run dev` — start the Vite development server; open the URL it prints.
5. In a second terminal, `cd backend` — enter the backend project.
6. `npm.cmd install` — install Express, SQLite, Multer, CORS, dotenv, and the
   backend development tooling.
7. `Copy-Item .env.example .env` (PowerShell), or
   `copy .env.example .env` (Command Prompt) — create local backend
   configuration.
8. `npm.cmd run create-operator-credential` — interactively create an operator
   credential. The password is entered without being echoed; copy the emitted
   JSON object into `WAREHOUSE_OPERATORS_JSON` in `backend/.env`, wrapped in a
   JSON array. Repeat to create additional operators, using unique usernames.
9. `npm.cmd run dev` — start the Express API with automatic restarts. Use
   `npm.cmd start` to run it without the development watcher. The API intentionally
   refuses to start until at least one valid operator credential is configured.
10. In the backend terminal, run `npm.cmd test` to execute the foundation, database,
   and API integration checks.

The backend uses `DATABASE_PATH` from its `.env` file. Its default stores the
SQLite database under `backend/src/database/`. The database file is generated
when the backend starts and is excluded from version control.

The backend creates a `schema_migrations` table on startup and applies numbered
SQL files placed in `backend/src/database/migrations/`. The versioned migrations create the `assets` table, its newest-first listing
index, an image-path lookup index, and the optional structured warehouse
location, status, update timestamp, and movement-history fields. Existing asset
records are preserved when the new migration is applied; no sample records are
created.

## Asset API

All API responses use `{ "success": boolean, "message": string, "data": ... }`
for success, or `{ "success": false, "message": string }` for errors.

- `POST /api/assets` — create an asset using multipart form fields `assetId`,
  `category`, optional `zone`, `aisle`, `rack`, `shelfBin`, and `status`, and
  required `image` (JPG, JPEG, PNG, or WEBP; default 5 MB max). New assets
  default to `Available`; supported statuses are `Available`, `In use`,
  `Under repair`, `Missing`, and `Retired`.
- `GET /api/assets?page=1&limit=20` — list newest-first with totals and pagination; `limit` is capped at 100.
- `GET /api/assets/:id` — retrieve an asset by its numeric database ID.
- `PATCH /api/assets/:id` — update asset details and optionally replace its
  photograph. Leaving the image field out keeps the existing photograph.
- `GET /api/assets/:id/movements` — return location changes with the operator
  and timestamp; an initial location assignment is also recorded.
- `GET /api/assets/export` — download all asset records as formula-safe CSV,
  without exposing internal image paths.
- `GET /api/assets/search?assetId=...` — case-insensitive partial Asset ID search.
- `GET /api/dashboard/summary` — return global asset total, count created today,
  and distinct category count from SQLite. This route requires an operator
  session; “today” uses `WAREHOUSE_TIME_ZONE` (default `Asia/Karachi`).
- `DELETE /api/assets/:id` — delete one database record and only its associated
  uploaded image; a missing image file is tolerated.

The frontend uses these endpoints for the dashboard health check and recent
assets, paginated listings and Asset ID search, multipart asset registration
and editing, location/status display, movement history, CSV export, and asset
details. It does not keep a local asset copy. Dashboard totals come
from the database-backed summary endpoint; recent assets still come from the
paginated asset list.

## Appearance

The application keeps its existing blue-and-white design in Light mode. Use the
theme button on the sign-in page or navigation sidebar to switch to Dark mode;
the background, text, cards, forms, and navigation colors update together for
readability. The selected mode is saved in that browser on that device and
applies across the sign-in and authenticated pages.

## Operator access and security limits

The API requires a configured operator account for asset operations and image
retrieval. Operator credentials are stored as salted scrypt hashes in the
backend environment configuration; session cookies are HttpOnly and have an
eight-hour lifetime. Sessions are held in memory, so restarting the backend
signs out all operators. Login attempts are limited per client address in the
running process.

The default cookie settings (`SESSION_COOKIE_SECURE=true` and
`SESSION_COOKIE_SAME_SITE=strict`) expect HTTPS in a deployed environment.
For local HTTP development only, set `SESSION_COOKIE_SECURE=false`; the
application then uses `SameSite=Strict`. If the browser frontend and API are
on different sites, use HTTPS and set `SESSION_COOKIE_SAME_SITE=none` while
keeping `SESSION_COOKIE_SECURE=true`. Configure `CLIENT_ORIGIN` with the exact
frontend origin. CORS is not authentication or a network firewall.

This application does not provide password reset, operator management UI,
roles, or individual action audit logs. Restrict access to trusted warehouse
devices and networks, use HTTPS for non-local access, protect the `.env` file,
and arrange individual accounts and credential rotation operationally. The
current implementation is not a claim of production security or a substitute
for an organization-specific security review.

## Windows LAN production deployment

The production layout uses one Windows server: Express serves both the built
React application and the authenticated API on the same origin. Do not use the
Vite development server for production and do not configure router port
forwarding. Other authorized devices must be on the trusted warehouse LAN.

### Prerequisites and build

- Windows 10/11, PowerShell, and Node.js 20.19+ or 22.12+ (or Node.js 24).
- The existing `backend/.env`, configured operator credentials, and installed
  project dependencies. Never replace `.env` with `.env.example` during an
  update; that would remove the configured credentials.
- Reserve the server computer's LAN address in the router (DHCP reservation)
  before sharing the URL. The current address observed on this computer is
  `192.168.100.149`; it is DHCP-assigned and can change until reserved.

From the project root in PowerShell, build the existing frontend for same-origin
API access. The temporary environment override takes precedence over the local
development URL in `frontend/.env` and is not saved:

```powershell
Push-Location .\frontend
$env:VITE_API_BASE_URL = '/api'
npm.cmd run build
Remove-Item Env:\VITE_API_BASE_URL
Pop-Location
```

The production files are written to `frontend/dist/`. The build does not touch
the database or uploaded images. Express serves this directory and returns the
React entry point for browser routes, including direct refreshes of `/assets`
and `/assets/:id`. Static files are limited to `frontend/dist/`; `/api` and
`/uploads` are not treated as frontend routes.

### Production environment and startup

Keep the database and uploads outside the project/OneDrive tree so sync tools
cannot race SQLite writes. For this Windows account, use persistent local
storage under `%LOCALAPPDATA%\WarehouseAssetManagement\data\warehouse.sqlite`
and `%LOCALAPPDATA%\WarehouseAssetManagement\uploads`. Set `DATABASE_PATH` and
`UPLOAD_DIR` in `backend/.env` to the corresponding absolute paths. Create the
directories before startup. The existing project-local database and upload
files must be copied and verified before changing these settings; keep the
originals until the restored copy has been checked. Do not put either path
under `frontend/dist/`, a temporary directory, or OneDrive.

For plain HTTP on an isolated, trusted LAN, configure these non-secret settings
in `backend/.env`:

```dotenv
HOST=0.0.0.0
PORT=5000
CLIENT_ORIGIN=http://<reserved-server-ip>:5000
SESSION_COOKIE_SECURE=false
SESSION_COOKIE_SAME_SITE=strict
```

Keep the existing `WAREHOUSE_OPERATORS_JSON`, database, and upload settings;
do not print, replace, or commit operator credentials. `CLIENT_ORIGIN` must
exactly match the origin used by browser devices, including the port. The
frontend uses a relative `/api` URL in production and includes credentials;
Express enforces the origin and retains authentication on asset and image
routes.

Start the production server from PowerShell:

```powershell
Set-Location .\backend
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\start-warehouse.ps1 `
  -ServerIPv4 "192.168.100.149"
```

The script selects the backend directory itself, sets production mode and
`HOST=0.0.0.0`, reads the configured port, refuses to start if that port is
already listening, and writes application output/startup errors to
`%LOCALAPPDATA%\WarehouseAssetManagement\logs\`. It loads `backend/.env`
through the existing backend configuration. Press **Ctrl+C** in that window
for a normal shutdown; the backend closes its HTTP server and SQLite
connection. Restart with the same command. A restart invalidates in-memory
sessions, so operators must sign in again.

For automatic startup, create a Windows Task Scheduler task:

1. Use the same Windows account that owns the project and local data folders.
2. Trigger: **At startup**; add a short delay (for example 30 seconds) so the
   network address is ready. Action: `powershell.exe`.
3. Arguments:
   `-NoProfile -ExecutionPolicy Bypass -File "C:\path\to\warehouse-asset-management\backend\start-warehouse.ps1" -ServerIPv4 "192.168.100.149"`
4. Set the task's multiple-instance policy to **Do not start a new instance**.
   The startup script also refuses to use an already-listening port.
5. Configure Task Scheduler to retry after a startup failure. To stop or
   restart a scheduled instance, stop the task, verify that port
   `5000` is no longer listening, then start the task again. For a manually
   started instance, use Ctrl+C instead.

Do not run the Vite development server for this deployment. `npm.cmd run dev`
is only for development.

### Private network and Windows Firewall

The server address was read from Windows network configuration, not guessed.
On the current computer it is `192.168.100.149/24` on the `Wi-Fi` interface.
The network was initially classified **Public**. Only change it to **Private**
while connected to the confirmed trusted warehouse network.

Open an elevated PowerShell window and run the firewall setup script, updating
the interface and address if DHCP reservation changes them:

```powershell
Set-Location "C:\path\to\warehouse-asset-management\backend"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\configure-warehouse-firewall.ps1 `
  -InterfaceAlias "Wi-Fi" -ServerIPv4 "192.168.100.149" -Port 5000
```

The script verifies the interface currently owns that IPv4 address, marks that
network Private, and adds a TCP rule for `node.exe` on port 5000 limited to the
Private profile and local subnet. It does not add a Public-profile rule. With
the requested approval, it also disables existing broad Public-profile
inbound allow rules for `node.exe` that allow any port; this may affect other
Node.js apps on this computer. If it finds a policy-managed rule or a
non-broad Node.js Public rule, it stops for manual inspection. If the
warehouse rule conflicts with an existing rule, it stops rather than
overwriting it. Do not enable Windows network sharing or a firewall exception
for Public networks to make the app reachable.

After confirming a DHCP reservation, operators open
`http://<reserved-server-ip>:5000` in a browser on the same trusted LAN. For
the currently observed address, the URL is
`http://192.168.100.149:5000`. The server computer can use that same URL to
test the LAN-facing listener. If the IP or port changes, update
`CLIENT_ORIGIN`, the firewall rule, and the URL together.

### Login, cookies, transport, and security

Sign in with an operator account already configured in `WAREHOUSE_OPERATORS_JSON`.
Use the application's **Log out** control to end a session. Sessions are held
in memory and expire after eight hours; a server restart signs users out.
Unauthenticated asset, dashboard-summary, and image requests are rejected;
the health check is intentionally public.

The HTTP LAN configuration sets `SESSION_COOKIE_SECURE=false` because browsers
do not send Secure cookies over plain HTTP. Cookies remain `HttpOnly` and
`SameSite=Strict`, and the existing origin checks, CORS configuration, rate
limits, and security headers remain enabled. Plain HTTP does **not** encrypt
passwords, session cookies, API traffic, or photographs in transit. Use this
only on the isolated trusted warehouse LAN; do not use public Wi-Fi, do not
port-forward the application, and do not expose it to the internet. Prefer
HTTPS with a trusted certificate if the organization can provide one; then
set `SESSION_COOKIE_SECURE=true` and retain `SameSite=Strict`.

### Backup, restore, and updates

Back up the active SQLite database and complete uploads directory together.
Use the configured absolute `DATABASE_PATH` and `UPLOAD_DIR` values. Stop the
server before a file-copy backup; this avoids copying an inconsistent SQLite
WAL snapshot. Keep dated, access-controlled backups on a separate disk or
approved backup destination. A practical minimum is a daily backup plus a
weekly copy kept separately; retain versions according to warehouse policy
and periodically test restoration in a temporary directory.

For a restore test, copy a backup pair to a new temporary directory, open that
copied database, verify its records, and verify that each recorded image path
exists and can be served. Never restore over the active data directory during
a test. For a real recovery, stop the server, preserve the current files, then
restore the database and uploads from the same matched backup.

To update the application, back up first and stop the server. Update source
files without replacing `backend/.env` or the `%LOCALAPPDATA%` data folders.
Install dependencies only if the package manifests/lockfiles changed, rebuild
the frontend using the command above, and restart the scheduled task/server.
Rebuilding `frontend/dist/` does not delete warehouse records or photographs.

### LAN troubleshooting

- **Connection times out:** verify both devices are on the trusted warehouse
  Wi-Fi, the network profile is Private, the server process is running, and
  the Private-profile firewall rule uses the current server IP and port.
- **Login is rejected or loops:** confirm `CLIENT_ORIGIN` exactly matches the
  browser URL origin, the operator configuration remains in `backend/.env`,
  and HTTP uses `SESSION_COOKIE_SECURE=false`. Sign in again after restarts.
- **Images or API requests fail:** use the same server origin and port for the
  page, API, and images; do not build production with a localhost API URL.
- **Port is already in use:** stop the old development/production server before
  starting another one. The production startup script will not launch a
  duplicate listener.
- **Another device cannot connect:** check for Wi-Fi client/AP isolation and
  obtain a DHCP reservation for the server; do not solve this with a Public
  firewall rule or router port forwarding.

The backend performs structural checks on image containers and checks that
the file extension and MIME type agree. It does not decode image pixels with a
dedicated image library; severely malformed content that passes container
checks may still fail to render in a browser.

`frontend/.env` must set `VITE_API_BASE_URL` to the backend API URL, for example
`http://localhost:5000/api`. The API URL and image URL origin are derived from
this single setting; the API client does not put `/api` in image URLs.

Example from PowerShell (replace the image path with the operator's photo):

```powershell
curl.exe -F "assetId=WH-001" -F "category=Forklift" `
  -F "image=@C:\warehouse\photos\forklift.jpg;type=image/jpeg" `
  http://localhost:5000/api/assets
```

Images are stored on disk under `backend/src/uploads/`; SQLite stores a
root-relative path such as `/uploads/6d57c936-3fab-49c5-b1ef-44ef9244c9a9.jpg`,
not image bytes. `GET /uploads/:filename` serves only image files associated
with an asset record.

For development-only access, the backend can be configured for a frontend on a
separate origin and the Vite server can be bound to the LAN. Do not use that
two-server development setup for the production deployment described above.
`CLIENT_ORIGIN` accepts comma-separated origins. The root `.gitignore` excludes
local dependencies, build output, environment files, generated databases, and
uploaded files. Keep real secrets and uploaded assets out of source control.

## Backup and recovery

The development defaults are `backend/src/database/warehouse.sqlite` for
SQLite and `backend/src/uploads/` for photographs. The production paths are
the absolute `DATABASE_PATH` and `UPLOAD_DIR` in the local backend `.env`
(currently under `%LOCALAPPDATA%\WarehouseAssetManagement\`). Consult those
settings before backing up. Keep database and image backups as a matched pair.

To make a consistent offline backup on Windows, stop the backend (Ctrl+C and
wait for it to exit), then copy the database and complete uploads directory to
a dated, access-controlled backup folder. For example, from `backend/` in
PowerShell:

```powershell
$backup = "D:\WarehouseBackups\warehouse-$(Get-Date -Format 'yyyy-MM-dd-HHmmss')"
New-Item -ItemType Directory -Path $backup -Force
Copy-Item .\src\database\warehouse.sqlite $backup
Copy-Item .\src\uploads "$backup\uploads" -Recurse
```

Replace the example backup path with the actual date and use the configured
database/upload paths if they differ. Do not copy only the database while the
server is running: SQLite may have uncheckpointed WAL data. The application
does not create or delete backups automatically.

To restore, stop the backend, preserve the current files for investigation,
then restore both the database and uploads directory from the same backup
before restarting the server. If the server computer fails, restore this
matched pair to the replacement computer, install the same supported Node.js
runtime and dependencies, configure `.env` and operator credentials, and
verify asset records and photographs before reopening access.

If logs report deletion-compensation failure, they include the Asset ID,
database ID, original image path, and staged image path. Stop the backend and
copy the database and uploads directory before attempting repair. Compare the
record's `image_path` with the original and staged files; if the record exists
and only its staged file remains, restore that file to the generated filename
in `image_path`. If the record is missing or the association is uncertain,
restore the database and images together from a known matched backup rather
than deleting files based on guesswork. Keep any staged file until its
association has been verified.
