# ♠ Freaky Poker Helper ♦

A **display-only** helper for Texas Hold'em in [Torn](https://www.torn.com). It reads the table you already have open and shows your win chance, pot odds, a starting-hand rating, a bet-size tip and plain-English advice for beginners.

![The playing card shown on a PC and the strip shown in Torn PDA](screenshot.png)

> Unofficial fan-made tool. Not affiliated with or endorsed by Torn.

## Features

- **Reads the table for you:** your two cards, the board, the pot, the amount to call and the number of opponents still in the hand. Everything stays editable.
- **Win chance** against 1–8 opponents, with pot odds and a Call / Fold / Bet suggestion.
- **Starting-hand rating** (Premium, Strong, Playable, Marginal, Weak) using the Chen formula.
- **Bet-size tip** matched to Torn's own buttons (Min, 3BB, 1/2, Pot, Max).
- **Opponent range:** Auto, Any hand, Typical (top half) or Tight (top quarter). Auto tightens up when the table shows raises or big bets.
- **Beginner tips:** what you hold, flush and straight draws with rough odds, dangerous boards, and a hand-rankings cheat sheet.
- **Two layouts:** a playing card on a PC, and a thin strip in Torn PDA and on narrow screens.
- **Drag to move** the overlay anywhere; it remembers where you put it. Works with mouse and touch.

## Install

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/) (desktop), or the **Torn PDA** app (mobile).
2. Install the script from [Greasy Fork](https://greasyfork.org/scripts/601329-freaky-poker-helper) or open `freaky-poker-helper.user.js` here and click *Raw*.
3. Open Torn's Hold'em table. The overlay appears in the bottom-right corner, or along the bottom on a phone.

**Torn PDA:** Settings → Userscripts → add new script, then paste the contents of `freaky-poker-helper.user.js`.

## How to use

| Control | What it does |
| --- | --- |
| **Read table** | Reads cards, pot, to-call and opponents from the page once. |
| **Auto** | Re-reads every second and updates when something changes. |
| **More** | Opens the card boxes, opponent range, tips and hand rankings. |
| **Calculate** | Recalculates from whatever is in the boxes (type cards like `Ah Kd`, board like `2c 7d Ts`). |
| **Opponents' cards** | Choose how strong you assume opponents are, or leave on Auto. |
| **Hand rankings** | Shows the poker hand order, best to worst. |
| **–** / **+** | Folds or opens the overlay. On a PC the card slides into a small deck; click the deck to pull it out again. |
| **The card or strip** | Drag it to move the overlay. |

If the table can't be read (for example while your cards are face-down), type them in; everything else still works.

## How the numbers work

- **Win chance** is a Monte Carlo simulation (up to 3,000 random deals, stopping early once the answer is precise) against the number of opponents you give it. It runs in short slices so the page never freezes.
- **Opponent ranges** use a simple starting-hand score; they ignore the board and are a rough guide only.
- **Starting-hand rating** uses the Chen formula. Whether a bet is too pricey before the flop is judged against one opponent, because most players fold.
- **Bet size** and **suggestions** are rules of thumb, not exact strategy, and they do not know your stack size.

Treat all of it as an estimate. It cannot see opponents' cards.

## Safety and Torn's rules

The script is **passive**: it only reads elements already on the page you are viewing and shows an overlay. It does not click buttons, send requests, use the Torn API, bypass anything, or play for you. Torn's community-quoted scripting rule allows tools that use API data or a page you loaded manually and are currently viewing; please check Torn's current rules yourself before using any script, and use it at your own risk.

**Privacy:** nothing leaves your browser. The only thing stored is the overlay's screen position (in your browser's local storage).

## Known limits

- Torn can change its page markup at any time, which can break auto-reading until the script is updated. Manual entry always works.
- At showdown, when opponents' cards turn face-up, double-check your cards on the overlay.
- Opponents are counted from the labels Torn shows at each seat. Players marked as waiting or sitting out are left out.

## Troubleshooting

- *"Could not find your two cards":* your cards may still be face-down. Wait a second and press **Read table**, or turn on **Auto**.
- *Opponent count looks off:* open **More**, overtype **Opponents** and press **Calculate**. Auto-read keeps your number until the table's own count changes or a new hand starts.
- Still stuck? Open an issue on the project page with what you saw and the version number shown under **More**.

## License

[MIT](LICENSE) © 2026 FreakSatsuma

## Changelog

See [CHANGELOG.md](CHANGELOG.md).
