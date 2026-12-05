# Presents — Bonus Hunt prototype

## December 4: new rounds start at $0

New rounds use `payoutVersion: 1`: `bankCents` and `cashCents` begin at zero.
Every displayed dollar comes from cash gifts and total multipliers. If the last
actual gift would finish below the selected minimum, that gift reveals an
explicit `finishMultiplier`, shows the subtotal × factor = result, and uses the
existing multiplier sound in place of the ordinary cash cue. Its longer read
hold finishes before the final celebration. No extra cash is inserted.

The visible calculation is `total = cashCents × multiplier`. The selected final
range still applies. Saved older rounds and Replay retain their previous rules
and accounting; their protected opening bank is never removed or hidden. The
sections below document that earlier bank-plus-bonus format and its preserved
board design.

Preview: `gifts-hunt.html?v=cascade-mix-v4`.
Comparison: `gifts-choices.html?v=five-by-five-v4` remains the previous 5×5 game.

## Play

Choose one of the existing private ranges, optionally enter a viewer, and click presents or **Open a present**. **Watch a round** plays automatically; Pause, New hunt, ranges and Reset remain available. The selected minimum is visibly secured at the start. The five initial manual picks are real chances: only bonuses found in the board add picks or linked openings.

The 5×5 board contains 25 selectable presents, with the same richer Candy Confetti art and compact transparent 420×460 stage. There is no reserved gold present. Opened presents stay open, and untouched presents keep their contents and colours. Finding a row or column bonus can add a sixth edge; future gifts are sealed before play too. No automatic capacity expansion occurs.

- **Cash** adds small base amounts to bonus winnings. The secured bank never gets multiplied.
- **Bonus multipliers** apply to collected and future bonus cash. Stronger rare multipliers allow substantial wins without large ordinary cash gifts.
- **Double** charges the next cash gift. Additional Doubles stack. A last-pick Double pays cash instead, and an outstanding charge is paid out when the hunt ends rather than expiring.
- **Chain** links nearby unopened presents and opens them automatically without spending manual picks. Distance determines candidates; tied positions are randomized without consulting their prizes. Another Chain can extend the route.
- **Extra picks, rows and columns** grant only the available remaining manual picks. A reveal reports the actual grant.
- **Cash fallback** is committed with each bonus. If a bonus has nothing useful left to improve, it pays that cash instead. No new board contains coal, a zero-value gift or an effect that cancels earned Chain openings.

There are no rescue Encores, no compulsory bonus in the opening picks, no mandatory final gift and no replacement board. A hunt finishes when both manual picks and the earned chain queue run out. Its final reveal pays cash or increases collected bonus money; charges are not discarded. The total holds until Reset or New hunt. Reset cancels pending actions and sounds immediately and fades the existing display.

## Range and randomness

`total = secured bank + bonus cash × bonus multiplier`.

The bank is the selected range minimum. Every prize is sealed before the first choice. The board's proof bounds every possible choice order below `maximum − minimum` bonus money, including stacked Doubles and chained openings. There is no hidden minimum band, adaptive prize rewrite, late balancing payout or final clamp.

The proof counts the cost of discovering bonus cards. With five manual picks, the maximum number of productive cards is at most `5 + Σ max(0, grant − 1)` across every Chain and manual-grant card. It accounts for effective multiplier and Double cards, cash fallbacks on other bonuses, and payment of a remaining charge. A card cannot count as both an effective bonus and its replacement cash. This reserves the fallback money before play rather than clamping a payout afterward.

Boards vary in boost, Chain and extra-pick composition. Lower payouts are favored through board-content probabilities, not by secretly requiring extra opens or selecting a second payout floor. Distribution measurements are sampled blind routes; deliberate choices can change the result.

## Chain and multiplier mix

New hunts use board generation 3, with more opportunities to find multiple total multipliers and two- or three-gift Chains. Chain cards are placed on the initial 5×5 alongside growth and multiplier opportunities; their positions are sealed before the first choice. A Chain can open another Chain, find a multiplier, or use a pending Double on cash. Short rounds remain possible; a rare cascade can grow much longer. The starting choices, positive fallback rules and payout proof are unchanged. Chain targeting still uses nearest unopened positions and randomized ties, without consulting the prizes inside them.

The bottom-bar headline retains the current Chain progress during multiplier and extension reveals. This keeps a longer cascade readable without adding another meter or covering the board.

Generation is committed when the board is created. Existing version-2 sessions without a generation tag continue with their exact original gifts, amounts and clocks; Replay uses that same generation. Only New hunt uses the updated mix. The previous generator is preserved in source, and the complete prior release is tagged `presents-hunt-before-cascade-tuning-2026-11-30`.

An independent comparison used the same blind choice strategy for 500 rounds per version, 100 in each range:

| Observed outcome | Previous mix | Updated mix |
| --- | ---: | ---: |
| At least one Chain | 30.8% | 50.4% |
| A Chain extended another Chain | 7.0% | 19.6% |
| Two or more total-multiplier hits | 0.6% | 6.2% |
| Five-pick finish | 24.4% | 25.8% |
| Average presents opened | 7.60 | 8.93 |
| Entire visible board opened | 0.8% | 1.2% |

Every sampled reveal was useful and every final total stayed in range. The funded board proof, rather than the sample alone, supplies the ceiling guarantee. The updated sample finished in the lower half 81.8% of the time overall (77–86% by range), versus 74.2% before. These are sample estimates, not promised frequencies for an individual viewer or session.

## Save and comparison

This isolated prototype uses `faith-presents-hunt-round-v1` in session storage and `faith-presents-hunt-preferences-v1` for preferences. It never writes the original game, private desk or earlier prototype stores. Reload validates the exact sealed board, action history and accounting, then resumes absolute reveal clocks. Replay restores the original gifts and colours. Unopened-gift inspection appears only after the final reveal.

The no-dud rules use round version 2 without changing that page or storage link. Before updating an old session, the controller archives its original JSON under `faith-presents-hunt-v1-backup-v1`. Completed old totals stay held. An active old round retains its collected money, positions and outstanding picks; its remaining presents become positive cash funded from the remaining range allowance. If no positive continuation can fit, the existing total is held with an explicit notice. New hunts use the full no-dud bonus rules. Previously opened blanks remain neutral historical entries, not new losing reveals. The pre-change Hunt is preserved at tag `presents-hunt-before-no-duds-2026-11-30`.

The previous game remains at its existing URL and is also preserved by tag `presents-before-bonus-hunt-2026-11-30` at `0a670bbdb673688ed8a59c326503294a2392e97e`. The new page links directly to that comparison. Existing OBS URLs and live settings are unchanged. This preview is for testing the new rules before any production integration.

## Chain and stacked-bonus presentation

The second Hunt art/audio pass keeps the same sealed-board rules and save format. Chain gifts send short pixel trails to each actual new target, including the third gift, with matching contacts at 360, 580 and 800 ms after reveal. The persistent route and a small NEXT marker identify which linked gift opens next. An extended Chain builds more strongly than an initial one.

Big multipliers and stacked bonuses receive contained pixel bursts and a brief three-contact casino cue. The bottom bar shows the old and new bonus factor; the total and persistent bonus badge still change exactly at the existing 720 ms collection contact. The secured bank is never multiplied. Double charges and boosted cash retain their 280 ms and 620 ms contacts. No new delays, louder master volume or looping sound bed are added.

Accents use saved absolute timestamps so reload joins the current effect. Reduced-motion mode keeps the amounts and next-gift marker without moving bursts. Reset cancels the same sound bus and pending picks immediately. The complete first Hunt version is preserved at tag `presents-hunt-before-bonus-pop-2026-11-30` (`3c29dcb3b19092205b64d67fe0aec646b5907ba6`).

## Earlier prototype sampling

The original version-1 sample covered 3,000 completed rounds, with no out-of-range result and about 74.3% in the lower half overall. That sample included coal and is not a distribution claim for the no-dud rules. Version 2 receives its own blind-route and adversarial tests. Ordinary new-round cash stays $1–$25; stronger rare bonus multipliers create the large jumps.
