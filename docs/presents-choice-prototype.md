# Presents — persistent pile prototype

Preview: `gifts-choices.html?v=persistent-pile-v3`.

One board stays on screen for the entire round. Every present is sealed at the start, including presents that can appear on later edges. Opened presents stay open, untouched gifts keep their contents and colours, and row/column bonuses add to the board. Replay restores the same complete board so different choices can be compared.

## Round rules

- Three starting picks, one click per present. The private Open button can pick randomly; Watch a round can autoplay.
- Double charges the next cash present. Coal never removes money or consumes Double. Total multipliers apply to all collected cash and future cash.
- Chain Reaction reserves and opens actual unopened gifts on this board. A Chain can find another Chain. It never targets the final gift.
- Extra-pick awards cannot exceed the remaining sealed gifts. The reveal reports the effective award; when every remaining pick is already funded, it says so rather than showing a misleading “+0”.
- If normal picks finish before the funded ending is available, a visible **Encore** adds one to three picks. Its cue follows the ordinary prize collection. Any necessary new edge arrives on that cue; the old board remains intact.
- The gold **Final gift** at the bottom-right of the original 3×3 pile is ordinary cash, fixed at round start and reserved until the end. It opens automatically, so even a late Double has a cash gift to boost. It is not an adjusted payout.
- The final total holds until Reset or a new round. Reset cancels queued opens and audio, then fades the overlay. Private controls remain available throughout.

## Range guarantees

The five private ranges remain $10–100, $100–1,000, $1,000–2,500, $2,500–10,000 and $90–150. The range is omitted from the stream rendering. The last range uses the same opening/pacing family as Game 1, with the funding adjusted to its tighter range.

Each pool is funded before play. If `S` is all base cash, `F` the product of its total multipliers and `B` its largest cash gift, the complete pool satisfies:

- `S × F` reaches the private band minimum.
- `(S + B) × F` stays within its maximum, covering the one possible Double.

Every partial choice is therefore upper-bounded. Encore only adds opportunities to open distinct committed gifts, so the full pool is a finite fallback for the lower bound. The final cash is withheld until owed Chain opens finish. No cash value is rerolled, deducted, clamped or corrected at the end. Ordinary cash is at most $25; Double can award up to $50 before total multipliers. At most 25 gifts, including the final present, can open.

Private bands put 75% of rounds in the lower half of the selected range. Most ranges use four bands; the tighter $90–150 range uses two bands to avoid unnecessarily long rounds. The selected band and entire prize pool remain outside the public renderer.

## Save, replay and privacy

The prototype uses its own session key, `faith-presents-persistent-round-v3`. The earlier fresh-pile save is preserved under its old key. Version 2 rounds cannot be migrated because their coordinates were reused across different piles.

Reload reconstructs the exact sealed pool and selected history, validates accounting, and resumes absolute reveal/Encore/final clocks. Replay retains both outcome seed and visual identity; a new round changes them. “See unopened gifts” is available only after the final reveal, because those rewards remain live choices during play.

These prototype changes do not modify the production Presents engine, private desk, saved live settings or existing OBS URLs. Only the Choice Lab page and its isolated modules are updated.

## Backups

- `presents-choices-before-persistent-board-2026-11-30` preserves the fresh-pile prototype at `f0bda79b96cff51a0ac55b51f205c01a0a15127d`.
- `presents-variety-before-real-choices-2026-11-30` preserves the prior persistent-looking, sequence-driven prototype at `1111f7cd2f2a576126bd54abcae421024ea90994`.
- The earlier Variety preview remains at `gifts-variety.html`; production remains at `gifts.html`.

The current revision is developed in the independent external-drive worktree `Presents Persistent Board Prototype`, because the APFS editing image was under separate storage maintenance. No image compaction or recovery-store maintenance was performed for this change.
