# Changelog

## 1.0.9
- Fixed shortened amounts such as "Call $1.8K" being read as $1, which could turn a clear fold into a call. K, M and B are now understood.
- Extra safeguard against a false "Folded": any Fold, Check, Call, Raise or All-in button on the page rules it out.
- The version number is now shown under **More**.

## 1.0.8
- On a PC, folding the overlay slides the card into a small deck, and opening it pulls the card back out. Click the deck or its + to open it, or drag the deck to move it.
- The motion is skipped if your system is set to reduce motion. The strip in Torn PDA folds instantly, as before.

## 1.0.7
- Fixed 1.0.6 saying "Folded" on every hand. It now needs your own seat label to say so, and never shows it while you can still act.

## 1.0.6
- Fixed the opponent count including players who are not in the hand ("Waiting BB" and "Sitting out"), which made win chances read too low.
- After you fold, the helper says "Folded" and stops giving odds until the next hand.
- When you have no move to make, it says "Wait" instead of asking for a call amount.
- Before the flop, the main win chance is always the one against one opponent, so it no longer jumps after you call.
- With Auto on, it says "Waiting for your cards" while cards are being dealt.
- Auto now reads the table every second instead of every two.

## 1.0.5
- New look. On a PC the overlay is a playing card with the advice in the middle and your win chance in the corners. In Torn PDA and on narrow screens it is a thin strip.
- The advice comes first. Card boxes, opponent range, tips and hand rankings are under **More**; **Read table** and **Auto** stay visible.
- In the strip, a bar shows your win chance with a mark at the chance you need to call.
- Before the flop, the main win chance is now the one the advice uses (against one opponent) when there is a bet to call. The chance against everyone is shown below it.
- A strong starting hand no longer gets a red label when the price is too high.
- Plainer wording, easier-to-read text, and a fold button that works from the keyboard.
- Drag the card or strip itself to move it.

## 1.0.4
- Fixed starting-hand advice telling you to call or raise any price with a good hand. It now says "Fold (too pricey)" when the bet costs more than your chance against one opponent is worth.
- Auto opponent range no longer treats a normal blind, or your own raise, as a sign of strong opponents.
- An old call amount no longer stays behind when the table stops showing one. The helper says "No call amount" instead of giving advice about a bet that is gone.
- Fixed "Could not find your two cards" getting stuck after your cards came back.
- Tips no longer praise a hand that is entirely on the board, or count a straight draw that everyone shares.
- Auto-read keeps a pot, call or opponent number you typed until the table's own number changes or a new hand starts.
- Cards that cannot be read, or are typed twice, are now reported instead of being ignored.
- After the flop, "Call / raise" now needs a clearly better than average win chance; otherwise it says "Call".
- The overlay no longer jumps to the corner when the window is resized while it is hidden.
- Added automatic tests (`node test/run.js`) and removed some unused code.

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
