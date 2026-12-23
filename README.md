# bcard

Bilingual (Arabic / English) digital business cards. Live at https://bcard.alshaye.ai

- `src/index.js`: Cloudflare Worker with the API, auth, public card pages, vCard and QR.
- `src/vcard.js`: vCard 3.0 builder.
- `public/`: static site. Landing (`index.html`), app (`app.html`), shared card renderer (`js/card-core.js`).
- `schema.sql`: D1 schema (`bcard-db`).
- `tests/api.test.mjs`: end-to-end API test.

## Commands

```
npm run dev                                   # local server on :8787
npx wrangler d1 execute bcard-db --local --file schema.sql   # before the first local run
npm test                                      # against local dev
BASE=https://bcard.alshaye.ai npm test        # against production (creates and deletes its own test accounts)
npm run deploy
npm run icons                                 # regenerate public/js/icons.js
```
