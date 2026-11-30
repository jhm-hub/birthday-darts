# Presents Choice Lab

November 30, 2026. Open `gifts-choices.html` in this build. Its deployment path is
[Presents · Choice Lab](https://jhm-hub.github.io/birthday-darts/gifts-choices.html).
This is a separate gameplay preview, not a replacement OBS control or display
link. The original Presents game, editor and saved settings keep their existing
routes and behavior.

The [previous gameplay preview](https://jhm-hub.github.io/birthday-darts/gifts-variety.html)
remains at its existing URL. Its source is preserved by annotated tag
`presents-variety-before-real-choices-2026-11-30`, which resolves to commit
`1111f7cd2f2a576126bd54abcae421024ea90994` (`1111f7c`). Restore individual files
from that snapshot if needed; do not reset unrelated games in this repository.

## What a choice means

Every displayed pile has fixed offers assigned to its cells before the player
clicks. Selecting a cell chooses that offer and the continuation associated with
that position. Two cells may contain the same immediate reward; their subsequent
piles can differ. Available choices can narrow near the end as the remaining
cash, multiplier and opening budget constrain the possible endings.

One manual click opens one present. The chosen pile remains visible throughout
that reveal. After the reward has settled, all remaining presents in that pile
visibly leave, and a fresh pile arrives. Positions in the new pile are new
presents; an unchosen present is never silently replaced while it remains on
screen. The transition takes 650 ms. Row and column rewards change the next
pile's size, up to 5×5. A three-pick extra reward can grow both dimensions.

The engine prepares the next pile immediately after committing a choice, but the
view holds the old pile until the explicit visual handoff. Only the selected
shot is shown opened in that pile. Earlier history cannot mark an identically
positioned gift as opened in a later pile.

Chain Reaction grants two automatic openings. Each follows the same fresh-pile
handoff and ordinary prize rules. A bonus opening can itself extend the cascade,
so the full chain can exceed two presents. The next actual automatic gift is
highlighted in its own pile. The view does not draw a route to an old, unchosen
gift that will never open. Manual play resumes after the cascade ends.

## Trying and comparing paths

1. Choose a range and optionally enter a viewer name.
2. Click a particular present to choose it. **Open a present** chooses a random
   present; **Watch a round** continues with automatic random manual picks.
3. A request made while a reveal, deal or chain is busy can queue one random
   follow-up pick. It does not carry an old pile's position into an unseen pile.
   A direct click during the initial welcome still selects that clicked gift.
4. **Pause autoplay**, range buttons, **New round**, **Reset** and **Replay this
   board** remain available. Reset cancels the active run and any queued pick.
5. The final total remains visible until Reset, Replay or a new round.

**Replay this board** restores the same opening pile and deterministic choice
tree with a new presentation clock. The same route reproduces the same offers
and rewards; a different pick can follow a different path. The private panel
keeps the preceding attempt's collected total and opening count for comparison.
Replay can be used before a round finishes, in which case that comparison is a
partial attempt. Reset retains the replay starting point; a new round replaces
it. Before any round exists, Replay explains that a round must be started first.

**See the other choices** is a private audit of the pile just left. It becomes
available after that reveal and its handoff have finished, and lists the saved
offers with the selected position marked. It does not reveal the current live
pile's hidden offers. The audit sits outside the compact stream stage and closes
when play resumes. It shows immediate alternatives, not complete counterfactual
final totals; use Replay to follow another route.

## Money and range rules

Every round starts with three openings. Cash is stored as integer cents, and the
displayed bank is collected cash multiplied by the accumulated total multiplier.
Each legal reward leaves that bank unchanged or increases it.

| Round | Final-total range |
| --- | --- |
| Game 1 | $10–$100 |
| Game 2 | $100–$1,000 |
| Game 3 | $1,000–$2,500 |
| Game 4 | $2,500–$10,000 |
| $90–$150 | $90–$150 |

- Cash presents have whole-dollar base values from $1 through $25.
- **Double next cash** makes the next cash present pay twice its base value,
  up to $50 before the accumulated total multiplier. Intervening coal and
  bonuses preserve the charge. Another next-cash double cannot stack on it.
- **Total boosts** multiply the whole collected cash bank by ×2, ×4 or ×6 and
  remain in effect for later cash. A boost is not offered against an empty bank.
- **Coal** uses an opening and adds no cash. It cannot deduct banked money,
  lower a multiplier or consume a pending double. The current rules allow at
  most two coal reveals, with no consecutive coal.
- Extra picks, rows, columns and chains add openings. A useful bonus must occur
  within the first three reveals; coal does not count. Round lengths can vary
  with the route, within the selected tier's finite reveal budget.
- A legal ending uses cash or a total boost, leaves no unused next-cash double
  or outstanding automatic opening, and stays inside the selected range.
  There is no final deduction, clamp or unexplained balancing award.

At round creation, the engine privately selects one quarter of the chosen range
using these configured weights:

| Quarter, from lowest to highest | Weight |
| --- | --- |
| First | 7/16 · 43.75% |
| Second | 5/16 · 31.25% |
| Third | 3/16 · 18.75% |
| Fourth | 1/16 · 6.25% |

This assigns 75% of the configured probability mass to the lower half. Integer
boundaries partition the available whole-dollar totals. Offers are constrained
to admit an ending in that chosen quarter; a single exact final total is not
selected as the round's reward script. The configured quarter weights do not
mean that individual values within a quarter have equal odds.

Each offered choice carries a constructive ending witness: an actual finite
sequence of legal rewards that completes the remaining opening budget inside
the allowed interval. The engine checks these sequences and reconstructs saved
choices when validating a round. The witness demonstrates a feasible completion;
the player need not follow that particular sequence. New piles offer further
choices with their own witnesses.

The safety invariant is inductive: the starting state has a valid witness; every
offered successor has its own valid witness; and the selected witness is retained
as a fallback for the next pile. Every opening spends one unit of the independent
reveal limit, including extra-pick and Chain rewards. That limit never exceeds
25. When the pick budget reaches zero, the engine requires an in-range cash or
boost ending with no pending Double or Chain. Independent tests recalculate every
offered witness along adversarial routes; they do not enumerate every possible
seed. Quarter frequencies and variety are separately sampled in the engine tests.

## Presentation and saved state

The Choice Lab retains Candy Confetti pixel art, Nunito, the transparent 420×460
stage, a single bottom bar, readable exact amounts and the existing reveal and
collection effects. The bar briefly says **Fresh presents** during a handoff.
Cash, Double, multiplier and coal sounds retain their existing character. Row
and column reveal accents announce the reward; their small arrival sounds follow
the actual fresh-pile entrance. Ordinary pile changes are silent. Chain uses a
source accent and confirmation, with each automatic child sounding its own prize.
Reduced motion uses quiet reveals and settled geometry. The final pile remains
behind the final total; it is not described as fully unwrapped.

The lab uses `faith-presents-choices-preferences-v1` in `localStorage` for its
preferences and `faith-presents-choices-round-v1` in `sessionStorage` for the
current round, active reveal/deal, replay basis and comparison state. These keys
are separate from the previous preview and original game's stores.

Reloading the same tab resumes the saved pile, choice history and committed
presentation clocks. It does not redeal an active pile or restart a completed
celebration. Separate tabs can hold separate active rounds; preferences are
shared within this lab on the same origin. Autoplay and queued manual requests
are not resumed as standing commands, while an already committed Chain Reaction
continues its automatic openings.

The renderer receives public snapshots containing revealed facts, pile identity
and accounting state. Hidden assignments, the replay seed, the selected quarter
and completion witnesses stay in the private controller state. The deliberate
other-choices audit reads only the saved, closed pile.
