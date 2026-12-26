# Pokémon Bot Monitor

A React dashboard and a Python service prototype for Pokémon card stock and prices.

## Commands

Run from the root unless noted. These worked when this file was written, except where it says "not run" or "fails".

| What | Command | Notes |
|---|---|---|
| Install dashboard | `bun install --frozen-lockfile` |  |
| Run dashboard | `bun run dev` | `http://localhost:3000` |
| Type check | `bun run lint` |  |
| Build | `bun run build` |  |
| Service | `see bot/README.md` | Not run. It needs its own settings in `bot/.env` |

## Where things are

| Path | What it is |
|---|---|
| `src/components/` | Dashboard panels and the simulator |
| `src/services/api.ts`, `src/hooks/useBotSocket.ts` | The connection to the service |
| `src/data/botSourceFiles.ts` | Copies of the Python files that the dashboard shows |
| `bot/` | The service: `monitor.py`, `pricing.py`, `buyer.py`, `db.py`, `api.py` and `config.py` |

## Rules

- When you change a file in `bot/`, check whether `src/data/botSourceFiles.ts` holds a copy that needs the same change.
- `bot/buyer.py` contains buying code. Never run the service with real accounts or payment details while testing.
- Real settings go in `.env` files, which stay out of Git. Only `.env.example` files are committed.
- There are no automated tests. `python -m py_compile bot/*.py` catches syntax errors.
- The version is in `package.json`, and the README links to that release. Change both together, and only for a release.
