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
