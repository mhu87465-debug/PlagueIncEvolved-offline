# Plague Inc (web) – Google Sites + offline

- **Google Sites:** push this repo to your own GitHub, edit the URL in `google-sites-embed.html` to `cdn.jsdelivr.net/gh/<you>/<repo>/game.js`, then in Google Sites: Insert > Embed > Embed code > paste it.
- **Offline:** `python3 serve.py` → open http://localhost:8000 once (it caches ~325 MB via `sw.js`); afterwards it runs with no network.
