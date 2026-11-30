# Site header: OOK glitch background (v6.28)

v6 = v3 (7a86faa) behavior plus overlay-only glitch on pages that have their own header art, plus a new Home wallpaper. The v4/v5 NFT-banner-on-every-tab change is gone.

- **/skullz:** v6.23 uses `nft-banner-skullz-2400/1200` (Coty's skulls / chart / gold-gun portrait). v6.24 moves the 10 nav tabs into one compact yellow-on-black pill row *below* a full-width 3:1 banner (header grows to fit); mobile logo + MENU sit in a bar under the banner. Scoped to `html.tt-site-ook-nft-skullz`.
- **/mr-toastys-nft-wall:** unchanged from v3 (neon shutter `nft-banner-2400/1200` + glitch under the tabs).
- **/town:** v6.28 is a quieter living skybox: 2-3 floating neon billboards, one small bird flock, and an occasional blimp or flying toaster. Day/night, sun, and the big #FFD400 moon stay. The header sky continues the town iframe's sky upward — the header's bottom edge is the same color as the top of the town scene, so there is no hard seam. Override with `?hour=` / `?skytime=` or `?shift=` (also forwarded to the town iframe). Scoped to `html.tt-site-ook-town`. Other pages, including /skullz v6.24, are unchanged. v6.27 on main keeps the skybox off until this is approved.
- **Default pages** (Shop, Ashley, About, Food Reviews, ...): unchanged from v3 (dark OOK field + glitch).
- **Pages with their own header art** (/arcade neon sign, /mr-toastys-merch if it returns, or any page whose header wrap already has a background image / canvas / video): ONLY a calm transparent glitch canvas over their own header (`html.tt-site-ook-ovl`). Their background is not replaced, hidden or recolored.
- **Home:** `#tt-topwall .tw-img` picture swapped from this footer file to `home-wall-v2-2400/1200` (neon "Hello my name is Mr. Toasty" shutter wall), shown whole (fit to width, `100% auto`) over a dark blurred fill of the same picture (`home-wall-v2-fill`). The calm glitch canvas is mounted inside `#tt-topwall`, so it covers the whole wallpaper area under all content and tabs. Hourly Home code-block rebuilds do not undo this. v6.1: the script measures the header/nav bottom and the Daily Glitch box at runtime and places the whole picture full-width directly below the tabs (centered in the gap if there is spare room). If the gap is shorter than the picture, Daily Glitch is pushed down just enough (transparent top border on `#tt-notice`, `--tt-wall-push`) and the wall area height is extended to match (`--tt-wall-h`, beating Home's `max(46.875vw,850px)`). Fallbacks if measuring fails: CSS defaults (full width, 50% desktop / 72% mobile).

Palette: #FFD400, #DEBC13, #F6392E, #0C87CC. `prefers-reduced-motion: reduce` gets one static frame. Canvas and veil are `pointer-events:none`.

## One-line tag (sitewide Footer Code Injection)

```html
<script src="https://therapytoaster.github.io/tt-live/site-header/header-bg.js?c=SHORTSHA" defer></script>
```

Do not load this folder as a page.
