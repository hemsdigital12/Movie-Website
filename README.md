# Hemora - Movie & TV Series Discovery Website

Search, browse and keep a watchlist of movies and TV series. Catalogue data comes from the PakiDev MovieBox API.

Playback and downloads are not connected.

## Setup on Vercel

1. In your project, open **Settings → Environment Variables**.
2. Add `PAKIDEV_API_KEY` with your key. Enable it for Production and Preview.
3. Redeploy.

Never put the key in `config.json`, HTML, browser JavaScript or a committed `.env` file.

## API

The browser calls `GET /api/moviebox?endpoint=...` (see `api/moviebox.js`), which adds the key on the server.

| Endpoint | Parameters | Used for |
|----------|------------|----------|
| `home` | | Homepage |
| `trending` | `page`, `perPage` | Trending rows |
| `search` | `q`, `page`, `perPage`, `subjectType` | Search |
| `suggest` | `q` | Search suggestions |
| `filter` | `genre` (required), `country`, `year`, `subjectType`, `sort`, `page`, `perPage` | Filtered browsing |
| `cartoons` | `page`, `perPage` | Cartoons |
| `detail` | `subject_id` | Title page |
| `similar` | `subject_id` | Recommendations |
| `seasons` | `subject_id` | Season list |
| `episodes` | `subject_id`, `season` | Episode list |

The provider allows 100 requests a minute per key, shared by all visitors, so responses are cached on Vercel.

## Run locally

`npm start` serves the pages only, at http://localhost:8080. To run the API as well, use `vercel dev` with `PAKIDEV_API_KEY` set.

## License

MIT License - feel free to use this project for your own website.

## Credits

- **Developed by**: [Godszeal](https://github.com/Godszeal)
