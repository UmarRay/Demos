# أنظمة المبيعات

مستودع واحد لعشر أنظمة تسعير ومبيعات فوق أساس مشترك واحد. أول نظام: **سِتارة** للستائر والبرادي (اسم مؤقت).

One repository for ten sales and quoting systems on a shared core. First system: **Sitara**, for curtains and blinds (working name). All names, companies and prices are invented.

## Run it

Needs Node 22.13 or newer.

```bash
npm install
npm run curtains        # builds, then http://localhost:4100 with sample data
npm run wraps           # the car wrap system, on http://localhost:4108
```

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

`EMBED_ORIGINS=https://shop.example` lets that website show the public site in a frame (several are separated by commas). Without it, no site can.

Never set `DEMO=1` on a system with real customers: it lets anyone enter the sample company without a password.

## Layout

| Path | What is in it |
|---|---|
| `packages/core` | Companies, users, permissions, customers, visits, quotes and versions, orders, payments, supplier orders, reports, money and units. No interface code |
| `packages/ui` | The screens every system shares: staff app, administration, customer quote page, print pages, design |
| `packages/server` | HTTP server, SQLite storage, sessions, rate limits |
| `apps/curtains` | Only what is special to curtains: pricing engine, catalog, price sheet import, public site |
| `apps/wraps` | **Lamaa** (working name), for car wrap, paint protection and window tint shops: the public design studio, car drawings, photo recolouring, films and price rules, studio requests |

### Car wrap system

- The studio draws the car, and recolours the visitor's own photo in their browser after they tap the paint. Neither is AI, and the pages say so.
- To connect an AI picture service, write a `Renderer` (`apps/wraps/src/system/render.ts`) and pass it to `connectRenderer` in `apps/wraps/server.ts`. The button then appears for visitors, within the monthly limit set under Site studio.
- Price: base price for the size of car × the share covered (or the package's own percentage) × the film's factor, plus part-by-part picking, taking off old film, design and extras.

## Not connected yet

- Online payment: the demo has a marked stand-in and never asks for a card.
- AI pictures of the customer's car: no service is chosen yet (see above).
- Sending email or SMS: staff copy the customer link or open WhatsApp with the message ready.
- Reading prices from photos: the photo is shown beside an empty table to fill in. Excel (xlsx), CSV and text PDFs are read automatically.
