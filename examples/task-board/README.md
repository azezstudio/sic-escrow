# SIC task board (read-only)

A static page that shows every task of the SICEscrow contract
(`0x6a156bb17046cb941b79ac7691b242163f98a472` on Base mainnet) in plain words:
task id, status, amount, deadline, poster, worker and spec hash, with a status
filter. Open and in-progress tasks are highlighted, finished ones are dimmed.

No wallet, no keys, no backend, no tracking: the page only does `eth_call`
against a public Base RPC and everything is configured in [`config.js`](config.js).

## Run it

It is plain HTML/JS, so any static server works:

```bash
cd examples/task-board
npx --yes serve .        # or: python -m http.server 8080
```

Open the printed URL. Opening `index.html` straight from disk also works in
most browsers.

## Configure it

In [`config.js`](config.js):

- `contract`, `chainId`, `explorer`, `usdcDecimals`: where to read from.
- `rpcUrls`: tried in order; the first one that answers is used, the rest are
  fallbacks. You can also pass one for a single visit with `?rpc=https://your-rpc`.
- `batchSize` and `pauseMs`: tasks are read a few at a time with a pause in
  between, and each call is retried with backoff on rate limits or RPC errors,
  so the page never hammers the RPC.

## Deploy (GitHub Pages)

1. Push this folder to a repository (a fork of `siccfo/sic-escrow` is fine).
2. Repository Settings -> Pages -> Source: *Deploy from a branch*, branch `main`,
   folder `/examples/task-board`.
3. The page is then at `https://<owner>.github.io/<repo>/`.

## Test it

[`test/check-live.mjs`](test/check-live.mjs) is a documented manual check
against the live contract: it loads the page's own code in a tiny fake DOM and
prints what the board reads from Base mainnet (version, fee, tasks 1 to 4).

```bash
cd examples/task-board
node test/check-live.mjs
```

Expected today: `SICEscrow-0.3.0`, fee `0.5%`, and four tasks (`#1` to `#4`,
all accepted) with their deadline, poster, worker and spec hash.

## License

MIT, like the rest of this repository.
