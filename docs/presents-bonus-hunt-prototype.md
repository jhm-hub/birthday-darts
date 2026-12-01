# Presents — Bonus Hunt prototype

Preview: `gifts-hunt.html?v=bonus-pop-v2`.
Comparison: `gifts-choices.html?v=five-by-five-v4` remains the previous 5×5 game.

## Play

Choose one of the existing private ranges, optionally enter a viewer, and click presents or **Open a present**. **Watch a round** plays automatically; Pause, New hunt, ranges and Reset remain available. The selected minimum is visibly secured at the start. The five initial manual picks are real chances: only bonuses found in the board add picks or linked openings.

The 5×5 board contains 25 selectable presents, with the same richer Candy Confetti art and compact transparent 420×460 stage. There is no reserved gold present. Opened presents stay open, and untouched presents keep their contents and colours. Finding a row or column bonus can add a sixth edge; future gifts are sealed before play too. No automatic capacity expansion occurs.

- **Cash** adds small base amounts to bonus winnings. The secured bank never gets multiplied.
- **Bonus multipliers** apply to collected and future bonus cash. Stronger rare multipliers allow substantial wins without large ordinary cash gifts.
- **Double** charges the next cash gift. Additional Doubles stack; coal does not spend the charge. An unused charge can expire when the hunt ends.
- **Chain** links nearby unopened presents and opens them automatically without spending manual picks. Distance determines candidates; tied positions are randomized without consulting their prizes. Another Chain can extend the route.
- **Coal** awards no money and stops any remaining links in the current cascade. The stopped gifts remain unopened and selectable later. Manual picks, collected bonus cash, bonus multipliers and the secured bank remain intact.
- **Extra picks, rows and columns** grant only the available remaining manual picks. A reveal reports the actual grant.

There are no rescue Encores, no compulsory bonus in the opening picks, no mandatory final gift and no replacement board. A hunt finishes when both manual picks and the earned chain queue run out. Cash, coal, a multiplier or an unused Double can be the last reveal. The total holds until Reset or New hunt. Reset cancels pending actions and sounds immediately and fades the existing display.

## Range and randomness

`total = secured bank + bonus cash × bonus multiplier`.

The bank is the selected range minimum. Every prize is sealed before the first choice. The board's proof bounds every possible choice order below `maximum − minimum` bonus money, including stacked Doubles and chained openings. There is no hidden minimum band, adaptive prize rewrite, late balancing payout or final clamp.

The proof counts the cost of discovering bonus cards. With five manual picks, the maximum number of productive cards is at most `5 + Σ max(0, grant − 1)` across every Chain and manual-grant card. For each possible number of collected multiplier cards and Double cards, those cards consume productive slots. The remaining slots bound the number of cash gifts; the largest eligible cash values, multiplier product and stacked Double allowance bound all orders. Coal interruptions and unopened edges only reduce that bound.

Boards vary in boost, Chain, extra-pick and coal composition. Lower payouts are favored through board-content probabilities, not by secretly requiring extra opens or selecting a second payout floor. Distribution measurements are sampled blind routes; deliberate choices can change the result.

## Save and comparison

This isolated prototype uses `faith-presents-hunt-round-v1` in session storage and `faith-presents-hunt-preferences-v1` for preferences. It never writes the original game, private desk or earlier prototype stores. Reload validates the exact sealed board, action history and accounting, then resumes absolute reveal clocks. Replay restores the original gifts and colours. Unopened-gift inspection appears only after the final reveal.

The previous game remains at its existing URL and is also preserved by tag `presents-before-bonus-hunt-2026-11-30` at `0a670bbdb673688ed8a59c326503294a2392e97e`. The new page links directly to that comparison. Existing OBS URLs and live settings are unchanged. This preview is for testing the new rules before any production integration.

## Chain and stacked-bonus presentation

The second Hunt art/audio pass keeps the same sealed-board rules and save format. Chain gifts send short pixel trails to each actual new target, including the third gift, with matching contacts at 360, 580 and 800 ms after reveal. The persistent route and a small NEXT marker identify which linked gift opens next. An extended Chain builds more strongly than an initial one.

Big multipliers and stacked bonuses receive contained pixel bursts and a brief three-contact casino cue. The bottom bar shows the old and new bonus factor; the total and persistent bonus badge still change exactly at the existing 720 ms collection contact. The secured bank is never multiplied. Double charges and boosted cash retain their 280 ms and 620 ms contacts. No new delays, louder master volume or looping sound bed are added.

Accents use saved absolute timestamps so reload joins the current effect. Reduced-motion mode keeps the amounts and next-gift marker without moving bursts. Reset cancels the same sound bus and pending picks immediately. The complete first Hunt version is preserved at tag `presents-hunt-before-bonus-pop-2026-11-30` (`3c29dcb3b19092205b64d67fe0aec646b5907ba6`).

## Prototype sampling

Two independent blind-route samples covered 3,000 completed rounds, with no out-of-range result. About 74.3% finished in the lower half overall. The pooled per-mode rates were 71.2%, 76.2%, 76.5%, 79.2% and 68.5% (the last is $90–$150). These are estimates, not a 75% guarantee for every mode. Rounds averaged roughly 7–8 openings with genuine 5-pick finishes and observed cascades reaching 32 openings. Ordinary cash stays $1–$25; stronger rare bonus multipliers create the large jumps.
