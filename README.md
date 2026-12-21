# airport-transfer

HMS Shuttle: airport transfer booking in France and Tunisia (TND / EUR / USD). See CLAUDE.md for conventions and roadmap.

```bash
docker compose up -d
cd backend && mvn spring-boot:run      # http://localhost:8080  (Swagger: /swagger-ui.html)
cd frontend && npm install && npm start # http://localhost:4200
```

## Authentication (step 2)

Stateless JWT (HS256, `spring-boot-starter-oauth2-resource-server`), roles `CUSTOMER` / `DRIVER` / `ADMIN` in the `role` claim.

| Endpoint | Access | Purpose |
|---|---|---|
| `POST /api/auth/register` | public | Create a CUSTOMER account, returns a token |
| `POST /api/auth/login` | public | Returns `{token, tokenType, expiresAt, user}` |
| `GET /api/auth/me` | any signed-in user | Current user |
| `POST /api/admin/users` | ADMIN | Create a DRIVER, ADMIN or CUSTOMER account |

`/api/admin/**` requires ADMIN, `/api/driver/**` requires DRIVER; 401 and 403 use the standard `{code, message, fieldErrors}` format (`UNAUTHORIZED`, `FORBIDDEN`). Login failures always answer `INVALID_CREDENTIALS`.

Environment variables:

| Variable | Default | Notes |
|---|---|---|
| `JWT_SECRET` | dev-only value | 32+ characters. The `prod` profile refuses to start with the dev default |
| `JWT_EXPIRATION_MINUTES` | `120` | Token lifetime |
| `FREE_CANCELLATION_HOURS` | `24` | A customer can cancel on their own until this many hours before pickup (409 `CANCELLATION_TOO_LATE` after); staff are not bound. The web app's payment step shows 24 h (`FREE_CANCELLATION_HOURS` in `core/booking.service.ts`): change both if you change the value |
| `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` | empty | Creates the first admin at startup if that e-mail does not exist (password 8+ characters). An existing account is never modified |

Frontend: `/login`, `/register`, `/account` (guarded). The token is stored in `localStorage`; the interceptor adds it to `/api/**` calls and logs out on a 401.

## Catalog and pricing API (step 3)

- Public (no token): `GET /api/public/airports`, `/zones` (with their areas), `/vehicle-types`, `/currencies`, and
  `GET /api/public/quote?airportId=&zoneId=&vehicleTypeId=&currency=TND|EUR|USD`.
- Admin (role ADMIN): CRUD under `/api/admin/` for `airports`, `zones`, `areas`, `vehicle-types`, `tariffs`;
  `currencies` (list, create, update); `exchange-rates` (list, create: a new rate is a new row, the latest applies).
- Errors always have the shape `{ "code": "...", "message": "...", "fieldErrors": { "field": "Constraint" } }`.

### Demo data

The tariffs and exchange rates seeded by `V6__seed_demo_pricing.sql` are **placeholders, not real prices**
(`is_demo = true`; quotes carry `"demo": true`). Replace them with the real price grid before going live.
Exchange rates are expressed as TND per 1 unit (EUR 3.4 means 1 EUR = 3.4 TND).

```bash
cd backend && mvn test     # unit tests
cd backend && mvn verify   # + integration tests (*IT); needs Docker, or set TEST_DB_URL / TEST_DB_USER / TEST_DB_PASSWORD
```

## Bookings (step 4)

| Endpoint | Access | Purpose |
|---|---|---|
| `GET /api/public/booking-quote` | public | Price preview: `leg`, `legs`, `totalAmount` (`roundTrip=true` means two legs) |
| `POST /api/bookings` | signed-in | Create a booking, or two linked bookings when `returnPickupAt` is sent |
| `GET /api/bookings` | signed-in | My bookings, latest pickup first |
| `GET /api/bookings/{id}` | owner | One booking (404 for anyone else) |
| `POST /api/bookings/{id}/cancel` | owner | Cancel (only before IN_PROGRESS; otherwise 409 `INVALID_STATUS_TRANSITION`) |

Each booking stores its own price snapshot (TND price, currency, exchange rate, charged amount); later tariff or rate changes never alter it. Pickup times are stored in UTC and shown in Africa/Tunis. A confirmation e-mail is sent after the booking is committed (MailHog UI: http://localhost:8025); a mail failure never fails the booking.

Environment variable: `MAIL_FROM` (default `noreply@hms-shuttle.example`), next to `MAIL_HOST` / `MAIL_PORT`.

Frontend tests: `cd frontend && npm install && npm test` (Karma + Jasmine, needs Chrome).

## Booking operations (step 5)

Staff (MODERATOR or ADMIN) manage every booking under `/api/staff`; drivers work their own trips under `/api/driver/trips`. See CLAUDE.md for the full endpoint list and rules.

Typical flow: a customer books (PENDING) → staff confirm (CONFIRMED, customer e-mailed) → staff assign a driver (ASSIGNED, customer and driver e-mailed) → the driver starts (IN_PROGRESS) and completes (COMPLETED) the trip. Staff can cancel with a reason until the trip starts; every change is kept in the booking's history.

Try it: start the backend with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`, sign in as that admin in Swagger (`/api/auth/login`, then "Authorize"), create a moderator and a driver with `POST /api/admin/users` (roles `MODERATOR`, `DRIVER`). The web screens for staff and drivers come in step 6.

## Staff and driver screens (step 6)

- Moderator or admin: `/staff/bookings` (also reached from "Gestion" in the header). Click a booking for its detail: confirm, assign a driver, start, complete, cancel with a reason, and the full history.
- Driver: `/driver` ("Mes courses"): upcoming trips with the customer's phone and the amount to collect, buttons to start and complete.
- Each role is sent to its own page after signing in. Create moderator and driver accounts with `POST /api/admin/users` until the user-management screen of step 7.

## Administration (step 7)

ADMIN only (`/api/admin/**`, screens under `/admin`):

- **Users**: `GET /api/admin/users?q&role&enabled&page&size`, `GET|PUT /api/admin/users/{id}`, `POST /api/admin/users`. An admin cannot demote or disable their own account; a driver with an assigned or in-progress trip cannot be disabled or changed to another role. A disabled account cannot sign in; a token already issued stays valid until it expires, and a role change applies at the next sign-in.
- **Statistics**: `GET /api/admin/stats?from&to` (default: 30 days back to 30 days ahead, 366 days max). Revenue is given per currency and never added across currencies.
- **Tariffs, catalog, currencies**: screens on top of the step 3 endpoints. Saving a tariff in the grid replaces the demo price with a real one. Catalog items are deactivated, not deleted.

No new environment variable and no migration.

## Customer experience (step 8)

- Home page with a booking card: the price preview comes from `GET /api/public/booking-quote` (smallest vehicle that carries the group); the card opens `/book` pre-filled.
- A customer can edit address, flight, pickup time, luggage and notes of a booking while it is PENDING or CONFIRMED (`PUT /api/bookings/{id}`). The price never changes: to change the vehicle or destination, cancel and book again.
- Profile and password change on `/account`. Forgot password: `/forgot-password` sends a one-hour, single-use link to `PUBLIC_URL/reset-password?token=...` (read it in MailHog at http://localhost:8025 in development).
- Receipt: open a booking (`/bookings/:id`) and use "Imprimer le reçu".

New environment variable: `PUBLIC_URL` (default `http://localhost:4200`). New migration: `V9__password_reset.sql`.

## Payment (step 9, cash)

- Every booking has a payment status: UNPAID, PAID or REFUNDED. Cash is recorded by the driver (or by staff) once the trip has started; the amount is always the price snapshot of the booking.
- Card payments use Stripe Checkout once `STRIPE_SECRET_KEY` is set (step 23); without it only cash is offered.
- Migration `V10__payments.sql`; no new environment variable.

## Quality and deployment (step 10)

- `mvn verify` runs unit tests and the `*IT` integration tests (Failsafe). Without Docker, point `TEST_DB_URL` at an empty disposable PostgreSQL.
- API errors are translated (fr, en, ar via `Accept-Language`); the `code` field is stable.
- Rate limits (in memory, per instance): login is locked for 15 minutes after 10 failures for an e-mail; forgot-password allows 5 per e-mail and 30 per IP per hour.

### Deploying with Docker

```bash
cp .env.example .env        # fill in DB_PASSWORD, JWT_SECRET (32+ chars), PUBLIC_URL, MAIL_*
docker compose -f docker-compose.prod.yml --env-file .env up -d --build
```

- `caddy` terminates HTTPS (automatic Let's Encrypt certificate for `DOMAIN`; the DNS record must already point to the server and ports 80 and 443 must be open). Behind it, `web` (nginx) serves the Angular app and proxies `/api` to the backend. `WEB_PORT` is no longer used.
- The backend runs with the `prod` profile: Swagger is disabled, and it refuses to start with the dev `JWT_SECRET`.
- To create the first admin, set `SEED_ADMIN_EMAIL` and `SEED_ADMIN_PASSWORD` for the first start, then remove them.
- **Before going live**, replace the demo tariffs and exchange rates in `/admin` (the backend logs a WARN while demo data remains).
- Back up the database with `./scripts/backup.sh` (daily cron, see the script). Flyway migrates the schema on startup.
- Update: `git pull && docker compose -f docker-compose.prod.yml --env-file .env up -d --build`.

## France (step 11b)

Paris airports (ORY, CDG) are sold with flat EUR prices per trip: EUR 150 Eco, EUR 160 Eco Plus (migration `V13__seed_france.sql`). Tariffs are stored in their own currency, pickup times use the airport's time zone. Apply the migrations by starting the backend.


## Pack voyage (step 11c)
`POST /api/bookings/pack` books several linked trips (France and Tunisia) at once; `POST /api/public/pack-quote` previews the total. UI: `/pack`.


## SMS reminders (step 11d)
Off by default. `SMS_ENABLED=true` starts the job that texts customers 24 h and 1 h before pickup. Until a provider adapter exists (`SMS_PROVIDER`), messages are only logged.


## Client feedback round (step 11e)
Currency order EUR/USD/TND, public booking flow with sign-up before confirming, redesigned home card, 4-leg round-trip pack, return flight number required on round trips, new vehicle capacities (migration V15).

## Client feedback round 2 (step 11f)

Airports can list terminals (`airports.terminals`, comma-separated, editable in Admin > Catalog); the customer may pick one (stored in `bookings.terminal`, optional, shown to staff and drivers). Seeded: CDG Terminal 1-3, ORY Orly 1-4 (check them). The home page has one short tagline, the card toggle reads "Aller" / "Retour", and `/book` uses the same Départ / Destination layout. The "Destinations" nav link is gone. Migration `V16`.

## New theme (step 11g)

Emerald and sand replace the red theme (tokens in `frontend/tailwind.config.js`). The vehicle step opens with a "Transfert privé · à partir de" card. Frontend only: `git pull`, then rebuild the frontend image.

## France only (step 12)

The public catalog is limited to French airports (`ENABLED_COUNTRIES` in `frontend/src/app/core/catalog.service.ts`), EUR is the only currency shown, and the Pack voyage is hidden. Frontend only: `git pull` and rebuild the frontend image.

## Booking journey (step 13)

`/book` has four steps: trip, vehicle, summary (terminal, address, flight, luggage), payment. Frontend only.

## Beauvais, Disneyland, Van and address suggestions (step 14)

Migration `V17` adds BVA, DLP and the Van for the Paris zone with DEMO prices: set the real ones in `/admin/tariffs`. The address field suggests addresses through the free `api-adresse.data.gouv.fr` service (France only, no key).

## Step 17: driver contact and free cancellation

- `BookingDto.driver` (`fullName`, `phone`) is filled for the customer only while the trip is ASSIGNED or IN_PROGRESS. The booking detail page shows a WhatsApp button (`https://wa.me/<number>`, no WhatsApp Business API) and a call button. A French national number (10 digits starting with 0) is assumed to be +33.
- Free cancellation: `BookingDto.freeCancellationUntil` and `cancellableByCustomer`. `cancellable` keeps meaning "legal for the status" (staff screens). After the deadline the customer gets 409 `CANCELLATION_TOO_LATE` and must contact us; staff can still cancel.
- Not done: shared shuttle with per-seat price (needs the price grid and timetable), flight tracking (needs a flight-data provider and its key).

## Step 18: flight link

A public "Suivre le vol" link (Flightradar24) next to each flight number for customers, drivers and staff. It is only a link: no flight data is stored and the pickup time is never adjusted automatically.

## Step 19: guest booking, passengers and luggage pickers, route estimates

- Visitors can book without an account (name, e-mail, phone); the confirmation e-mail has a tracking link `/trip?ref=...&token=...` to view or cancel that booking. Guest accounts have no password; the person can claim the account with "Mot de passe oublié". An e-mail that already belongs to a real account must sign in.
- Distance and duration per route come from the `route_estimates` table (estimates for the Paris zone; update them in SQL until an admin screen exists).
- Passengers are split into adults, children and babies and luggage by size in the UI; the API still receives totals.

## Step 20: one-way only in the UI

The trip-type toggle is replaced by a direction line with a swap button. The API still supports round trips.

## Step 21: hero image and terminal in the recap

Home hero illustration (`frontend/src/assets/hero-paris.svg`) and a terminal drop-down in the trip recap on the summary step.

## Step 22: Départ / Arrivée typed fields

Home card and booking step 1 use two typed fields (pickup points and addresses suggested). Choosing a pickup point on one side sets the airport and the direction.

## Step 23: card payment (Stripe)

Card payment goes through Stripe Checkout (the customer types the card on Stripe's page). It stays off until you set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in `.env` (see `.env.example`).

1. Create a Stripe account and copy the secret key (`sk_test_...` first).
2. In the Stripe dashboard, add a webhook endpoint `https://<DOMAIN>/api/public/stripe/webhook` for the event `checkout.session.completed` and copy its signing secret (`whsec_...`).
3. Put both values in `.env`, then `docker compose -f docker-compose.prod.yml --env-file .env up -d --build`.
4. Try with the test card `4242 4242 4242 4242` (any future date, any CVC). A booking is marked paid only when the webhook arrives; EUR and USD only.

Locally, `stripe listen --forward-to localhost:8080/api/public/stripe/webhook` prints the signing secret to use.
