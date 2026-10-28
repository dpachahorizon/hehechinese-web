# studio — image generation for hehechinese.com

Orphan branch, never merged and never deployed. Claude writes `jobs/<date>.json` (+ reference pictures in `ref/`)
and pushes; `.github/workflows/generate.yml` calls the Gemini API (Nano Banana) with the repository secret
`GEMINI_API_KEY` and commits the pictures to `out/<job>/`. Claude picks the best variant and puts it on the site
from its own data scripts. Prices ~0.04–0.07 USD per picture.

## songs

Same pattern for songs: Claude writes `songs/jobs/<job>.json` (style + lyrics built only from lesson words) and
pushes; `.github/workflows/songs.yml` calls Lyria (`lyria-3.5`, Gemini API, same secret) and commits the takes to
`songs/out/<job>/`. ~0.08 USD per take. Image jobs stay in `jobs/` (generate.yml), song jobs never touch it.
Model `fal:<app>` (e.g. `fal:minimax/music-3`) goes through fal.ai instead, with the repository secret `FAL_KEY`;
lyrics section tags are lowercased for it ([verse], [chorus]).

## media (podcast MP3 on Bunny)

Since 28 Oct 2026 the podcast MP3 are not in git: they live in the Bunny Storage zone `hehechinese-media` and are served from
`https://media.hehechinese.com/podcast/audio/<file>` (task 2026-10-28-mp3-poza-repo.md). `media/jobs/<job>.json`
(`{"ref", "path", "dest"}`) → `.github/workflows/media.yml` uploads `<path>/*.mp3` of that ref with `tools/media-upload.py`
(secret `BUNNY_STORAGE_KEY`; an existing name is never overwritten) and commits the report to `media/out/<job>.json`.
New volumes go straight from the Mac (`wideo-lekcje/media-upload.py`, asks first). `.github/workflows/history.yml`
removes `podcast/audio/` from the git history: a push of the file is a dry run, apply only by hand after Dave's yes.
