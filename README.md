# Plague Inc (web build) – Google Sites, iPad and offline

Web build of Plague Inc: Evolved (original game by Ndemic Creations; web port by yukios). Hosted by William.

## Google Sites
Insert > Embed > Embed code, then paste `google-sites-embed.html`. Files are served by jsDelivr, so the repo must stay **public**.

## Offline / local
```bash
python3 serve.py
```
Open http://localhost:8000 once while online. `sw.js` caches the ~325 MB game, so it then runs with no network.

## Files
- `game.js` – loader (jsDelivr mirrors + retries, mobile/iPad tuning, black-screen fix)
- `sw.js` – offline cache
- `serve.py` – local server with Range + wasm support
- `Build/`, `StreamingAssets/` – the game
