# home-gallery — Home "The 3D Art Gallery" card + ticker lead item

Versioned, new files only (not referenced until the Home MAIN block / Footer Code Injection is pasted).

- `ttgal-v1.css` — styles for the museum-facade card `#ttgal` (inserted above the ARTcade card `#ttarcb`).
- `ttgal-facade-960.webp`, `ttgal-facade-640.webp` — real screenshot of the 3D gallery entrance (lazy-loaded, srcset).
- `ttgal-ticker-v1.js` — adds a clickable "NEW: The 3D Art Gallery is open" item as the FIRST item of the caution-stripe scroller (Squarespace announcement bar). Skips `/art-gallery`. Footer Code Injection tag:
  `<script src="https://therapytoaster.github.io/tt-live/home-gallery/ttgal-ticker-v1.js?v=SHORTSHA" defer></script>`

The Home MAIN block gets the card via `/workspace/gallery-home/apply_gallery_home.py` (idempotent patch).
