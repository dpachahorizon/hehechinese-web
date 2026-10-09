# studio — image generation for hehechinese.com

Orphan branch, never merged and never deployed. Claude writes `jobs/<date>.json` (+ reference pictures in `ref/`)
and pushes; `.github/workflows/generate.yml` calls the Gemini API (Nano Banana) with the repository secret
`GEMINI_API_KEY` and commits the pictures to `out/<job>/`. Claude picks the best variant and puts it on the site
from its own data scripts. Prices ~0.04–0.07 USD per picture.
