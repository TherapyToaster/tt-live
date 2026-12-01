# Credits — Mr. Toasty's CyberToaster Kart

## Coty's Cybertruck

The player truck is a **hand-authored** real-time mesh (watertight extruded prism plus dress parts), measured against Coty Lake's own photographs and production Cybertruck proportions. It is **not** a third-party Tesla / Cybertruck asset.

Photo textures (Coty Lake, used with permission — they are his photos):

- Yellow **THERAPY TOASTER** plate, perspective-corrected and sharpened from `ref/crash-dealership.jpg` (the night plate in `ref/coty-truck-night.jpg` was also consulted; the dealership crop is sharper).
- **THERAPYTOASTER.com** + thin gold-line flag tailgate sticker, perspective-corrected and sharpened from `ref/coty-truck-rear.jpg`.
- The real rear state plate visible in that photo is **not** used in the game.

## Evaluated but not used

- **Cybertruck** by Mobolaji on [Poly Pizza](https://poly.pizza/m/Jpar3f32mt), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Downloadable without login (`https://static.poly.pizza/bd53628e-9ef8-4809-a8e1-8aa680186d0f.glb`). A stylized low-poly / toy treatment (~19k tris, cartoon four-spoke wheels) that did not match Coty's photos closely enough to use as the hero vehicle.

No Kenney, Quaternius, or Sketchfab packs were shipped in this build. Palms, birds, stilt houses, the coast, skyline, and other scenery are original procedural models in this project.

## Style reference

The player truck's comic silhouette, cel shading, ink outlines, and the yellow-jacket skeleton driver are modeled after Coty Lake's hand-inked illustration (`ref/model-ref.png`, frame from `ref/model-ref.mp4`), with his Therapy Toaster plate, tailgate sticker, light bars, rails, and tonneau added on top.

## Engine

- [three.js](https://threejs.org/) r160.1, MIT License.

## License of this game

A free, just-for-fun game. Redistribute the bundled `index.html` with this `CREDITS.md` file so the photo credit and the evaluated CC-BY model remain recorded.


## Skullz Graveyard
Original family-friendly graveyard track, tombstones, crypt, and scenery, hand-authored for this game (not copied from the illustration, which was used only as a style reference).

## Toaster Town and Toasty's Prize Floor tracks
All embedded art is Coty Lake's own, re-encoded small (WebP) by `tools/make_tks_art.py` into `src/34-tks-art.js` from his live games (therapytoaster.com):
- Mr. Toasty neon logo (`town/assets/mr-toasty-neon-logo-official.png`): Therapy Toaster HQ, the Prize Floor arch.
- Game posters (`prize-floor/assets/poster/*`: The Crypt, Toasty Diner, Toaster Pit, No Signal, Crumb Dungeon, Kart): arcade cabinets and The Crypt.
- Skullz art (`prize-floor/assets/art/skz-*`, Mr. Toasty's Skullz / Glitched Skullz) and Coty's own SkulRz PFP and Messed and Mixed NFTs (`pit-skulrz*`, `pit-messed*`; the Toaster Pit credits them as Coty's NFTs): Skull Bowl panels and the gallery walls.
- Toaster Pit slot symbols (`prize-floor/assets/sym/*`): the giant TOASTER PIT reels.
Buildings, townsfolk, birds, rocket, radio tower, cabinets, claw, prize wheel, bumpers, and tokens are original procedural models. The GIF pack from other artists isn't used in the kart game yet.
