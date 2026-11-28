# Presents gameplay prototype

Open `gifts-variety.html`. This is a separate browser prototype; the existing
Presents editor, private desk, saved settings, controls, and OBS display remain
on the original game. The lab never imports or writes the production gift store.

## Try a round

1. Enter an optional viewer name and click a final-total range.
2. Click presents yourself, use **Open a present**, or **Watch a round**.
3. **Pause autoplay**, **New round**, the range buttons and **Reset** stay usable.
   One extra manual click can queue the next pick during an animation.
4. The final total stays until Reset or a new round. Reset fades the old display
   while immediately cancelling its remaining automatic openings.

The lab has its own saved volume/backdrop preferences. Its current round resumes
after reloading the same tab; separate tabs can try separate prototype rounds.
It is a gameplay preview, not a replacement OBS control link.

## Rules being tested

- Every game begins with three picks. Round lengths, expansion positions,
  cash splits and multiplier timing vary. Higher ranges still take longer.
- **Double the Next Pick** doubles the next **cash** present. Coal, ordinary
  total multipliers and other bonuses do not consume that charge. The bottom
  bar retains a `Next cash ×2` indicator until it is used.
- **Chain Reaction** grants two additional openings and selects two different
  unopened presents. They open automatically one at a time, with readable holds.
  Their rewards use the same cash and bonus rules as manual openings.
- **Coal** uses an opening and adds $0. It never removes collected money,
  reduces a total multiplier, or removes an unused next-cash double.
- Total multipliers, additional picks, bonus rows and bonus columns remain.
  A useful bonus occurs within the first three reveals; coal does not count.
- Ordinary cash prizes have a $25 base cap. A doubled cash present can award $50
  before the accumulated total multiplier. Whole-dollar prizes are preferred.
- Final totals stay within the chosen interval, including every automatic
  opening, next-cash double and total multiplier. Totals favor the lower half.
  All money is accounted for as actual cash multiplied by displayed effects;
  there is no end-of-round clamp, deduction, or unexplained balancing payment.
- Cash or a total multiplier may finish a round. No ending relies on coal or an
  unused double. The board never exceeds 5×5.

The range planner prepares a valid reveal sequence before starting. Choosing a
present selects where the next reveal takes place, not a separate hidden prize.
The prototype does not claim that choosing a particular cell changes its odds.

## Original version preserved

The original production release is preserved by annotated Git tag
`presents-before-variety-2026-11-28` at `c2399ee` (full hash in the external backup
receipt). Existing Presents URLs still use that gameplay.

An independent source archive, built static copy, checksums and verification
receipts are saved in the external workspace at
`/Volumes/Clip Editing/FaithHQ/Presents-Variety-QA-2026-11-28/`.
Restore only the needed Presents files from the tag when reverting; do not reset
the entire multi-game repository over newer unrelated work.

The Christmas concepts remain separate. This prototype keeps Candy Confetti art
so the gameplay changes can be judged before choosing a holiday reskin.
