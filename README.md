# Sniper Hold'em

Free browser Texas Hold'em for friends, with the Sniper twist from The Devil's Plan: after the river betting and before cards are shown, each player still in may name an exact hand (e.g. "Kings-up Two Pair", "J-high Flush") or pass. Anyone holding a sniped hand drops below every unsniped hand.

No accounts, play money only. Create a table, share the link, play.

**Play:** https://sniper-holdem-azal.onrender.com

## Run locally

```sh
npm install
npm run dev     # server on :3001, Vite on :5173
npm test
```

Production: `npm run build && npm start` (serves on `$PORT`, default 3001).

## Deploy free

Render free web service: connect this repo and Render picks up `render.yaml`. Free instances sleep when idle and take ~30s to wake.
