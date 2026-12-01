# Presents — 5×5 pile prototype

Preview: `gifts-choices.html?v=five-by-five-v4`.

A 5×5 board starts every round: 24 selectable presents and the reserved final gift. The same board stays on screen for the entire round, and bonuses can add a sixth row or column (up to 6×6). Every present is sealed at the start, including presents that can appear on later edges. Opened presents stay open, untouched gifts keep their contents and colours, and row/column bonuses add to the board. Replay restores the same complete board so different choices can be compared.

## Round rules

- Three starting picks, one click per present. The private Open button can pick randomly; Watch a round can autoplay.
- Double charges the next cash present. Coal never removes money or consumes Double. Total multipliers apply to all collected cash and future cash.
- Chain Reaction reserves and opens actual unopened gifts on this board. A Chain can find another Chain. It never targets the final gift.
- If the first three choices contain no useful bonus, a separate **Birthday Bonus** adds one pick after the third prize collection. The chosen gift keeps its original reward; this is a visible round bonus, not a rerolled third present.
- Extra-pick awards cannot exceed the remaining sealed gifts. The reveal reports the effective award; when every remaining pick is already funded, it says so rather than showing a misleading “+0”.
- If normal picks finish before the funded ending is available, a visible **Encore** adds one to three picks. Its cue follows the ordinary prize collection. Any necessary new edge arrives on that cue; the old board remains intact.
- The gold **Final gift** at the bottom-right of the starting 5×5 pile is ordinary cash, fixed at round start and reserved until the end. It opens automatically, so even a late Double has a cash gift to boost. It is not an adjusted payout.
- The final total holds until Reset or a new round. Reset cancels queued opens and audio, then fades the overlay. Private controls remain available throughout.

## Range guarantees

The five private ranges remain $10–100, $100–1,000, $1,000–2,500, $2,500–10,000 and $90–150. The range is omitted from the stream rendering. The last range uses the same mechanics and presentation, with the funding adjusted to its tighter range.

Each pool is funded before play. If `S` is all base cash, `F` the product of its total multipliers and `B` its largest cash gift, the complete pool satisfies:

- `S × F` reaches the private band minimum.
- `(S + B) × F` stays within its maximum, covering the one possible Double.

Every partial choice is therefore upper-bounded. Encore only adds opportunities to open distinct committed gifts, so the full pool is a finite fallback for the lower bound. The final cash is withheld until owed Chain opens finish. No cash value is rerolled, deducted, clamped or corrected at the end. Ordinary cash is at most $25; Double can award up to $50 before total multipliers. At most 36 gifts, including the final present, can open.

Private half-range bands put 75% of rounds in the lower half of the selected range. Wider bands leave more room for different fixed choices to finish before every present has opened. The selected band and entire prize pool remain outside the public renderer.

## Save, replay and privacy

The prototype uses its own session key, `faith-presents-persistent-round-v4`. Earlier prototype saves remain under their old keys. Old rounds are not reinterpreted as a new pool or silently rerolled.

Reload reconstructs the exact sealed pool and selected history, validates accounting, and resumes absolute reveal/Encore/final clocks. Replay retains both outcome seed and visual identity; a new round changes them. “See unopened gifts” is available only after the final reveal, because those rewards remain live choices during play.

These prototype changes do not modify the production Presents engine, private desk, saved live settings or existing OBS URLs. The Choice Lab uses an optional sixth-dimension motion setting; the shared helper retains its original five-dimension default. Production controls and prize engines are unchanged.

## Backups

- `presents-before-five-by-five-2026-11-30` preserves the 3×3-start persistent prototype at `b5562d9f2667e2c9a9d85226bf29e435f16f6301`.

- `presents-choices-before-persistent-board-2026-11-30` preserves the fresh-pile prototype at `f0bda79b96cff51a0ac55b51f205c01a0a15127d`.
- `presents-variety-before-real-choices-2026-11-30` preserves the prior persistent-looking, sequence-driven prototype at `1111f7cd2f2a576126bd54abcae421024ea90994`.
- The earlier Variety preview remains at `gifts-variety.html`; production remains at `gifts.html`.

The current revision is developed in the independent external-drive worktree `Presents Persistent Board Prototype`, because the APFS editing image was under separate storage maintenance. No image compaction or recovery-store maintenance was performed for this change.
