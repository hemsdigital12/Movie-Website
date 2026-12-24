# Hemora - Movie & TV Series Streaming Website

A movie and TV series discovery and streaming interface.

The old server and API integrations have been removed. A new API is to be integrated, so listings, search, playback and downloads do not work yet.

## Run the frontend locally

```bash
npm start
```

Then open http://localhost:8080.

## Endpoints the frontend still calls

| Path | Called from |
|------|-------------|
| `/api/catalog` | `js/api.js` |
| `/api/moviebox` | `js/moviebox-api.js` |
| `/api/proxy` | `js/utils.js`, `config.json` |

Keep API keys in server environment variables, never in frontend files.

## License

MIT License - feel free to use this project for your own streaming website.

## Credits

- **Developed by**: [Godszeal](https://github.com/Godszeal)
