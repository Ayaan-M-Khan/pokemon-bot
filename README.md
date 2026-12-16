# Pokémon Bot Monitor

The project version is in [package.json](package.json).

A React dashboard and a Python service prototype for Pokémon card stock, pricing, and task telemetry. The dashboard includes a watchlist, configuration panels, and a pipeline simulator.

## Preview the dashboard locally

Use Node.js and Bun.

```sh
bun install --frozen-lockfile
bun run dev
```

Open `http://localhost:3000`. The frontend can be built with `bun run build`.

| Directory | Contents |
| --- | --- |
| [src/](src/) | React dashboard and simulation views |
| [bot/](bot/) | Python service and data storage |
