// ==UserScript==
// @name         Freaky Poker Helper
// @namespace    https://github.com/FreakSatsuma/freaky-poker-helper
// @version      1.0.4
// @description  Passive Texas Hold'em helper for Torn: win chance, pot odds, starting-hand rating, bet-size tips and beginner advice. Display only, no automation.
// @author       FreakSatsuma
// @license      MIT
// @homepageURL  https://github.com/FreakSatsuma/freaky-poker-helper
// @supportURL   https://github.com/FreakSatsuma/freaky-poker-helper/issues
// @icon         data:image/svg+xml,%3Csvg%20xmlns%3D%27http%3A//www.w3.org/2000/svg%27%20viewBox%3D%270%200%2064%2064%27%3E%3Crect%20width%3D%2764%27%20height%3D%2764%27%20rx%3D%2712%27%20fill%3D%27%230b5d3b%27/%3E%3Ctext%20x%3D%2732%27%20y%3D%2747%27%20font-size%3D%2742%27%20text-anchor%3D%27middle%27%20fill%3D%27%23f5d76e%27%3E%E2%99%A0%3C/text%3E%3C/svg%3E
// @match        https://www.torn.com/page.php?sid=holdem*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

/*!
 * Freaky Poker Helper
 * Copyright (c) 2026 FreakSatsuma
 * SPDX-License-Identifier: MIT
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in
 * all copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 *
 * Notice: this is an unofficial, fan-made tool. It is not affiliated with,
 * endorsed by, or sponsored by Torn. "Torn" and related names belong to their
 * respective owners. The script only reads what is already shown on the page,
 * displays suggestions, and never clicks, sends requests, or automates play.
 */

(function () {
  'use strict';

  // ---------- Card helpers ----------
  const RANKS = '23456789TJQKA';
  const SUITS = 'hdsc';
  const RANK_WORDS = { ace: 'A', king: 'K', queen: 'Q', jack: 'J', ten: 'T', '10': 'T' };
  const SUIT_WORDS = { hearts: 'h', heart: 'h', diamonds: 'd', diamond: 'd', spades: 's', spade: 's', clubs: 'c', club: 'c' };

  function parseCard(str) {
    const s = str.trim().toLowerCase();
    let m = s.match(/^(10|[2-9tjqka])([hdsc])$/);
    if (!m) return null;
    let r = m[1] === '10' ? 'T' : m[1].toUpperCase();
    return RANKS.indexOf(r) < 0 ? null : r + m[2];
  }

  // Cards that cannot be read, or that are already in `seen`, are added to `bad`.
  function parseList(text, seen, bad) {
    const out = [];
    for (const tok of text.split(/[\s,]+/).filter(Boolean)) {
      const c = parseCard(tok);
      if (!c) bad.push(tok);
      else if (seen.includes(c) || out.includes(c)) bad.push(tok + ' (used twice)');
      else out.push(c);
    }
    return out;
  }

  // ---------- Evaluator (fast, no allocations) ----------
  // Cards are small integers: id = (rank - 2) * 4 + suit index (suit order = SUITS), so rank = (id >> 2) + 2.
  const CARD_ID = {}, ID_STR = [];
  for (let r = 0; r < 13; r++) for (let su = 0; su < 4; su++) { CARD_ID[RANKS[r] + SUITS[su]] = r * 4 + su; ID_STR[r * 4 + su] = RANKS[r] + SUITS[su]; }
  const RC = new Int8Array(15), SC = new Int8Array(4), SM = new Int32Array(4), TB = new Int8Array(5);
  function enc(cat) { return ((((cat * 15 + TB[0]) * 15 + TB[1]) * 15 + TB[2]) * 15 + TB[3]) * 15 + TB[4]; }
  function straightHigh(m) {
    if (m & 16384) m |= 2; // an ace also counts as low
    for (let h = 14; h >= 5; h--) if (((m >> (h - 4)) & 31) === 31) return h;
    return 0;
  }
  // Write the highest ranks into TB[start...], skipping two excluded ranks. mask === -1 means "ranks present in RC".
  function fillTop(start, count, ex1, ex2, mask) {
    let k = 0;
    for (let r = 14; r >= 2 && k < count; r--) {
      if (r === ex1 || r === ex2) continue;
      if (mask === -1 ? RC[r] > 0 : (mask & (1 << r))) TB[start + k++] = r;
    }
  }
  function evalIds(ids, n) {
    RC.fill(0); SC.fill(0); SM.fill(0);
    let all = 0;
    for (let i = 0; i < n; i++) {
      const id = ids[i], r = (id >> 2) + 2, su = id & 3;
      RC[r]++; SC[su]++; SM[su] |= 1 << r; all |= 1 << r;
    }
    let fs = -1;
    for (let su = 0; su < 4; su++) if (SC[su] >= 5) fs = su;
    if (fs >= 0) {
      const sf = straightHigh(SM[fs]);
      if (sf) { TB.fill(0); TB[0] = sf; return enc(8); }
    }
    let quad = 0, t1 = 0, t2 = 0, p1 = 0, p2 = 0;
    for (let r = 14; r >= 2; r--) {
      const c = RC[r];
      if (c === 4) { if (!quad) quad = r; }
      else if (c === 3) { if (!t1) t1 = r; else if (!t2) t2 = r; }
      else if (c === 2) { if (!p1) p1 = r; else if (!p2) p2 = r; }
    }
    if (quad) { TB.fill(0); TB[0] = quad; fillTop(1, 1, quad, 0, -1); return enc(7); }
    if (t1 && (t2 || p1)) { TB.fill(0); TB[0] = t1; TB[1] = t2 > p1 ? t2 : p1; return enc(6); }
    if (fs >= 0) { TB.fill(0); fillTop(0, 5, 0, 0, SM[fs]); return enc(5); }
    const sh = straightHigh(all);
    if (sh) { TB.fill(0); TB[0] = sh; return enc(4); }
    if (t1) { TB.fill(0); TB[0] = t1; fillTop(1, 2, t1, 0, -1); return enc(3); }
    if (p1 && p2) { TB.fill(0); TB[0] = p1; TB[1] = p2; fillTop(2, 1, p1, p2, -1); return enc(2); }
    if (p1) { TB.fill(0); TB[0] = p1; fillTop(1, 3, p1, 0, -1); return enc(1); }
    TB.fill(0); fillTop(0, 5, 0, 0, -1); return enc(0);
  }
  const TMP = new Int8Array(7);
  function best7(cards) { // cards as strings like "Ah"; up to 7 cards
    for (let i = 0; i < cards.length; i++) TMP[i] = CARD_ID[cards[i]];
    return evalIds(TMP, cards.length);
  }

  const CAT_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
  const catOf = cards => Math.floor(best7(cards) / 15 ** 5);
  function catName(cards) { return cards.length < 5 ? null : CAT_NAMES[catOf(cards)]; }

  // True when the board alone already makes this hand, so every player has it. MAIN = how many tiebreak ranks
  // define each category (a pair is one rank, two pair is two, a flush is all five); the rest are kickers.
  const MAIN = [5, 1, 2, 1, 1, 5, 2, 1, 1];
  function onBoard(hole, board) {
    const all = hole.concat(board), cat = catOf(all), kickers = 15 ** (5 - MAIN[cat]);
    return cat > 0 && Math.floor(best7(all) / kickers) === Math.floor(best7(board) / kickers);
  }

  // Opponent range: "any" = random hands, "typical" = roughly the top half of starting hands, "tight" = top quarter.
  const RANGE_MIN = { random: -99, typical: 4, tight: 6 };

  const HS_ID = new Int16Array(52 * 52).fill(-100); // starting-hand score by card ids, cached
  function handScoreIds(a, b) {
    let v = HS_ID[a * 52 + b];
    if (v === -100) { v = chen([ID_STR[a], ID_STR[b]]); HS_ID[a * 52 + b] = v; HS_ID[b * 52 + a] = v; }
    return v;
  }

  function newEquityJob(hole, board, opps, minScore) {
    const h = hole.map(c => CARD_ID[c]), bd = board.map(c => CARD_ID[c]);
    const used = new Uint8Array(52);
    h.concat(bd).forEach(id => { used[id] = 1; });
    const rest = [];
    for (let id = 0; id < 52; id++) if (!used[id]) rest.push(id);
    const cards = new Int8Array(7);
    cards[0] = h[0]; cards[1] = h[1];
    for (let i = 0; i < bd.length; i++) cards[2 + i] = bd[i];
    return { deck: Int8Array.from(rest), cards: cards, opp: new Int8Array(7), need: 5 - bd.length, have: bd.length, opps: opps, minScore: minScore, win: 0, tie: 0, n: 0 };
  }

  function stepEquity(job, iters) {
    const deck = job.deck, dl = deck.length, need = job.need, have = job.have, cards = job.cards, opp = job.opp, opps = job.opps, minScore = job.minScore;
    const filter = minScore > -50;
    for (let i = 0; i < iters; i++) {
      // partial Fisher-Yates: first the rest of the board, then each opponent's two cards
      for (let k = 0; k < need; k++) {
        const j = k + ((Math.random() * (dl - k)) | 0);
        const t = deck[k]; deck[k] = deck[j]; deck[j] = t;
        cards[2 + have + k] = deck[k];
      }
      const mine = evalIds(cards, 7);
      for (let k = 2; k < 7; k++) opp[k] = cards[k];
      let bestOpp = -1, nBest = 0;
      for (let o = 0; o < opps; o++) {
        const pos = need + o * 2;
        let tries = 0;
        do {
          for (let k = pos; k < pos + 2; k++) {
            const j = k + ((Math.random() * (dl - k)) | 0);
            const t = deck[k]; deck[k] = deck[j]; deck[j] = t;
          }
          tries++;
        } while (filter && handScoreIds(deck[pos], deck[pos + 1]) < minScore && tries < 40);
        opp[0] = deck[pos]; opp[1] = deck[pos + 1];
        const sc = evalIds(opp, 7);
        if (sc > bestOpp) { bestOpp = sc; nBest = 1; } else if (sc === bestOpp) nBest++;
      }
      if (mine > bestOpp) job.win++;
      else if (mine === bestOpp) job.tie += 1 / (nBest + 1);
      job.n++;
    }
  }

  // Runs the simulation in short slices (about 10 ms each) so the page never freezes, stops early when the
  // answer is already precise, remembers recent answers, and drops the job if a newer calculation starts.
  let calcToken = 0;
  const eqCache = new Map();
  function runEquity(hole, board, opps, mode, done) {
    const key = hole.join('') + '|' + board.join('') + '|' + opps + '|' + mode;
    if (eqCache.has(key)) { done(eqCache.get(key)); return; }
    const token = ++calcToken;
    const job = newEquityJob(hole, board, opps, RANGE_MIN[mode]);
    const MAX = 3000;
    (function tick() {
      if (token !== calcToken) return; // a newer calculation replaced this one
      const t0 = performance.now();
      do { stepEquity(job, 50); } while (job.n < MAX && performance.now() - t0 < 10);
      const p = (job.win + job.tie) / job.n;
      if (job.n >= MAX || (job.n >= 1000 && Math.sqrt(p * (1 - p) / job.n) < 0.007)) {
        if (eqCache.size > 40) eqCache.delete(eqCache.keys().next().value);
        eqCache.set(key, p);
        done(p);
        return;
      }
      setTimeout(tick, 0);
    })();
  }

  // ---------- Beginner tips ----------
  const rv = c => RANKS.indexOf(c[0]) + 2;

  function preflopTips(hole) {
    const [a, b] = hole.slice().sort((x, y) => rv(y) - rv(x));
    const hi = rv(a), lo = rv(b), suited = a[1] === b[1], gap = hi - lo;
    const t = [];
    if (hi === lo) {
      if (hi >= 12) t.push('Premium pair (QQ+): one of the best starting hands. Raise for value, don\'t slow-play too much.');
      else if (hi >= 8) t.push('Strong pair: raise, but be careful if an ace or king appears on the board and others bet big.');
      else t.push('Small pair: play it cheaply. You only turn it into three of a kind about 1 flop in 8, so don\'t put lots of chips in unless you hit.');
    } else if (hi === 14 && lo >= 12) {
      t.push('Big ace (AK/AQ): strong. Raise, and be happy to see a flop with it.');
    } else if (hi >= 10 && lo >= 10) {
      t.push('Two high cards (T or better): good hand, can make top pair or a straight.');
    } else if (hi === 14) {
      t.push('Ace with a low kicker: tempting but risky. If you pair the ace, someone with a better kicker beats you. ' + (suited ? 'Being suited helps a bit (flush chances).' : 'Often a fold out of position.'));
    } else {
      t.push('Weak starting hand: usually the best play is to fold unless it\'s free to see the flop.');
    }
    if (hi !== lo) {
      if (suited) t.push('Suited: same suit gives about 2-3% more winning chances (flush potential), but is no big deal alone.');
      if (gap === 1 && lo >= 5) t.push('Connected cards (like 9-8): can make straights. Better when high.');
      else if (gap >= 4 && !suited && hi < 14) t.push('Cards far apart and unsuited: hard to make straights or flushes. Weak.');
    }
    return t;
  }

  function drawTips(hole, board) {
    const t = [];
    if (board.length < 3 || board.length > 4) return t;
    const all = hole.concat(board);
    const cat = catOf(all);
    const mult = board.length === 3 ? 4 : 2; // rule of 4 and 2
    // flush draw
    const suitCount = {};
    all.forEach(c => (suitCount[c[1]] = (suitCount[c[1]] || 0) + 1));
    for (const s in suitCount) {
      if (suitCount[s] === 4 && hole.some(c => c[1] === s) && cat < 5) {
        t.push('Flush draw: 9 cards complete it. Rough chance to hit by the river: ~' + (9 * mult) + '%. Worth calling small bets.');
      }
    }
    // straight draw
    if (cat < 4) {
      const mask = cards => cards.reduce((m, c) => m | 1 << rv(c), 0);
      const allM = mask(all), boardM = mask(board);
      let outs = 0, ranks = 0;
      for (let r = 2; r <= 14; r++) {
        // only counts when your own cards make it better than the straight everyone would share
        if (straightHigh(allM | 1 << r) > straightHigh(boardM | 1 << r)) { ranks++; outs += 4; }
      }
      if (ranks >= 2) t.push('Open-ended straight draw: about ' + outs + ' outs, ~' + (outs * mult) + '% to hit by the river.');
      else if (ranks === 1) t.push('Gutshot straight draw: only ~' + outs + ' outs (~' + (outs * mult) + '%). Weak, don\'t pay much to chase it.');
    }
    return t;
  }

  function boardTips(board) {
    const t = [];
    if (board.length < 3) return t;
    const sc = {}, rc = {};
    board.forEach(c => { sc[c[1]] = (sc[c[1]] || 0) + 1; rc[c[0]] = (rc[c[0]] || 0) + 1; });
    if (Object.values(sc).some(n => n >= 3)) t.push('Board has 3+ of one suit: someone may have a flush. Be careful with a weak hand.');
    if (Object.values(rc).some(n => n >= 2)) t.push('Board is paired: three of a kind or full house is possible for others.');
    return t;
  }

  const MADE_TIPS = {
    'High card': 'Nothing yet. Fold to big bets unless you have a good draw.',
    'Pair': 'One pair: decent, but not strong. Bet small, fold to heavy raises.',
    'Two pair': 'Two pair: strong. Bet it for value.',
    'Three of a kind': 'Three of a kind: very strong. Bet and raise.',
    'Straight': 'Straight: very strong. Watch for flush chances on the board.',
    'Flush': 'Flush: very strong. Only a higher flush or full house beats you.',
    'Full house': 'Full house: monster hand. Get chips in.',
    'Four of a kind': 'Four of a kind: nearly unbeatable.',
    'Straight flush': 'Straight flush: the best possible hand.'
  };

  function getTips(hole, board, made) {
    let t = [];
    if (board.length === 0) t = t.concat(preflopTips(hole));
    else {
      if (made) t.push(onBoard(hole, board) ? made + ' is on the board: everyone has it, so it does not make your hand strong.' : MADE_TIPS[made]);
      t = t.concat(drawTips(hole, board), boardTips(board));
    }
    return t;
  }

  // ---------- Starting hand rating (Chen formula) ----------
  function chen(hole) {
    const [a, b] = hole.slice().sort((x, y) => rv(y) - rv(x));
    const pts = r => (r === 14 ? 10 : r === 13 ? 8 : r === 12 ? 7 : r === 11 ? 6 : r / 2);
    const hi = rv(a), lo = rv(b);
    let s = pts(hi);
    if (hi === lo) return Math.ceil(Math.max(5, s * 2));
    if (a[1] === b[1]) s += 2;
    const gap = hi - lo - 1;
    s -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
    if (gap <= 1 && hi < 12) s += 1;
    return Math.ceil(s);
  }

  // oneOnOne = win chance against a single opponent. The price is judged on that, because most players fold
  // before the flop; the win chance against the whole table would fold even AK to a normal blind.
  function startVerdict(hole, call, need, oneOnOne) {
    const score = chen(hole);
    let tier, cls, note, sug;
    if (score >= 10) { tier = 'Premium'; cls = 'tph-good'; note = 'Top-tier hand. Worth raising and putting chips in.'; }
    else if (score >= 7) { tier = 'Strong'; cls = 'tph-good'; note = 'Worth betting or raising, unless someone re-raises big.'; }
    else if (score >= 5) { tier = 'Playable'; cls = 'tph-mid'; note = 'OK to call a small bet. Do not pay a lot to see the flop.'; }
    else if (score >= 3) { tier = 'Marginal'; cls = 'tph-mid'; note = 'Usually not worth betting on. Only play it when it is free or very cheap.'; }
    else { tier = 'Weak'; cls = 'tph-bad'; note = 'Not worth betting on. Fold and wait for a better hand.'; }
    if (call > 0) {
      if (score < 3) sug = 'Fold';
      else if (oneOnOne <= need || (score < 7 && need > 0.25)) {
        sug = 'Fold (too pricey)'; cls = 'tph-bad';
        if (score >= 7) note = 'Good cards, but this bet costs more than your win chance is worth.';
      } else sug = score >= 7 ? 'Call / raise' : 'Call (cheap)';
    } else {
      if (score >= 7) sug = 'Bet / raise';
      else if (score >= 5) sug = 'Check / small bet';
      else sug = 'Check / fold';
    }
    return { score: score, tier: tier, cls: cls, note: note, sug: sug };
  }

  // ---------- Bet size tip (maps to Torn's Min / 3BB / 1/2 / Pot / Max buttons; display only) ----------
  const BTN_NAMES = { '3BB': 'about 3 big blinds', '1/2': 'about half the pot', 'Pot': 'about the pot', 'Min': 'the minimum' };
  function betSizeTip(hole, board, opps, eq, call, sv) {
    const word = (call > 0 || board.length === 0) ? 'raise' : 'bet'; // before the flop the blinds are already a bet
    if (board.length === 0) {
      if (!sv) return null;
      if (sv.score >= 10) return { btn: '3BB', why: 'Premium hand: ' + word + ' about 3 big blinds' + (call > 0 ? ', or re-raise if someone already raised.' : '.') };
      if (sv.score >= 7) return { btn: '3BB', why: 'Strong hand: a standard 3 big blind ' + word + '.' };
      return null;
    }
    const fair = 1 / (opps + 1);
    const draw = drawTips(hole, board).some(t => /Flush draw|Open-ended/.test(t));
    if (eq >= 0.9) return { btn: 'Pot', why: 'Very strong: ' + word + ' big for value. Max only if you want to commit everything.' };
    if (eq >= 0.75) return { btn: 'Pot', why: 'Strong hand: ' + word + ' about the pot so worse hands pay to see more.' };
    if (eq >= 0.55) return { btn: '1/2', why: 'Good hand: ' + word + ' about half the pot.' };
    if (eq >= fair * 1.4 && opps <= 3) return { btn: 'Min', why: 'Decent hand: a small ' + word + ' keeps weaker hands in and limits your loss.' };
    if (draw && opps <= 2 && call === 0) return { btn: '1/2', why: 'Strong draw: a half-pot bet can win now or build the pot for when you hit.' };
    return null;
  }

  const CHEAT = [
    ['Straight flush', '5 in a row, same suit'],
    ['Four of a kind', '4 same rank'],
    ['Full house', '3 of a kind + a pair'],
    ['Flush', '5 same suit (any order)'],
    ['Straight', '5 in a row, mixed suits'],
    ['Three of a kind', '3 same rank'],
    ['Two pair', 'two different pairs'],
    ['Pair', '2 same rank'],
    ['High card', 'none of the above']
  ];

  // ---------- Passive DOM reading (best effort) ----------
  // Torn changes its markup; this only READS class names / alt text of cards already on screen.
  const TORN_CARD = /(?:^|\s)(hearts|diamonds|spades|clubs)-(10|[2-9]|[AJQK])(?:_|\s|$)/i;
  function cardFromElement(el) {
    const tcn = typeof el.className === 'string' ? el.className : '';
    const tm = tcn.match(TORN_CARD);
    if (tm) return (tm[2] === '10' ? 'T' : tm[2].toUpperCase()) + SUIT_WORDS[tm[1].toLowerCase()];
    const hay = ((el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className) + ' ' +
      (el.getAttribute('alt') || '') + ' ' + (el.getAttribute('aria-label') || '') + ' ' + (el.getAttribute('data-card') || '')).toLowerCase();
    if (!hay.trim()) return null;
    let suit = null, rank = null;
    for (const w in SUIT_WORDS) if (hay.includes(w)) { suit = SUIT_WORDS[w]; break; }
    if (!suit) return null;
    const rm = hay.match(/(?:^|[^a-z0-9])(10|[2-9]|ace|king|queen|jack|ten|[ajqk])(?:[^a-z0-9]|$)/);
    if (rm) rank = RANK_WORDS[rm[1]] || rm[1].toUpperCase();
    if (!rank || RANKS.indexOf(rank) < 0) return null;
    return rank + suit;
  }

  function reallyVisible(el) {
    const r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    for (let n = el, i = 0; n && n !== document.body && i < 8; n = n.parentElement, i++) {
      const cs = getComputedStyle(n);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
    }
    return true;
  }

  function collectCards(nodes, found, byCard) {
    nodes.forEach(el => {
      if (el.closest('#tph-box')) return;
      if (el.offsetParent === null) return; // hidden
      const c = cardFromElement(el);
      if (c && reallyVisible(el)) {
        const r = el.getBoundingClientRect();
        const par = el.parentElement;
        const ratio = r.height ? r.width / r.height : 0;
        const ok = !!par && typeof par.className === 'string' && /front___/.test(par.className) && ratio > 0.55 && ratio < 0.85;
        const entry = { c: c, x: r.left, y: r.top, w: r.width, ok: ok, inBoard: !!el.closest('[class*="cardWrap"]'), inHand: !!el.closest('[class*="hand___"]') };
        // a look-alike can carry the SAME card as a real one: keep the real card face, not the first one found
        const prev = byCard[c];
        if (!prev) { byCard[c] = entry; found.push(entry); }
        else if (!prev.ok && ok) { found[found.indexOf(prev)] = entry; byCard[c] = entry; }
      }
    });
  }

  const CARD_FAST = '[class*="hearts-"],[class*="diamonds-"],[class*="spades-"],[class*="clubs-"]';
  const CARD_SLOW = '[class*="card" i], img[alt], [aria-label], [data-card]';
  let lastCardScan = 0;
  function detectCards(force) {
    const found = [], byCard = {};
    collectCards(document.querySelectorAll(CARD_FAST), found, byCard);
    // Torn's usual markup is found by the quick selector above. Only when fewer than two cards turn up do we
    // run the broad scan, and then at most every 8 seconds (Read table always may).
    if (found.length < 2 && (force || Date.now() - lastCardScan > 8000)) {
      lastCardScan = Date.now();
      collectCards(document.querySelectorAll(CARD_SLOW), found, byCard);
    }
    return found;
  }

  // ---------- UI ----------
  const CSS = `
#tph-box{position:fixed;contain:layout style;right:10px;bottom:10px;z-index:99999;width:252px;font:12px/1.4 Georgia,"Times New Roman",serif;color:#f3ead2;border-radius:16px;border:3px solid #c9a227;background:radial-gradient(ellipse at 50% 30%,#13804f 0%,#0b5d3b 55%,#06361f 100%);box-shadow:0 0 0 4px #3a2212,0 8px 22px rgba(0,0,0,.75),inset 0 0 26px rgba(0,0,0,.55)}
#tph-box,#tph-box *{box-sizing:border-box}
#tph-head{display:flex;justify-content:space-between;align-items:center;padding:7px 12px;cursor:pointer;border-bottom:1px solid rgba(201,162,39,.5);letter-spacing:1px;font-weight:bold;font-size:12px;color:#f5d76e;text-shadow:0 1px 2px #000}
#tph-head .tph-s{color:#fff}
#tph-head .tph-r{color:#e0453a}
#tph-body{padding:9px 11px 11px;max-height:80vh;overflow-y:auto}
#tph-box label{display:block;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#e7d9a8;margin-bottom:5px}
#tph-box input,#tph-box select{width:100%;margin-top:2px;padding:4px 6px;background:#fbf6e6;color:#1c1c1c;border:1px solid #c9a227;border-radius:5px;font:13px Georgia,serif;box-shadow:inset 0 1px 3px rgba(0,0,0,.35)}
.tph-row{display:flex;gap:6px}
.tph-row label{flex:1;min-width:0}
.tph-btns{display:flex;gap:7px;margin:4px 0 6px}
.tph-btn{flex:1;padding:6px 4px;border-radius:16px;border:1px solid #7a5d0a;cursor:pointer;font:bold 11px Georgia,serif;letter-spacing:1px;text-transform:uppercase;color:#2b1d00;background:linear-gradient(#f9e28a,#d9ab2b 55%,#b38612);box-shadow:0 2px 0 #6b4f06,0 3px 5px rgba(0,0,0,.5)}
.tph-btn:hover{filter:brightness(1.1)}
.tph-btn:active{transform:translateY(1px);box-shadow:0 1px 0 #6b4f06}
.tph-btn.tph-dark{background:linear-gradient(#3b3b3b,#1b1b1b);color:#f5d76e;border-color:#c9a227;width:100%;margin-top:7px}
#tph-box label.tph-auto{display:flex;align-items:center;gap:5px;text-transform:none;letter-spacing:0;font-size:11px;margin:2px 0 6px;cursor:pointer}
#tph-box label.tph-auto input{width:auto;margin:0}
.tph-panel{margin-top:7px;padding:8px;background:rgba(0,0,0,.38);border:1px solid rgba(201,162,39,.45);border-radius:9px}
.tph-panel:empty{display:none}
.tph-cards{display:flex;align-items:center;justify-content:center;gap:4px;margin-bottom:6px;flex-wrap:wrap}
.tph-gap{width:10px}
.tph-card{width:28px;height:40px;background:linear-gradient(#fff,#efe9d8);border-radius:5px;display:flex;flex-direction:column;align-items:center;justify-content:center;font:bold 13px/1.1 Georgia,serif;color:#111;box-shadow:0 2px 4px rgba(0,0,0,.6)}
.tph-card.tph-red{color:#c4221a}
.tph-card i{font-style:normal;font-size:15px}
.tph-made{text-align:center;color:#f5d76e;font-weight:bold;letter-spacing:1px;margin-bottom:4px}
.tph-eqnum{text-align:center;font-size:24px;font-weight:bold;color:#fff3b0;text-shadow:0 2px 3px #000}
.tph-eqlbl{text-align:center;font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#cfc39a}
.tph-bar{height:8px;border-radius:4px;background:rgba(0,0,0,.6);margin:5px 0;overflow:hidden;border:1px solid rgba(201,162,39,.4)}
.tph-bar b{display:block;height:100%}
.tph-odds{text-align:center;font-size:11px;color:#d8cca0}
.tph-badge{display:block;text-align:center;margin-top:6px;padding:5px 6px;border-radius:14px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;font-size:11px;border:1px solid}
.tph-good{background:#1c7a3d;color:#eaffee;border-color:#7be39b}
.tph-mid{background:#8a6a12;color:#fff3c8;border-color:#f5d76e}
.tph-bad{background:#8e1d17;color:#ffe9e7;border-color:#ff9a92}
.tph-size{margin-top:6px;text-align:center;font-size:11px;color:#f3ead2}
.tph-size b{color:#f5d76e}
.tph-size span{display:block;margin-top:2px;font-size:10px;color:#cfc39a}
.tph-start{text-align:center;margin-bottom:6px;padding-bottom:6px;border-bottom:1px dashed rgba(201,162,39,.4)}
.tph-chip{display:inline-block;padding:2px 9px;border-radius:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;font-size:10px;border:1px solid}
.tph-startnote{margin-top:4px;font-size:11px;color:#e9dfbd}
.tph-wait{background:#3a3a3a;color:#ddd;border-color:#8a8a8a}
.tph-waitnote{margin-top:4px;text-align:center;font-size:10px;color:#cfc39a}
.tph-note{margin-top:5px;font-size:10px;color:#b8ae88;text-align:center;font-style:italic}
.tph-tipsbox b{color:#f5d76e;letter-spacing:1px}
.tph-tipsbox div{margin-top:4px;padding-left:12px;text-indent:-12px}
.tph-cheat div{padding:1px 0}
.tph-cheat b{color:#f5d76e}
`;
  const st = document.createElement('style');
  st.textContent = CSS;
  document.head.appendChild(st);

  const SYM = { h: '\u2665', d: '\u2666', s: '\u2660', c: '\u2663' };
  function cardHtml(c) {
    const red = c[1] === 'h' || c[1] === 'd';
    return '<span class="tph-card' + (red ? ' tph-red' : '') + '">' + (c[0] === 'T' ? '10' : c[0]) + '<i>' + SYM[c[1]] + '</i></span>';
  }

  const box = document.createElement('div');
  box.id = 'tph-box';
  box.innerHTML = `
    <div id="tph-head"><span><span class="tph-s">\u2660</span> FREAKY POKER HELPER <span class="tph-r">\u2666</span></span><span id="tph-tog">\u2013</span></div>
    <div id="tph-body">
      <label>Your hole cards<input id="tph-hole" type="text" placeholder="Ah Kd"></label>
      <label>Board<input id="tph-board" type="text" placeholder="2c 7d Ts"></label>
      <div class="tph-row">
        <label>Opps<input id="tph-opps" type="number" min="1" max="8" value="1"></label>
        <label>Pot<input id="tph-pot" type="number" min="0"></label>
        <label>To call<input id="tph-call" type="number" min="0"></label>
      </div>
      <label>Opponents' hands<select id="tph-range"><option value="auto">Auto (reads the table)</option><option value="random">Any hand</option><option value="typical">Typical (top half)</option><option value="tight">Tight (top quarter)</option></select></label>
      <div class="tph-btns">
        <button id="tph-go" class="tph-btn">Deal odds</button>
        <button id="tph-scan" class="tph-btn">Read table</button>
      </div>
      <label class="tph-auto"><input id="tph-auto" type="checkbox"> Auto-read table (2s)</label>
      <div id="tph-src" class="tph-note"></div>
      <div id="tph-out" class="tph-panel"></div>
      <div id="tph-tips" class="tph-panel tph-tipsbox"></div>
      <button id="tph-cheat-btn" class="tph-btn tph-dark">\u2660 Hand rankings</button>
      <div id="tph-cheat" class="tph-panel tph-cheat" style="display:none"></div>
    </div>`;
  document.body.appendChild(box);

  // Only show on the Hold'em table. Torn can change pages without a full reload, so keep checking the address.
  function onPoker() { return /[?&]sid=holdem(&|$)/.test(location.search); }
  let shownNow = null, keepOnScreen = () => {};
  function syncVisibility() { const v = onPoker(); if (v !== shownNow) { shownNow = v; box.style.display = v ? '' : 'none'; keepOnScreen(); } }
  syncVisibility();
  setInterval(syncVisibility, 1000);
  const $ = id => document.getElementById(id);

  // ---------- Drag to move (mouse + touch), position remembered ----------
  let dragMoved = false;
  (function () {
    const head = $('tph-head');
    head.style.touchAction = 'none';
    head.style.cursor = 'move';
    function place(x, y) {
      x = Math.max(0, Math.min(window.innerWidth - box.offsetWidth, x));
      y = Math.max(0, Math.min(window.innerHeight - 40, y)); // keep the header reachable
      box.style.left = x + 'px';
      box.style.top = y + 'px';
      box.style.right = 'auto';
      box.style.bottom = 'auto';
    }
    try {
      const saved = JSON.parse(localStorage.getItem('tph-pos') || 'null');
      if (saved && typeof saved.x === 'number') place(saved.x, saved.y);
    } catch (e) {}
    let sx = 0, sy = 0, ox = 0, oy = 0, down = false;
    head.addEventListener('pointerdown', e => {
      down = true;
      dragMoved = false;
      const r = box.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top;
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
    });
    head.addEventListener('pointermove', e => {
      if (!down) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (!dragMoved && Math.abs(dx) + Math.abs(dy) < 5) return;
      dragMoved = true;
      place(ox + dx, oy + dy);
    });
    function end() {
      if (!down) return;
      down = false;
      if (dragMoved) {
        const r = box.getBoundingClientRect();
        try { localStorage.setItem('tph-pos', JSON.stringify({ x: r.left, y: r.top })); } catch (e) {}
      }
    }
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
    keepOnScreen = () => {
      if (box.style.left && box.offsetWidth) { const r = box.getBoundingClientRect(); place(r.left, r.top); } // no size = hidden
    };
    window.addEventListener('resize', keepOnScreen);
  })();

  $('tph-head').addEventListener('click', () => {
    if (dragMoved) { dragMoved = false; return; }
    const b = $('tph-body');
    const hide = b.style.display !== 'none';
    b.style.display = hide ? 'none' : 'block';
    $('tph-tog').textContent = hide ? '+' : '\u2013';
    if (!hide && $('tph-auto').checked) readScreen(); // refresh right away when reopened
  });

  function calculate() {
    ++calcToken; // cancels any calculation still running
    $('tph-out').style.opacity = '';
    const bad = [];
    const hole = parseList($('tph-hole').value, [], bad);
    const board = parseList($('tph-board').value, hole, bad);
    const out = $('tph-out');
    if (bad.length) { out.textContent = 'Could not read: ' + bad.join(', ') + '. Type cards like Ah Kd.'; return; }
    if (hole.length !== 2) { out.textContent = 'Enter exactly 2 hole cards (e.g. Ah Kd).'; return; }
    if ([0, 3, 4, 5].indexOf(board.length) < 0) { out.textContent = 'Board must be 0, 3, 4 or 5 cards.'; return; }
    const opps = Math.max(1, Math.min(8, parseInt($('tph-opps').value) || 1));
    const pot = parseFloat($('tph-pot').value) || 0;
    const call = parseFloat($('tph-call').value) || 0;
    const sel = $('tph-range').value;
    const mode = sel === 'auto' ? autoRange(pot, call, board.length === 0) : sel;
    out.style.opacity = '0.65';
    const turn = turnState;
    runEquity(hole, board, opps, mode, eq => {
      out.style.opacity = '';
      showResult(hole, board, opps, pot, call, sel, mode, turn, eq);
    });
  }

  function showResult(hole, board, opps, pot, call, sel, mode, turn, eq) {
    const out = $('tph-out');
    const made = catName(hole.concat(board));
    const need = call > 0 ? call / (pot + call) : 0;
    const fair = 1 / (opps + 1);
    let sug, cls, odds = '';
    if (call > 0) {
      odds = 'Pot odds need ' + (need * 100).toFixed(1) + '%';
      if (eq > need) { sug = eq > fair * 1.4 ? 'Call / raise (+EV)' : 'Call (+EV)'; cls = 'tph-good'; }
      else { sug = 'Fold (\u2212EV)'; cls = 'tph-bad'; }
    } else {
      if (eq > fair * 1.4) { sug = 'Bet / raise'; cls = 'tph-good'; }
      else if (eq > fair) { sug = 'Check / small bet'; cls = 'tph-mid'; }
      else { sug = 'Check / fold'; cls = 'tph-bad'; }
    }
    let startHtml = '';
    let sv = null;
    if (board.length === 0) {
      let oneOnOne = 1;
      if (call > 0) {
        const job = newEquityJob(hole, board, 1, RANGE_MIN[mode]);
        stepEquity(job, 2000);
        oneOnOne = (job.win + job.tie) / job.n;
        if (opps > 1) odds += ' (you have ' + (oneOnOne * 100).toFixed(0) + '% against one opponent)';
      }
      sv = startVerdict(hole, call, need, oneOnOne);
      sug = sv.sug; cls = sv.cls;
      startHtml = '<div class="tph-start"><span class="tph-chip ' + sv.cls + '">' + sv.tier + '</span> <span>Starting hand \u00b7 score ' + sv.score + '</span><div class="tph-startnote">' + sv.note + '</div></div>';
    }
    let waitNote = '';
    if (turn === 'nocall') {
      sug = 'No call amount'; cls = 'tph-wait';
      waitNote = 'Could not see an amount to call. If there is one, type it in and press Deal odds.';
    } else if (turn === 'wait') {
      if (call > 0) waitNote = 'Not your turn yet. Based on the queued call amount.';
      else { sug = 'Waiting for your turn'; cls = 'tph-wait'; waitNote = 'Not your turn yet. The amount to call can still change, so no suggestion yet.'; }
    }
    const bs = (cls === 'tph-bad' || cls === 'tph-wait' || sug === 'Call (+EV)') ? null : betSizeTip(hole, board, opps, eq, call, sv);
    const sizeHtml = bs ? '<div class="tph-size">Bet size: <b>' + BTN_NAMES[bs.btn] + '</b> (Torn button: ' + bs.btn + ')<span>' + bs.why + '</span></div>' : '';
    const col = eq < 0.35 ? '#c4221a' : eq < 0.55 ? '#e0a21f' : '#3fbf6b';
    out.innerHTML =
      '<div class="tph-cards">' + hole.map(cardHtml).join('') + (board.length ? '<span class="tph-gap"></span>' : '') + board.map(cardHtml).join('') + '</div>' +
      startHtml +
      (made ? '<div class="tph-made">' + made + '</div>' : '') +
      '<div class="tph-eqnum">' + (eq * 100).toFixed(1) + '%</div>' +
      '<div class="tph-eqlbl">win chance vs ' + opps + ' ' + mode + ' hand' + (opps > 1 ? 's' : '') + '</div>' +
      '<div class="tph-bar"><b style="width:' + (eq * 100).toFixed(1) + '%;background:' + col + '"></b></div>' +
      (odds ? '<div class="tph-odds">' + odds + '</div>' : '') +
      '<span class="tph-badge ' + cls + '">' + sug + '</span>' +
      (waitNote ? '<div class="tph-waitnote">' + waitNote + '</div>' : '') +
      sizeHtml +
      '<div class="tph-note">Opponents assumed: ' + mode + (sel === 'auto' ? ' (auto)' : '') + '. A rough estimate, not their real cards.</div>';
    const tips = getTips(hole, board, made);
    tips.push('Suits never outrank each other in poker. They only matter for making flushes.');
    $('tph-tips').innerHTML = '<b>\u2663 DEALER TIPS</b>' + tips.map(x => '<div>\u2022 ' + x + '</div>').join('');
  }

  $('tph-cheat').innerHTML = CHEAT.map((h, i) => '<div>' + (i + 1) + '. <b>' + h[0] + '</b> \u2013 ' + h[1] + '</div>').join('');
  $('tph-cheat-btn').addEventListener('click', () => {
    const c = $('tph-cheat');
    c.style.display = c.style.display === 'none' ? 'block' : 'none';
  });

  // Work out which detected cards are yours and which are the board, from where they sit on screen:
  // the board is a row of 3-5 cards at the same height; yours are the other two (lowest on screen if more).
  function splitCards(list) {
    const pool = list.filter(o => o.ok);
    if (pool.length) list = pool; // drop look-alike elements that are not real card faces
    if (list.some(o => o.inBoard || o.inHand)) {
      const board = list.filter(o => o.inBoard).sort((a, b) => a.x - b.x);
      let hole = list.filter(o => o.inHand && !o.inBoard);
      if (hole.length > 2) {
        // your cards are drawn bigger than the small opponent cards shown at showdown
        const maxW = Math.max.apply(null, hole.map(o => o.w));
        const big = hole.filter(o => o.w >= maxW - 2);
        hole = (big.length >= 2 ? big : hole).sort((a, b) => a.x - b.x);
        if (hole.length > 2) hole = hole.slice(-2);
      } else hole.sort((a, b) => a.x - b.x);
      return { hole: hole.map(o => o.c), board: board.map(o => o.c) };
    }
    const rows = [];
    list.forEach(o => {
      const row = rows.find(r => Math.abs(r.y - o.y) < 8);
      if (row) row.items.push(o); else rows.push({ y: o.y, items: [o] });
    });
    const boardRow = rows.filter(r => r.items.length >= 3 && r.items.length <= 5).sort((a, b) => b.items.length - a.items.length)[0];
    const boardItems = boardRow ? boardRow.items.slice().sort((a, b) => a.x - b.x) : [];
    let rest = list.filter(o => boardItems.indexOf(o) < 0);
    if (rest.length > 2) rest = rest.sort((a, b) => b.y - a.y).slice(0, 2);
    rest = rest.sort((a, b) => a.x - b.x);
    return { hole: rest.slice(0, 2).map(o => o.c), board: boardItems.map(o => o.c) };
  }

  // Passive reading of what is already on screen: pot, the Call button, and player seats.
  // Torn's markup is not documented, so these are best-effort guesses; fields stay editable.
  function num(s) { const n = parseFloat(String(s).replace(/[$,\s]/g, '')); return isNaN(n) ? null : n; }
  let lastTableScan = 0, lastBroad = { pot: null, call: null };
  function detectTable(force) {
    const res = { pot: null, call: null, opps: null };
    const isQueued = el => /queueable/.test(typeof el.className === 'string' ? el.className : '');
    const btns = Array.prototype.filter.call(document.querySelectorAll('button[class*="btn___"]'), el => !el.closest('#tph-box') && el.offsetParent !== null);
    // pot: Torn's pot box reads like "POT: $500"
    const potBox = document.querySelector('[class*="totalPotWrap"]');
    if (potBox) {
      const pm = (potBox.textContent || '').match(/\bpot\b\D{0,12}\$?\s*([\d,]+(?:\.\d+)?)/i);
      if (pm) res.pot = num(pm[1]);
    }
    // to call: a "Call $100" button; a "Check" button means nothing to call
    for (const el of btns) {
      const t = (el.textContent || '').trim();
      if (t.length > 30) continue;
      const m = t.match(/^call\b\D{0,6}\$?\s*([\d,]+)/i);
      if (m) { res.call = num(m[1]); break; }
      if (/^check$/i.test(t)) res.call = 0;
    }
    // Broad page scan: only when the quick lookups failed (Torn changed its markup), and at most every 8 seconds
    const slowPot = res.pot === null, slowCall = res.call === null && btns.length === 0;
    const scanNow = (slowPot || slowCall) && (force || Date.now() - lastTableScan > 8000);
    if (!scanNow) { // between broad scans, keep what the last one found
      if (slowPot) res.pot = lastBroad.pot;
      if (slowCall) res.call = lastBroad.call;
    } else {
      lastTableScan = Date.now();
      const els = Array.prototype.filter.call(document.querySelectorAll('body *'), el => !el.closest('#tph-box') && el.offsetParent !== null);
      if (slowPot) {
        for (const el of els) {
          if (el.children.length > 3) continue;
          const t = (el.textContent || '').trim();
          if (t.length > 40) continue;
          let m = t.match(/\bpot\b\D{0,12}\$?\s*([\d,]+(?:\.\d+)?)/i);
          if (!m && el.tagName !== 'BUTTON' && /^pot:?$/i.test(t) && el.parentElement) {
            const pt = (el.parentElement.textContent || '').trim();
            if (pt.length <= 60) m = pt.match(/\$?\s*([\d,]+(?:\.\d+)?)/);
          }
          if (m) { res.pot = num(m[1]); break; }
        }
      }
      if (slowCall) {
        for (const el of els) {
          if (el.children.length > 2 || el.matches('p[class*="state"]')) continue; // a seat's "Check" label is not a button
          const t = (el.textContent || '').trim();
          if (t.length > 30) continue;
          const m = t.match(/^call\b\D{0,6}\$?\s*([\d,]+)/i);
          if (m) { res.call = num(m[1]); break; }
          if (/^check$/i.test(t)) res.call = 0;
        }
      }
    }
    if (scanNow) lastBroad = { pot: slowPot ? res.pot : null, call: slowCall ? res.call : null };
    // opponents (Torn): each seat has a "hand___" box with two small cards; folded seats say "Folded"
    const hands = Array.prototype.filter.call(document.querySelectorAll('[class*="hand___"]'), el =>
      /(^|\s)hand___/.test(typeof el.className === 'string' ? el.className : '') && !el.closest('#tph-box') && el.offsetParent !== null);
    // your seat: the hand with the widest face-up card, widened as long as it holds no other player's hand
    let mySeat = null, maxW = 0;
    if (hands.length >= 2) hands.forEach(h => {
      const face = h.querySelector('[class*="front___"]'), w = face ? face.getBoundingClientRect().width : 0;
      if (w > maxW) { maxW = w; mySeat = h; }
    });
    while (mySeat && mySeat.parentElement && !hands.some(h => !mySeat.contains(h) && mySeat.parentElement.contains(h))) {
      if (mySeat === document.body) break;
      mySeat = mySeat.parentElement;
    }
    const stateEls = Array.prototype.filter.call(document.querySelectorAll('p[class*="state"]'), el => !(mySeat && mySeat.contains(el)));
    const labels = Array.prototype.map.call(stateEls, el => (el.textContent || '').trim());
    res.aggr = {
      raises: labels.filter(t => /^(raise|bet)$/i.test(t)).length,
      allins: labels.filter(t => /^all.?in$/i.test(t)).length,
      calls: labels.filter(t => /^call$/i.test(t)).length
    };
    const foldedN = Array.prototype.filter.call(stateEls, el =>
      /^fold(ed)?$/i.test((el.textContent || '').trim()) && el.offsetParent !== null).length;
    if (hands.length >= 2) res.opps = Math.max(1, Math.min(8, hands.length - foldedN - 1));
    if (res.opps === null) {
      // fallback: count player seats by class name (guess, minus you)
      const seatRe = /(^|[\s_-])(player|seat)([\s_-]|$)/i;
      const seats = Array.prototype.filter.call(document.querySelectorAll('[class]'), el =>
        typeof el.className === 'string' && seatRe.test(el.className) && !el.closest('#tph-box') && el.offsetParent !== null);
      const top = seats.filter(e => !seats.some(o => o !== e && o.contains(e)));
      const active = top.filter(e => !/fold|empty|sit-?out|inactive|away/i.test(e.className));
      const selfN = active.filter(e => /(^|[\s_-])(you|me|self|hero|mine|own|current)([\s_-]|$)/i.test(e.className)).length;
      if (active.length >= 2 && active.length <= 10) res.opps = Math.max(1, Math.min(8, active.length - (selfN || 1)));
    }
    // whose turn: Torn's live action buttons have no "queueable" class; the greyed pre-action buttons do
    const live = btns.some(el => !isQueued(el) && /^(fold|call|check|raise|bet|all.?in)\b/i.test((el.textContent || '').trim()));
    res.turn = live ? 'mine' : btns.some(isQueued) ? 'wait' : null;
    return res;
  }

  let tableAggr = null;
  let turnState = null; // 'mine' | 'wait' | 'nocall' | null (unknown or typed in by hand)
  const RANGE_ORDER = ['random', 'typical', 'tight'];
  let rangeHand = '', rangeLevel = 0;
  function autoRange(pot, call, preflop) {
    let lvl = 0;
    if (tableAggr && tableAggr.raises + tableAggr.allins > 0) lvl = 2;
    else if (!preflop && call > 0 && pot > 0 && call / pot >= 0.5) lvl = 2; // before the flop a plain blind is already this big
    else if (call > 0 || (tableAggr && tableAggr.calls > 0)) lvl = 1;
    const key = $('tph-hole').value.trim();
    if (key !== rangeHand) { rangeHand = key; rangeLevel = 0; }
    rangeLevel = Math.max(rangeLevel, lvl); // within one hand, never relax back to a looser guess
    return RANGE_ORDER[rangeLevel];
  }

  let lastSig = '';
  function setVal(id, v) { const el = $(id); if (el.value !== String(v)) el.value = v; }
  function setText(id, t) { const el = $(id); if (el.textContent !== t) el.textContent = t; }
  // Fill a box only when the value read from the table changes, so a correction you typed is kept for this hand.
  let lastRead = { pot: null, call: null, opps: null }, lastHole = '';
  function fill(name, v) {
    if (v === lastRead[name]) return;
    lastRead[name] = v;
    if (v !== null) setVal('tph-' + name, v);
    else if (name === 'call') setVal('tph-call', ''); // an old amount would give advice about a bet that is gone
  }
  function readScreenInner(force) {
    const found = detectCards(force);
    const sp = splitCards(found);
    const cards = sp.hole.concat(sp.board);
    const tb = detectTable(force);
    tableAggr = tb.aggr || null;
    if (sp.hole.length === 2 && sp.hole.join() !== lastHole) { lastHole = sp.hole.join(); lastRead = {}; }
    fill('pot', tb.pot);
    fill('call', tb.call);
    fill('opps', tb.opps);
    turnState = tb.turn !== 'wait' && $('tph-call').value === '' ? 'nocall' : tb.turn;
    const q = v => (v === null ? '?' : v);
    setText('tph-src', 'Read: pot ' + q(tb.pot) + ' · to call ' + q(tb.call) + ' · opps ' + q(tb.opps) + (tb.opps !== null ? ' (guess)' : ''));
    if (sp.hole.length < 2) { lastSig = ''; ++calcToken; $('tph-out').style.opacity = ''; setText('tph-out', 'Could not find your two cards. Enter them manually, or press Read table again once they are face up.'); return; }
    const sig = cards.join() + '|' + [tb.pot, tb.call, tb.opps, tb.turn].join();
    if (sig === lastSig) return;
    lastSig = sig;
    // Verify these against the table: card positions are a best guess.
    $('tph-hole').value = sp.hole.join(' ');
    $('tph-board').value = sp.board.join(' ');
    calculate();
  }
  function readScreen(force) {
    if (!onPoker()) return;
    try { readScreenInner(force); }
    catch (e) {
      lastSig = '';
      $('tph-out').textContent = 'Could not read the table. Enter your cards manually.';
    }
  }

  $('tph-go').addEventListener('click', () => { turnState = null; calculate(); });
  $('tph-scan').addEventListener('click', () => { lastSig = ''; lastRead = {}; readScreen(true); });
  let timer = null;
  const idle = window.requestIdleCallback ? f => window.requestIdleCallback(f, { timeout: 1500 }) : f => setTimeout(f, 0);
  $('tph-auto').addEventListener('change', e => {
    clearInterval(timer);
    if (e.target.checked) timer = setInterval(() => {
      // skip while the tab is in the background, off the poker page, or the overlay is collapsed
      if (document.hidden || !onPoker() || $('tph-body').style.display === 'none') return;
      idle(() => readScreen());
    }, 2000);
  });
})();
