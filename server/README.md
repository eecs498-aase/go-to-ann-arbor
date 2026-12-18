# Go To Ann Arbor rooms server

The realtime multiplayer relay: a Cloudflare Worker with one Durable Object per room. See [../spec.md](../spec.md) for what multiplayer does and [../design.md](../design.md) for how this server works.

Deployed at `wss://go-to-ann-arbor-rooms.go-to-ann-arbor-rooms.workers.dev` (the game's `Web/js/net/index.js` `DEPLOYED_SERVER`).

```bash
npm install
npm run dev            # local server on ws://localhost:8787, for the server tests only (the game always uses Cloudflare)
npm run test:smoke     # against the local server; SERVER=wss://… to test the deployed one
npm run deploy         # needs `npx wrangler login` first
npx wrangler tail      # live logs from the deployed Worker
```

Testing with fake players: `node test/bot.mjs <roomId> [seconds] [mode]` joins a room and drives in a circle in front of the first player it sees.

Game-side unit tests (interpolation, wire format, client/server protocol match): `node --test Web/js/net/test/net.test.mjs` from the repo root.
