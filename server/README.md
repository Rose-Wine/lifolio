# Lifolio API

Use Node.js 24 LTS. From the server directory, run `npm ci` to install dependencies.
For a new setup, copy `.env.example` to `.env` and fill in the Atlas URI.
Keep existing credentials private and leave the database path set to `/lifolio`.
Allow your backend's IP in Atlas. Use a database user limited to Lifolio.
Set JWT_SECRET to a private random value. For a fresh environment use this command
once from the server directory after creating .env with an empty JWT_SECRET line.

    node -e "const fs=require('node:fs');const s=fs.readFileSync('.env','utf8');if(/^JWT_SECRET=$/m.test(s))fs.writeFileSync('.env',s.replace(/^JWT_SECRET=$/m,'JWT_SECRET='+require('node:crypto').randomBytes(48).toString('hex')))"

- Run `npm start` to start the API, or `npm run dev` to restart on source changes.
- Open http://127.0.0.1:5000/api/health to check the connection on the default port.
- Run `npm test` for local tests that do not require Atlas credentials.
- Stop the server with Ctrl+C.

The server listens on loopback by default.

## Production deployment

Lifolio can run as one Node service serving the built React client and API
on one HTTPS origin. For this layout, use the repository root as the service
working directory. Build from both committed lockfiles.

    npm --prefix client ci --include=dev
    npm --prefix client run build
    npm --prefix server ci --omit=dev

Include client/dist in the runtime alongside server. Set the following in the
hosting provider's environment and secret settings.

- Set NODE_ENV to production to enable static serving and secure session cookies.
- Set HOST to 0.0.0.0 for a service behind the host's HTTPS proxy. Use the
  provider's assigned PORT. Keep the default loopback address for local checks.
- Set MONGODB_URI to the production Atlas URI ending in /lifolio before the
  query string. Allow the service's outbound IPs in Atlas. Use a separate
  development database for integration tests.
- Generate an independent random JWT_SECRET for the production environment.
  Never put it in the client bundle. Changing this secret signs users out.
- TRUST_PROXY_HOPS defaults to 0. If the service is reachable only through
  a fixed number of trusted proxies, set the value to that count after
  checking how the hosting provider handles forwarded addresses.

Start the service with the following command.

    npm --prefix server start

Configure the host's health check to use /api/health. Check the public HTTPS
address, sign in, refresh, and sign out. Check the host's request size limit
against the 10 MiB attachment limit. The single-process login rate limiter
needs a shared store before running multiple replicas.

## Accounts

Start the frontend with `npm run dev` from client and open http://127.0.0.1:5174.
Vite forwards /api to http://127.0.0.1:5000 by default. Set API_TARGET if using
a different API port.

The API creates the users email index on startup. POST /api/auth/register,
POST /api/auth/login and POST /api/auth/logout manage seven-day cookie sessions.
The ten most recent sessions are retained per account. GET /api/auth/me returns
the signed-in profile. PUT /api/auth/profile replaces editable profile fields.
JSON writes require X-Lifolio set to 1. Profile updates also require X-Account
matching the authenticated ID to detect an account switch in another tab.

For a live test with both local servers running against the same development
database, run this in PowerShell from server. It creates and removes a unique
disposable user and checks that logout revokes the cookie.

    node --env-file=.env -e "process.env.TEST_ATLAS='yes';import('./test/auth.test.js')"

## Daily planner

GET /api/tasks and GET /api/events list the signed-in user's records.
Add ?date=YYYY-MM-DD to filter by calendar day. POST to either collection
with a new UUID in id. PUT or DELETE /api/tasks/:id or /api/events/:id
with X-Version from the latest record. PUT replaces the editable fields.
DELETE uses an empty JSON object. A 409 indicates a conflict. Reload before retrying.
POST /api/tasks/unlink is retained for older clients. Use the journal endpoint
for changes affecting multiple records, including linked tasks.
Every planner request requires X-Account and a valid session cookie.

## Journal and finances

GET /api/journal lists all of the signed-in account's records except attachment
bytes. The client builds reports, the profile timeline and diary summaries from
these records. Reload the journal to see updates made on another device.

POST /api/journal accepts a JSON array of changes. Each has type, id, version
and value. A new record starts at version 0. Updates include the last version
read and a complete replacement value, and deletions use null. Monthly budgets
use YYYY-MM as their ID. Weekly budgets use week-YYYY-MM-DD with the Monday
that starts the week. Reflections use YYYY-MM-DD and other journal entries
use UUIDs. The sidebar preference uses the ID sidebar. Each request is one
MongoDB transaction. A 409 means the change was rejected and the journal needs
to be reloaded. Use a replica set or Atlas for transactions.

Money is stored as whole numbers in hundredths of a kyat. A partial unique
index permits one expense per purchased belonging. Removing the belonging
unlinks its expense. Changing a linked price or date updates both records.

POST /api/journal/files/:id accepts a binary JPEG, PNG, WebP or PDF under a
fresh UUID with Content-Type application/octet-stream. Each file is limited
to 10 MiB. The upload expires after 24 hours unless a journal transaction
links it to a belonging or achievement. GET /api/journal/files/:id downloads
an owned, linked attachment. Replacing or removing it deletes the old file
in the same transaction. Files count toward Atlas storage.

Journal and file requests require X-Account and the session cookie. Include
X-Lifolio set to 1 for writes. The browser imports prior account-specific data
on first open. Imports leave local originals intact, skip matching cloud records
and mark the browser as imported only after success. The unassigned preview
is excluded. Limit imports to 5,000 changes and 8 MiB of JSON per transaction.

## Integration tests

To run the live tests, start both servers and run the following from server
in PowerShell. Use a development database. Tests create temporary accounts
and planner records and clean up their own data.

    $env:TEST_ATLAS='yes'
    node --env-file=.env --test
    Remove-Item Env:TEST_ATLAS

