# Northstar Paper Desk

An offline, paper-only prototype for exploring a simple rules-based stock strategy.

## Run locally

Requirements: Node.js 20 or newer.

```sh
npm start
```

Open <http://127.0.0.1:4173>. Run the focused engine tests with:

```sh
npm test
```

## Optional AI explanation (local server only)

The AI feature only explains the fixed strategy and synthetic paper-account snapshot. It cannot make trade decisions or place orders. The browser sends only an allowlisted symbol, synthetic prices, and simulated account totals to the local server. The server sends that limited snapshot to OpenAI's Responses API; it never sends a key from the browser and does not store conversations (`store: false`).

To enable it, obtain your own OpenAI API key and choose a model available to your API project. Keep the key private and start the local server with both values set in the server environment:

```sh
OPENAI_API_KEY=your_private_key OPENAI_MODEL=your_api_model npm start
```

Do not commit a key, paste it into this chat, or add it to frontend settings. The public GitHub Pages site is static and therefore does not have an AI backend configured; its AI button stays disabled. Adding AI to the public site requires a separately deployed, secured backend, private server-side key storage, authentication/abuse controls, and a spending limit. No paid service has been deployed or enabled.

## GitHub Pages

The repository includes a GitHub Actions workflow that runs the tests, builds only the static frontend, and deploys `dist/` to GitHub Pages on pushes to `main`. Enable Pages in the repository settings and select **GitHub Actions** as the build and deployment source. The local `server.js`, test suite, and production checklist are not copied into the published site.

## Current scope

- Synthetic, deterministic example prices only; there is no market-data connection.
- The SMA crossover rule uses a 10-session and 30-session simple moving average.
- Orders, fractional shares, and commissions are simulated in memory.
- Risk inputs cap the simulated position and pause new simulated orders after the configured per-session drawdown.
- There is no broker integration, credential handling, network order route, live trading, or AI-generated trade decision.
- The demo backtest is not a forecast. It does not model slippage, market impact, taxes, actual exchange fees, or real historical prices.

All balances and performance in the app are fictional. The default USD paper balance is only a software-test placeholder and is not a conversion of the user's COP budget or a suggestion for how much to invest. This prototype is not investment advice.
