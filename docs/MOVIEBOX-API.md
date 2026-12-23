# MovieBox API integration

Hemora's homepage, search, title details, season/episode lists, recommendations, cartoons, filters, subtitle metadata, and audio-language metadata now use the PakiDev MovieBox API through the server-side Vercel adapter.

## Configure the API key

1. Regenerate the API key previously pasted into chat; treat it as compromised.
2. In Vercel, open the Movie-Website project.
3. Go to **Settings → Environment Variables**.
4. Add `PAKIDEV_API_KEY` with the newly generated key.
5. Select Production and Preview (and Development if needed), save, then redeploy.

Never put the key in `config.json`, HTML, browser JavaScript, or a committed `.env` file.

## Integrated endpoints

All browser requests go through `GET /api/moviebox?endpoint=...`. The server adds the secret `x-api-key` header.

| Endpoint | Hemora feature |
|---|---|
| `home` | Homepage feed and featured sections |
| `trending` | Trending rows and trending page |
| `search` | Movie and series search |
| `suggest` | Search autocomplete |
| `detail` | Movie/series metadata |
| `seasons` | Series season list |
| `episodes` | Season episode lists |
| `similar` | More Like This recommendations |
| `cartoons` | Cartoons/animation discovery |
| `filter` | Genre-based catalog filtering |
| `subtitles` | Subtitle metadata and available links |
| `dubs` | Audio-language metadata |

Example requests:

- `/api/moviebox?endpoint=search&q=Avatar`
- `/api/moviebox?endpoint=detail&subject_id=SUBJECT_ID`
- `/api/moviebox?endpoint=episodes&subject_id=SUBJECT_ID&season=1`
- `/api/moviebox?endpoint=filter&genre=Action&page=1&perPage=24`

## Playback

Hemora playback is connected to the documented ShowBox H5 media routes through `GET /api/catalog?endpoint=media`. The adapter requests `/subject/play`, `/subject/download`, and `/subject/caption` using the selected title's `subjectId`, `detailPath`, season, and episode. The player reads the returned stream variants, download variants, and captions for quality selection and subtitle controls. Playback requests are made fresh rather than reusing cached stream URLs.

The separate signed Mobile BFF routes in `api/showbox-api.js` are not used by the website because the provider reports a regional restriction for this deployment region. The integration does not route around that restriction; it uses only the H5 access path already exposed by the provider. If the H5 service itself denies access, Hemora shows the upstream error rather than trying another region or mobile route.

## Notes

The browser client normalizes common MovieBox response envelopes and field aliases for Hemora's existing cards and detail components. Provider response formats can vary; if an endpoint changes its schema, update the normalizer in `js/moviebox-api.js`.
