# BorrowBox

A peer-to-peer platform for borrowing and lending everyday items (calculators, chargers, books, power banks, tools…) with verified users, ratings, condition photos, held payments and refundable deposits.

Built for the AIUB Research Methodology project (Group 10) from the BorrowBox prototype designs.

## What works

- **Accounts**: sign up, log in, edit your profile and set your location. Verify with a university email to get the **Verified ID** badge.
- **Browse**: news-feed of nearby items with search, categories, distance radius, price, deposit, rating, exchange-method, verified-only and available-now filters. Switch between a list and a **map** view, and sort the results.
- **Item pages**: condition photos, fee and deposit, exchange options, an owner-trust panel (rating, completed borrows, on-time returns), and saved items (♥).
- **List an item**: upload up to 4 photos (resized in the browser), set the price, deposit and exchange methods. You can edit, pause or delete a listing.
- **Messages**: real-time-ish chat (polling), All / Borrowing / Lending tabs, quick replies, report user, and an item-details panel.
- **Borrow & Pay**: borrowing period, receive method (rider delivery adds ৳60), payment method (bKash / Nagad / Rocket / card), and a fee breakdown with total.
- **Full borrow lifecycle**: request (payment held) → owner accepts or declines (declining refunds the borrower) → handover → return → owner confirms (deposit released) or opens a dispute within 48 h → settlement → both rate each other.
  - Return reminders are sent automatically.
  - If the owner doesn't respond within 48 h, the deposit is released automatically.
- **Notifications and alerts**: notifications for requests, acceptances, returns and ratings. Alerts tell you when a borrowed item is available again, or when a new listing matches a keyword.

> Payments are **simulated** (no real money, no card or account numbers). University-email verification is instant in this prototype.

## Tech

| Part | Tech |
| --- | --- |
| Frontend | React 18 + Vite, React Router, Leaflet (OpenStreetMap), react-icons |
| Backend | One Netlify Function (`netlify/functions/api.mjs`) → `server/app.mjs` |
| Database | Netlify Blobs (built into every Netlify site, no setup) |
| Auth | scrypt-hashed passwords, HMAC-signed tokens |

## Deploy on Netlify (via GitHub)

1. Create a new GitHub repository and upload **all files in this folder** (not the `node_modules`, `dist` or `.data` folders).
2. In Netlify: **Add new project → Import an existing project → GitHub**, then pick the repo.
3. Netlify reads `netlify.toml` automatically:
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Functions directory: `netlify/functions`
4. Click **Deploy**. The first API request creates the demo data.

Optional: under **Site configuration → Environment variables**, add `AUTH_SECRET` (any long random string). Without it, the site generates and stores its own secret.

### Demo login
`demo@borrowbox.app` / `demo1234`, or click **Try the demo account** on the login dialog.

Other seeded users use the same password: tasnim@student.aiub.edu, rafiq@student.aiub.edu, nadia@student.aiub.edu, kamal@student.aiub.edu and tariq@student.aiub.edu. Log in as Tasnim to accept the demo user's calculator request.

## Run locally

Requires Node 18 or newer.

```bash
npm install
npm run build
npm start          # site + API at http://localhost:8888 (data saved in ./.data)
```

For live-reload development, use two terminals: `npm run dev:api` and `npm run dev` (http://localhost:5173).

`npm test` runs an end-to-end test of the API.

To reset the demo data locally, delete the `.data` folder. On Netlify, delete the `borrowbox` store under **Blobs** in the site dashboard.

## Project structure

```
netlify/functions/api.mjs   Netlify Function entry (Blobs storage)
server/app.mjs              API routes and business rules
server/seed.mjs             demo users, items, chats and borrows
server/serve.mjs, dev.mjs   local servers; store-file.mjs = local file storage
src/                        React app (pages/, components/, lib.jsx, styles.css)
```
