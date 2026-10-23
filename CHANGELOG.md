# Changelog

## 1.0.3
- Performance: much lighter on slow computers.
  - The odds calculation is about 100 times faster. The new hand-ranking code was checked against the old on over a million hands with identical results, and the win chances match the old ones to within normal sampling noise.
  - The calculation now runs in short slices, so the page no longer freezes while it works. It stops early once the answer is precise, remembers recent answers, and drops a calculation if a newer one starts.
  - Auto-read looks only at Torn's own table elements instead of scanning the whole page. A broad scan runs only if Torn changes its markup, and at most every 8 seconds.
  - Auto-read pauses while the tab is in the background or the overlay is collapsed, and refreshes as soon as you reopen it.
  - Fewer needless page updates, and the overlay's layout is isolated from the page.

## 1.0.2
- Fixed the suggestion flipping (for example Fold turning into a green Bet/raise) right after you act. Once you have called, the amount to call drops to 0 and the helper wrongly switched to "no bet to face" advice. It now notices when it is not your turn and shows "Waiting for your turn" instead of a new verdict.
- When the table shows a queued Call amount, it still gives a preview based on that amount, with a "not your turn yet" note.
- The Auto opponent range no longer relaxes within the same hand once the table has shown betting.
- Pressing **Deal odds** always gives a verdict from the numbers in the boxes.

## 1.0.1
- The overlay now only shows on the Hold'em table. It hides itself if you move to another Torn page (such as the main casino page) without a full page reload, and stops auto-reading while hidden.

## 1.0.0
- First public release as **Freaky Poker Helper**.
- Removed the debug tooling; cleaner user-facing messages.
- Reads cards, pot, amount to call and opponents from Torn's Hold'em table (passive, display only).
- Ignores look-alike elements that duplicate a card, including ones that match one of your real cards.
- Opponent range selector (Auto, Any hand, Typical, Tight).
- Bet-size tips matched to Torn's Min / 3BB / 1/2 / Pot / Max buttons.
- Starting-hand rating, draw detection, board warnings, beginner tips and a hand-rankings cheat sheet.
- Casino-themed, draggable overlay that remembers its position.
