# Japa Pohn's Pizza: ordering system front end

React + TypeScript + Vite front end for the SWE 3313 Japa Pohn's project. It talks to the Spring Boot backend ([feature/backend](https://github.com/AdozenBABYdogs/SWE-3313-Project/tree/feature/backend)).

## Run

```bash
npm install
cp .env.example .env.local   # set API_TARGET to the backend, e.g. http://localhost:8080
npm run dev                  # http://localhost:5173
```

Test logins: `employee` / `pizza123`, `manager` / `manager123`.

## Deploy on Vercel

Vercel only hosts the built files, so `api/proxy.js` (a Vercel function) forwards `/api/*` to the backend, and `vercel.json` routes those calls to it.

1. Vercel → Project → Settings → Environment Variables: add `API_TARGET` = the backend URL, e.g. `http://172.124.140.90:8080`.
2. Redeploy.

The backend must be running and reachable from the internet.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server; `/api` is forwarded to `API_TARGET` |
| `npm run build` / `npm run preview` | Production build into `dist/` and serve it |
| `npm run typecheck` | TypeScript check |
| `npm run test:unit` | Pricing and API-mapping unit tests |
| `npm run test:e2e` | Browser tests (needs Chrome and a **local** backend) |
| `npm test` | Both |

## Folder structure

```
src/
  main.tsx, App.tsx    entry point and screen switch
  store.tsx            app state: session, route, cart, server calls
  types.ts             shared types
  styles.css           all styles
  screens/             one file per area: Auth, Dashboards, Customers, Ordering, Payment, Manager
  components/          Layout (header, footer, modals), Icon, FoodArt (photos with drawn fallback)
  lib/                 api.ts (backend client), format.ts (prices, labels), image.ts (photo upload)
  data/                menuLooks.ts (photo for each menu item), photoCredits.ts
public/menu/           menu photos + CREDITS.md
tests/unit/            Vitest unit tests
tests/e2e/             Puppeteer browser tests against the real backend
postman/               Postman collection for the backend API
api/proxy.js, vercel.json   Vercel: forwards /api to the backend
```
