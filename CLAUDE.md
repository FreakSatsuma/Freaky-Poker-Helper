# Freaky Poker Helper

A passive, display-only Tampermonkey / Torn PDA userscript that helps with Texas Hold'em on Torn (https://www.torn.com/page.php?sid=holdem). It reads the table the user already has open and shows win chance, pot odds, a starting-hand rating, a bet-size tip and beginner tips in a draggable overlay.

- Owner / author: FreakSatsuma. Licence: MIT.
- Repo: https://github.com/FreakSatsuma/freaky-poker-helper (GitHub redirects to the capitalised `Freaky-Poker-Helper`).
- Published on Greasy Fork: https://greasyfork.org/scripts/601329-freaky-poker-helper. A GitHub push webhook updates Greasy Fork automatically.
- Everything lives in one file: `freaky-poker-helper.user.js`. No build step, no dependencies.

## Hard rules

- Stay passive. Only read elements already on the page. Never click, send requests, call the Torn API, bypass anything or play for the user. Torn's scripting rule (as community-quoted) allows tools that use API data or a page the user loaded and is viewing. Keep the "unofficial, not affiliated with Torn" notice.
- No `@updateURL` / `@downloadURL` (Greasy Fork strips them) and do not change `@namespace` (Greasy Fork warns when it changes).
- `@match` stays `https://www.torn.com/page.php?sid=holdem*`. The script also hides itself when the address is not the poker page, because Torn can change pages without a reload.
- Privacy: nothing leaves the browser. The only stored value is the overlay position (`localStorage` key `tph-pos`).

## Working agreement

- Ask before pushing. Commit locally, say what changed, and push to `main` only when the owner says so. Each push updates the public Greasy Fork page.
- Commit messages end with the attribution lines the session asks for.

## Release checklist

1. Edit `freaky-poker-helper.user.js`.
2. Bump `@version` in the header and `VERSION` just below it (Tampermonkey only offers updates when it goes up).
3. Add an entry at the top of `CHANGELOG.md`. Update `README.md` if behaviour changed.
4. `node --check freaky-poker-helper.user.js`
5. `node test/run.js` (see Testing), commit, and push only when the owner says so.
6. Check GitHub Settings > Webhooks > Recent Deliveries for a green tick, then that Greasy Fork shows the new version.

## How the script is laid out (in file order)

Card helpers and parsing; the hand evaluator (cards are ids 0..51, `evalIds`, same score encoding as before: category then five base-15 tiebreak digits); opponent ranges and the Monte Carlo job (`newEquityJob`, `stepEquity`, `runEquity`: about 10 ms time slices, early stop when precise, result cache, stale jobs cancelled); Chen-formula starting hand rating (`chen`, `startVerdict`); bet-size tip mapped to Torn's Min / 3BB / 1/2 / Pot / Max buttons; beginner tips; the overlay UI and CSS, `setLayout`, drag-to-move, `say` (plain messages), `calculate` / `showResult`; table reading (`detectCards`, `splitCards`, `detectTable`, `readScreen`); the 1 s auto-read timer.

## What Torn's markup looks like (observed Oct 2026 from real debug reports)

Class names carry a hashed suffix (`___XXXX`) that changes. Match on the prefix only.

- Card faces: `div.fourColors___* .<suit>-<rank>___* .cardSize___*` inside a `div.front___*`. Suits are `hearts|diamonds|spades|clubs`, ranks `2`-`10`, `A J Q K`. Face-down cards use `back___*`.
- Board: `li.cardWrap___* > div.card___* > div.front___* > face`. Every seat has a `div.hand___*` box with two small (about 23x33) cards. Your own hand uses large faces (about 67-79 px wide).
- Look-alike card: an element in your hand area, about twice the normal width, carries a suit-rank class and sometimes duplicates one of your real cards. It is filtered out by requiring the parent class `front___*` and a width/height ratio of 0.55-0.85. If hole cards ever read wrong, suspect this first.
- Pot: `[class*="totalPotWrap"]`, text like `POT: $155`. The bet-size preset buttons (`button.option___*`, including one labelled "Pot") are not the pot.
- Long amounts are shortened and rounded on buttons (`Call $1.8K` for $1,755). Read every amount with `AMOUNT` and `num`.
- Action buttons: `button.btn___*`. Live buttons (your turn) have no `queueable` class: `Raise to $X`, `Call $X`, `Check`, `Fold`. Pre-action buttons (not your turn) have `queueable___*`: `Call Any`, `Call $X`, `Check`, `Check / Fold`. A queued `Check` does not mean nothing is owed.
- Seat state labels: `p.state___*` with text `Call`, `Raise`, `Fold` / `Folded`, `All in`, `Bet`, `Check`, `Dealer`, `Small Blind`, `Big Blind`, `Waiting BB`, `Sitting out`. The last two are seated but not dealt in, yet still have a `hand___` box with two card backs.
- After you fold, the buttons are only `Leave`, `Sit out` and sometimes `Show cards`, and your cards stay face up but dimmed. Your own seat shows `Fold`, then `Folded`.
- The bet-size buttons are Min / 3BB / 1/2 / Pot / Max before the flop and Min / 1/2 / 3/4 / Pot / Max after it.
- Avatars are `img.avatarCanvas___*` with very large base64 `src` strings. Other userscripts (for example Torn Tools, `tht-*`) add elements whose class names contain "card"; ignore them.

## Lessons already paid for

- When it is not the user's turn the "to call" amount is unreliable (it drops to 0 after the user calls). Turn state is detected from live vs queued buttons and the verdict becomes "Wait". Do not reintroduce advice that flips right after the user acts.
- Auto opponent range only ratchets tighter within one hand. A plain blind already looks like a big bet (10 into 15), so bet size only counts after the flop.
- Before the flop, judge the price against one opponent. The win chance against the whole table would fold AK to a blind.
- The broad scan runs only every 8 s. Reads in between must reuse its answer, or values blink on and off.
- "Folded" must come from the player's own `p.state___*` label, and never while Fold / Check / Call buttons (live or queued) are on the page. 1.0.6 matched any nearby text and said "Folded" on every hand.
- Performance: the old evaluator froze the page for 0.25-1 s per calculation (seconds on slow machines). Keep the evaluator allocation-free, keep the simulation time-sliced, never scan `body *` on every tick (the broad scan is a throttled fallback only).

## Overlay design

- One set of elements, two layouts chosen in `setLayout`: a playing card by default, and a strip (`tph-strip`) when Torn PDA's `flutter_inappwebview` is on the page or the window is 600 px wide or less. Check both after any UI change, with every message state.
- The advice comes first and is the largest thing. Red means fold and nothing else, apart from red suits. No gradients, glows, pill badges or decorative suits.
- Folding the card plays a half-second slide into the deck (`fly`), ended by a timer because a page that is not being drawn never reports the end of an animation. Everything must stay inside the box, which clips. The strip and reduced-motion users get no animation.
- Plain words for beginners: no "+EV", no "Opps". Say each thing once.

## Testing

Run `node test/run.js` (needs Node and Edge or Chrome, no packages). It runs the script on a small copy of the table and covers reading, advice, tips and the evaluator. Add a case there for every bug fixed.

There is no Torn access from a coding session, so test against replica pages:

- Build small HTML pages that reuse the class names above, include the script body, and open them with `?sid=holdem` on the address (the overlay hides otherwise). Drive them with Playwright and check hole cards, board, pot, to-call, opponent count and the badge. Cover: your turn facing a bet, queued buttons after you called, nothing to call, look-alike cards (same card and different card), and unknown markup (the broad fallback scan).
- Evaluator changes: compare against a reference evaluator on a million-plus random and rank-restricted hands and require zero mismatches. Compare win chances statistically (60+ runs each, differences within sampling noise).
- Performance: use a replica page with about 12,000 extra elements and throttle the CPU (Chrome DevTools Protocol `Emulation.setCPUThrottlingRate`).
- For markup problems on the real site, ask the user for a debug report: a temporary helper that prints the face-up cards it found (with position and size), what it read for pot / call / opponents, and the class names of pot, button and card elements, without names or balances. The debug button was removed in 1.0.0.

## Known limits and ideas

- At showdown, when opponents' cards turn face-up, the two cards read as "yours" can be wrong.
- Win chance is against random or rough-range hands and ignores stack sizes.
- Ideas not yet done: remember the opponent-range dropdown between sessions.
