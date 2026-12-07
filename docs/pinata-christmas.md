# Christmas Piñata

A separate Christmas Royalty theme for the existing piñata game. Birthday Royalty stays available. Both use the same transparent 420 × 460 display and gameplay rules.

## Faith's controls

1. Open Piñata settings and select the saved game to copy.
2. Choose **Christmas Royalty** under **Theme**, give it a Christmas name, then use **Save as new version**.
3. Open its private controls. The copy keeps that game's prize table, four total ranges, username ranges, volume, hit count and celebration thresholds.
4. Use the existing permanent Piñata OBS display URL. It follows the game started in the private controls.

The Christmas version prepared for Faith inherits her fixed five-hit game. The theme itself does not change payouts or add bonus hits. A game already in progress keeps the theme it started with, even if saved settings change.

Practice in settings is private. **Watch a full game** and the three celebration buttons do not start a live viewer game. The animation close-up also has a Birthday/Christmas selector.

## Artwork

Built-in image generation produced transparent PNG edits of the approved Birthday Royalty assets. Original artwork remains intact. Christmas uses ruby red, emerald, gold and ivory, holly accents, a peppermint grip and holiday candy. Confetti, reward text and the fitted final-total plaque share that palette; the surrounding overlay remains transparent.

Assets: `public/assets/pinata/christmas-crown-v1.png`, `christmas-bat-v1.png`, `christmas-candy-v1.png`. Exact generation prompts and source references are in `christmas-pinata-prompts.json`.

## Validation

Run `npm test` and `npm run build`. Theme tests cover legacy Birthday defaults, saved copies, shared settings, fixed hit/range preservation and active-round isolation. Check both themes in `pinata-art-preview.html?theme=christmas`, including cash, multiplier, final break and all celebration tiers. Preview backdrops are private controls only.
