# MovieBox API integration

This repository now includes a secure server-side adapter for the PakiDev MovieBox catalog API.

## 1. Configure the API key

1. Regenerate the API key that was pasted into chat; treat that old key as compromised.
2. In Vercel, open the Movie-Website project.
3. Go to **Settings → Environment Variables**.
4. Add `PAKIDEV_API_KEY` with the newly generated key.
5. Select Production and Preview (and Development if needed), save, then redeploy.

Do not put the key in `config.json`, HTML, browser JavaScript, or a committed `.env` file.

## 2. Server endpoint

All browser requests go through `GET /api/moviebox?endpoint=...`. The Vercel function adds the secret `x-api-key` header and forwards only allow-listed query parameters.

Supported endpoint values:

| endpoint | Required query | Purpose |
|---|---|---|
| `search` | `q` | Search titles |
| `home` | — | Home feed |
| `trending` | — | Trending/latest titles |
| `cartoons` | — | Animation feed |
| `filter` | `genre` | Filter by genre/country/year/type/sort |
| `detail` | `subject_id` | Full title metadata |
| `seasons` | `subject_id` | Season list |
| `episodes` | `subject_id` | Episodes; optional `season` (defaults to provider default) |
| `similar` | `subject_id` | Related titles |
| `dubs` | `subject_id` | Audio and subtitle track metadata |
| `subtitles` | `subject_id` | Subtitle metadata |
| `suggest` | `q` | Search suggestions |

Examples:

- `/api/moviebox?endpoint=search&q=Avatar`
- `/api/moviebox?endpoint=detail&subject_id=YOUR_SUBJECT_ID`
- `/api/moviebox?endpoint=episodes&subject_id=YOUR_SUBJECT_ID&season=1`
- `/api/moviebox?endpoint=filter&genre=Action&subjectType=1&sort=popular&page=1&perPage=24`

The adapter returns the provider's JSON response without assuming undocumented response fields. Provider errors (including 401 and 429) are passed through for diagnosis.

## 3. Browser client

Load `/js/moviebox-api.js` on a page after the main application scripts. It exposes:

```js
window.CineMind.moviebox.search('Avatar');
window.CineMind.moviebox.home();
window.CineMind.moviebox.detail('SUBJECT_ID');
window.CineMind.moviebox.episodes('SUBJECT_ID', 1);
```

Each method returns a Promise containing the provider JSON. Inspect the returned `data` object before binding fields in UI components because the API documentation supplied for this integration does not include complete response schemas.

## 4. Playback and licensing

This adapter deliberately covers catalog discovery and metadata only. It does not proxy the provider's stream/download endpoints or implement VIP-restriction bypasses. Connect playback only to media sources you are authorized to use and that the provider makes available under its terms.

## 5. Limits

The supplied API documentation states a limit of 100 requests per minute per key. Cache catalog responses where appropriate and avoid firing a request on every keystroke; debounce search/suggestion calls.
