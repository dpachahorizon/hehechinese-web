# hehechinese-web

The public website. **Nothing private goes in here** — this folder is pushed to
GitHub and served to anyone with the link. School PDFs, lesson notes and
anything about the children live in `../HeHeChinese/` and stay there.

## Layout

```
index.html      hub, renders whatever is in content.json
content.json    the list of things shown on the hub
flagi/          Countries in Chinese (59 countries, audio, tone colours)
flagi/audio/    59 .m4a clips, filename = toneless pinyin
_headers        cache rules: audio for a year, pages never
```

## Adding something to the hub

Edit `content.json` only. One entry:

```json
{
  "title": "Guess-along videos",
  "subtitle": "One character per beat",
  "description": "One or two sentences.",
  "icon": "🎬",
  "href": "wideo/",
  "status": "live",
  "tags": ["video"]
}
```

`status` is `live`, `building` or `idea`. Only `live` entries with an `href`
become clickable; the rest render as dashed "not yet" cards. No HTML to touch.

## Deploying

```bash
git add -A
git commit -m "what changed"
git push
```

Netlify builds from `main` and publishes in about 20 seconds. Only changed
files are uploaded. Every deploy is kept, so any of them can be republished
from Netlify → Deploys if something breaks.

## Re-recording audio

Scripts live in `../HeHeChinese/03-materialy/flagi-panstw/skrypty/`. After
replacing any clip, copy it into `flagi/audio/` and bump `AUDIO_V` in
`flagi/index.html` — otherwise browsers keep the old one for a year.
