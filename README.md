# أنظمة المبيعات

مستودع واحد لعشر أنظمة تسعير ومبيعات فوق أساس مشترك واحد. الجاهز: **سِتارة** للستائر والبرادي، و**دَرفة** لشبابيك وأبواب PVC والألمنيوم (أسماء مؤقتة).

One repository for ten sales and quoting systems on a shared core. Ready: **Sitara** for curtains and blinds, **Darfeh** for PVC and aluminium windows and doors (working names). All names, companies and prices are invented.

## Run it

Needs Node 22.13 or newer.

```bash
npm install
npm run curtains        # builds, then http://localhost:4100 with sample data
npm run windows         # the same for windows and doors
```

`npm run build:demo -w @apps/windows` makes the demo page of the windows system the same way.

| Command | What it does |
|---|---|
| `npm test` | All tests, on both the in-memory and SQLite stores |
| `npm run typecheck` | TypeScript |
| `npm run build:demo -w @apps/curtains` | One static page that runs the whole system in the browser, without a server |

### Run it for real

```bash
npm run build
OWNER_EMAIL=you@example.com OWNER_PASSWORD='...' TZ=Asia/Dubai npm start -w @apps/curtains
```

The first start creates one company and its owner. `PLATFORM_EMAIL` and `PLATFORM_PASSWORD` add an account that manages all companies. Also: `PORT`, `DB_FILE`, `COMPANY_SLUG`, `TRUST_PROXY=1` behind one reverse proxy. Set `TZ` to the shop's time zone, because visit times use it. Cookies need HTTPS; for a local try over HTTP set `INSECURE_COOKIES=1`.

Never set `DEMO=1` on a system with real customers: it lets anyone enter the sample company without a password.

## Layout

| Path | What is in it |
|---|---|
| `packages/core` | Companies, users, permissions, customers, visits, quotes and versions, orders, payments, supplier orders, reports, money and units. No interface code |
| `packages/ui` | The screens every system shares: staff app, administration, customer quote page, print pages, design |
| `packages/server` | HTTP server, SQLite storage, sessions, rate limits |
| `apps/curtains` | Only what is special to curtains: pricing engine, catalog, price sheet import, public site |
| `apps/windows` | Only what is special to windows and doors: drawing and layout, pricing and insulation, cutting plan, stock, dealers, 3D view, public site |

## Not connected yet

- Online payment: the demo has a marked stand-in and never asks for a card.
- Sending email or SMS: staff copy the customer link or open WhatsApp with the message ready.
- Reading prices from photos: the photo is shown beside an empty table to fill in. Excel (xlsx), CSV and text PDFs are read automatically.
- Windows and doors: reading a hand-written measuring sheet from a photo. Uw follows the area method of EN ISO 10077-1 from the values in the catalog; Rw is an estimate. Neither replaces a certificate.
