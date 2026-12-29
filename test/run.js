// Runs the script on a small copy of Torn's table in headless Edge/Chrome. No packages needed.
//   node test/run.js [path to script]      set BROWSER=<path> if no browser is found
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');

const browser = [process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => p && fs.existsSync(p));
if (!browser) { console.error('No Edge or Chrome found. Set BROWSER to its path.'); process.exit(1); }

const script = process.argv[2] || path.join(__dirname, '..', 'freaky-poker-helper.user.js');
let src = fs.readFileSync(script, 'utf8');
const header = (src.match(/@version\s+(\S+)/) || [])[1], shownVersion = (src.match(/const VERSION = '([^']+)'/) || [])[1];
const end = src.lastIndexOf('})();');
src = src.slice(0, end) + '\nwindow.T = { evalIds, chen, readScreen, getTips, catName, drawTips };\n' + src.slice(end);

// Everything in this function runs inside the page.
async function pageTests() {
  const $ = id => document.getElementById(id);
  const results = [];
  const check = (name, ok, got) => results.push({ name, ok: !!ok, got: String(got) });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const SUIT = { h: 'hearts', d: 'diamonds', s: 'spades', c: 'clubs' };
  const face = (c, w) => {
    const size = 'width:' + w + 'px;height:' + Math.round(w * 1.4) + 'px';
    return '<div class="card___a"><div class="front___a" style="' + size + '"><div class="fourColors___a ' +
      SUIT[c.slice(-1)] + '-' + c.slice(0, -1) + '___x cardSize___z" style="' + size + '"></div></div></div>';
  };
  const seat = (cards, state) => '<div class="seat"><div class="hand___x">' + cards + '&nbsp;</div>' + (state ? '<p class="state___x">' + state + '</p>' : '') + '</div>';
  // o: pot, board, hole, opps (list of state labels), me (own label), btns, queued, extra
  const draw = o => {
    $('table').innerHTML = '<div class="totalPotWrap___x">POT: $' + o.pot + '</div><ul>' +
      (o.board || []).map(c => '<li class="cardWrap___x">' + face(c, 60) + '</li>').join('') + '</ul>' +
      seat((o.hole || []).map(c => face(c, 70)).join('') + (o.extra || ''), o.me) +
      o.opps.map(s => seat('<div class="back___x">x</div>', s)).join('') +
      (o.btns || []).map(b => '<button class="btn___x' + (o.queued ? ' queueable___x' : '') + '">' + b + '</button>').join('');
  };
  const badge = () => { const b = document.querySelector('#tph-out .tph-v b'); return b ? b.textContent : $('tph-out').textContent; };
  const label = () => (document.querySelector('#tph-out .tph-vs') || {}).textContent || '';
  const read = async o => { if (o) draw(o); window.T.readScreen(); await wait(300); return badge(); };
  const LIVE = n => ['Fold', 'Call $' + n, 'Raise to $' + n * 2];
  const FLOP = { pot: 60, board: ['2c', '7d', '9s'], hole: ['Ah', 'Kd'], opps: [''], btns: LIVE(20) };
  let b;

  // Evaluator against a slow, independent one
  const ref5 = h => {
    const r = h.map(x => (x >> 2) + 2).sort((x, y) => y - x), flush = h.every(x => (x & 3) === (h[0] & 3)), n = {};
    r.forEach(x => { n[x] = (n[x] || 0) + 1; });
    const g = Object.entries(n).map(([k, v]) => [v, +k]).sort((x, y) => y[0] - x[0] || y[1] - x[1]);
    const st = g.length < 5 ? 0 : r[0] - r[4] === 4 ? r[0] : r[0] === 14 && r[1] === 5 ? 5 : 0;
    const shape = g.map(x => x[0]).join('');
    const cat = st && flush ? 8 : shape === '41' ? 7 : shape === '32' ? 6 : flush ? 5 : st ? 4 : { 311: 3, 221: 2, 2111: 1 }[shape] || 0;
    const keys = st ? [st] : g.map(x => x[1]);
    let s = cat; for (let i = 0; i < 5; i++) s = s * 15 + (keys[i] || 0);
    return s;
  };
  let wrong = 0;
  for (let q = 0; q < 20000; q++) {
    const set = new Set(), size = q % 3 ? 52 : 20;
    while (set.size < 7) set.add(Math.floor(Math.random() * size));
    const h = [...set]; let best = 0;
    for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) best = Math.max(best, ref5(h.filter((_, k) => k !== i && k !== j)));
    if (best !== window.T.evalIds(h, 7)) wrong++;
  }
  check('evaluator matches the reference', wrong === 0, wrong + ' wrong');

  // Reading the table
  b = await read(FLOP);
  check('reads cards, pot, call, opponents', [$('tph-hole').value, $('tph-board').value, $('tph-pot').value, $('tph-call').value, $('tph-opps').value].join('|') === 'Ah Kd|2c 7d 9s|60|20|1',
    $('tph-hole').value + '|' + $('tph-board').value + '|' + $('tph-pot').value + '|' + $('tph-call').value + '|' + $('tph-opps').value);
  await read({ ...FLOP, hole: [] });
  b = await read(FLOP);
  check('recovers after the cards vanish for one read', /^Call/.test(b), b);
  b = await read({ ...FLOP, pot: 80, btns: ['Call Any', 'Check'], queued: true });
  check('waits when it is not your turn', b === 'Wait', b);
  for (const c of ['Ah', 'Qs']) {
    const fake = '<div class="x"><div class="' + SUIT[c[1]] + '-' + c[0] + '___x" style="width:140px;height:98px"></div></div>';
    await read({ ...FLOP, hole: ['Ah', 'Kc'], extra: fake });
    check('ignores a look-alike ' + c, $('tph-hole').value === 'Ah Kc', $('tph-hole').value);
  }
  await read(FLOP);
  b = await read({ ...FLOP, pot: 500, btns: [] });
  check('no buttons: old call amount is dropped', $('tph-call').value === '' && b === 'No call amount', $('tph-call').value + ' ' + b);
  await read(FLOP);
  b = await read({ ...FLOP, pot: 500, btns: ['Fold', 'All in'] });
  check('only Fold / All in: old call amount is dropped', $('tph-call').value === '' && b === 'No call amount', $('tph-call').value + ' ' + b);
  await read(FLOP);
  $('tph-opps').value = 4; $('tph-go').click();
  await read({ ...FLOP, pot: 90 });
  check('keeps a typed opponent count', $('tph-opps').value === '4' && /against 4 /.test(label()), label());
  await read({ ...FLOP, hole: ['Qh', 'Qd'] });
  check('a new hand reads the opponent count again', $('tph-opps').value === '1', $('tph-opps').value);

  // Seen in recordings of real games
  await read({ ...FLOP, hole: ['Qh', '9h'], opps: ['Dealer', 'Bet', 'Call', 'Waiting BB', 'Sitting out', 'Folded'] });
  check('only players in the hand are counted', $('tph-opps').value === '3', $('tph-opps').value);
  b = await read({ ...FLOP, hole: ['Qh', '9h'], opps: ['Bet', ''], me: 'Folded', btns: ['Leave', 'Sit out', 'Show cards'] });
  check('says Folded, without odds, after you fold', b === 'Folded' && !/%/.test($('tph-out').textContent), $('tph-out').textContent);
  // text near your seat, such as the game log, can also say "folded"
  const log = '<div><span>FreakSatsuma</span> <span>folded</span></div><p class="state___x">Folded</p>';
  b = await read({ ...FLOP, hole: ['Qh', '9h'], opps: ['Bet', ''], extra: log });
  check('never says Folded while you can still act', b !== 'Folded', b);
  b = await read({ ...FLOP, hole: ['Qh', '9h'], opps: ['Bet', ''], btns: ['Call Any', 'Call $20', 'Fold'], queued: true, extra: log });
  check('never says Folded while you can queue a move', b !== 'Folded', b);
  b = await read({ ...FLOP, hole: ['Qh', '9h'], opps: ['Bet', ''], btns: ['Leave', 'Sit out'], extra: '<div><span>FreakSatsuma</span> <span>folded</span></div>' });
  check('log text alone does not mean you folded', b === 'Wait', b);
  b = await read({ ...FLOP, hole: ['Qh', '9h'], opps: ['Folded', 'Bet'] });
  check('an opponent\'s fold is not yours', b === 'Fold' || /^Call/.test(b), b);
  b = await read({ ...FLOP, hole: ['Qh', '9h'], opps: ['Bet', ''], btns: ['Leave', 'Sit out'] });
  check('Leave / Sit out does not ask for a call amount', b === 'Wait', b);
  // a player's screenshot: facing an all-in, with a short amount on the button
  const SHOVE = { pot: '1,830', hole: ['2h', '3h'], opps: ['Raise', 'Call', 'All in', 'Waiting BB', 'Waiting BB', 'Sitting out'], btns: ['All-in', 'Call $1.8K', 'Fold'] };
  b = await read({ ...SHOVE, extra: log });
  check('Call $1.8K is read as 1800', $('tph-call').value === '1800' && $('tph-pot').value === '1830' && $('tph-opps').value === '3', $('tph-pot').value + ' ' + $('tph-call').value + ' ' + $('tph-opps').value);
  check('facing that all-in it says Fold, not Folded', b === 'Fold', b);
  await read({ ...SHOVE, pot: '2.5M', btns: ['Fold', 'Call $1.25m'] });
  check('millions are read too', $('tph-call').value === '1250000' && $('tph-pot').value === '2500000', $('tph-pot').value + ' ' + $('tph-call').value);
  const big = () => document.querySelector('#tph-out .tph-ix').textContent;
  await read({ pot: 15, hole: ['Qh', '9h'], opps: ['Dealer', 'Small Blind', 'Big Blind'], btns: LIVE(10) });
  const before = big();
  await read({ pot: 25, hole: ['Qh', '9h'], opps: ['', 'Small Blind', 'Big Blind'], me: 'Call', btns: ['Call Any / Check', 'Check', 'Check / Fold'], queued: true });
  check('the win number does not jump after you call', big() === before, before + ' to ' + big());
  await read({ ...FLOP, hole: [] });
  check('asks to press Read table when Auto is off', /Press Read table/.test($('tph-out').textContent), $('tph-out').textContent);
  $('tph-auto').click();
  await read({ ...FLOP, hole: [] });
  check('waits for the cards when Auto is on', /^Waiting for your cards/.test($('tph-out').textContent), $('tph-out').textContent);
  draw({ ...FLOP, hole: ['Ks', 'Qs'] });
  await wait(1700);
  check('Auto picks up a change within about a second', $('tph-hole').value === 'Ks Qs', $('tph-hole').value);
  $('tph-auto').click();

  // Opponent range and starting-hand advice
  b = await read({ pot: 15, hole: ['As', 'Kc'], opps: ['', '', ''], btns: LIVE(10) });
  check('a plain blind is not a big bet', /typical/.test(label()), label());
  check('AK is not folded to a blind', b === 'Call or raise', b);
  await read({ pot: 40, hole: ['As', 'Ks'], opps: ['', ''], me: 'Raise', btns: ['Check'], queued: true });
  check('your own raise does not tighten opponents', /random/.test(label()), label());
  await read({ pot: 40, hole: ['Ad', 'Ks'], opps: ['Raise', ''], btns: LIVE(20) });
  check('an opponent\'s raise does', /tight/.test(label()), label());
  b = await read({ pot: 100, hole: ['7c', '7h'], opps: ['', '', '', '', ''], btns: LIVE(1000) });
  check('77 folds to a huge bet', b === 'Fold', b);
  b = await read({ pot: 1100, hole: ['Ac', 'Ah'], opps: ['Raise', '', '', '', ''], btns: LIVE(1000) });
  check('AA never folds before the flop', b === 'Call or raise', b);
  b = await read({ pot: 1000, board: ['2c', '7d', '9s'], hole: ['Ah', 'Kd'], opps: ['', '', ''], btns: LIVE(10) });
  check('a thin call is not a raise', b === 'Call', b);

  // Tips
  const tips = (h, bd) => window.T.getTips(h, bd, window.T.catName(h.concat(bd))).join(' ');
  let t = tips(['2h', '3c'], ['Ks', 'Kd', '7h', '7c']);
  check('two pair on the board is not praised', /everyone has it/.test(t) && !/strong\. Bet/.test(t), t);
  t = tips(['2h', '2c'], ['5s', '6d', '7h', '8c', '9c']);
  check('straight on the board is not praised', /everyone has it/.test(t), t);
  t = tips(['Th', '2c'], ['5s', '6d', '7h', '8c', '9c']);
  check('a higher straight of your own is', /very strong/.test(t), t);
  t = tips(['Ah', '2c'], ['3h', '6h', '7h', '8h', 'Kh']);
  check('a higher flush of your own is', /very strong/.test(t), t);
  t = window.T.drawTips(['Ah', 'Kc'], ['6s', '7d', '8h', '9c']).join();
  check('a shared straight draw is not yours', t === '', t);
  t = window.T.drawTips(['8h', '9c'], ['6s', '7d', 'Kh']).join();
  check('your own open-ended draw is found', /Open-ended.*8 outs/.test(t), t);
  t = window.T.drawTips(['Ah', '2c'], ['3s', '4d', 'Kh']).join();
  check('ace-low gutshot is found', /Gutshot.*4 outs/.test(t), t);

  // Typed cards
  const typed = (h, bd) => { $('tph-hole').value = h; $('tph-board').value = bd; $('tph-go').click(); return $('tph-out').textContent; };
  t = typed('Ah Kd', '2c 7d Ts 4x');
  check('a typo is reported', /Could not read: 4x/.test(t), t);
  t = typed('Ah Kd', '2c 7d Ah');
  check('a card used twice is reported', /Ah \(used twice\)/.test(t), t);

  // Layouts
  const box = $('tph-box');
  await read({ ...FLOP, hole: ['Ks', 'Kc'], board: ['2c', '7d', '9s', '3h', '10d'] });
  const shown = sel => document.querySelector(sel).getClientRects().length > 0;
  check('PC shows the card', !box.classList.contains('tph-strip') && shown('.tph-tl') && !shown('.tph-w') && $('tph-out').offsetHeight >= 353, box.className);
  const onTop = id => { const r = $(id).getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === $(id); };
  check('the fold button is not covered', onTop('tph-tog'), 'covered');
  window.flutter_inappwebview = {}; window.dispatchEvent(new Event('resize'));
  check('Torn PDA shows the strip', box.classList.contains('tph-strip') && shown('.tph-w') && !shown('.tph-tl') && box.offsetHeight < 110, box.className + ' ' + box.offsetHeight + 'px');
  $('tph-more').click();
  check('More opens the settings', shown('#tph-hole') && shown('#tph-range') && shown('#tph-go') && $('tph-more').getAttribute('aria-expanded') === 'true', $('tph-more').textContent);
  $('tph-more').click(); $('tph-tog').click();
  check('folded strip shows only its title', shown('#tph-title') && !shown('.tph-v') && !shown('#tph-ctl') && box.offsetHeight < 60 && box.scrollHeight <= box.clientHeight, box.offsetHeight + 'px');
  $('tph-tog').click();
  delete window.flutter_inappwebview; window.dispatchEvent(new Event('resize'));
  // the card goes into the deck and comes back out
  const rect = () => { const r = box.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); };
  for (const dragged of [false, true]) {
    if (dragged) { box.style.left = '500px'; box.style.top = '150px'; box.style.right = box.style.bottom = 'auto'; }
    const open = rect();
    $('tph-tog').focus();
    $('tph-tog').click();
    const during = box.classList.contains('tph-fly');
    $('tph-tog').click(); // a second click while it moves is ignored
    await wait(900);
    const deck = rect();
    check('card folds into the deck' + (dragged ? ' after a drag' : ''), during && document.activeElement === $('tph-tog') && box.classList.contains('tph-min') && !shown('#tph-out') && deck[2] - deck[0] < 90 && deck[2] === open[2] && deck[3] === open[3], open + ' to ' + deck);
    if (dragged) $('tph-tog').click();
    else ['pointerdown', 'pointerup'].forEach(t => $('tph-title').dispatchEvent(new PointerEvent(t, { clientX: 5, clientY: 5, bubbles: true })));
    await wait(900);
    check('card comes back out' + (dragged ? ' after a drag' : ' when the deck is clicked'), !box.classList.contains('tph-fly') && !box.classList.contains('tph-min') && shown('.tph-tl') && String(rect()) === String(open), rect() + ' was ' + open);
  }
  box.style.left = box.style.top = box.style.right = box.style.bottom = '';
  const ptr = (type, x, y) => $('tph-out').dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, bubbles: true }));
  const from = box.getBoundingClientRect();
  ptr('pointerdown', 900, 500); ptr('pointermove', 700, 400); ptr('pointerup', 700, 400);
  const to = box.getBoundingClientRect();
  check('the card can be dragged', Math.round(from.left - to.left) === 200 && Math.round(from.top - to.top) === 100, from.left + ',' + from.top + ' to ' + to.left + ',' + to.top);

  // Overlay position
  box.style.left = '300px'; box.style.top = '200px'; box.style.right = box.style.bottom = 'auto';
  box.style.display = 'none'; window.dispatchEvent(new Event('resize')); box.style.display = '';
  check('a resize while hidden keeps the position', box.style.left === '300px' && box.style.top === '200px', box.style.left + ' ' + box.style.top);

  // Unknown markup: the slow scan runs every 8 s, reads in between must keep its answer
  $('table').innerHTML = '<div>Pot: $70</div>' + ['ace of hearts', 'king of clubs'].map(a => '<img alt="' + a + '" style="width:50px;height:70px">').join('') + '<button>Call $30</button>';
  $('tph-scan').click(); await wait(300);
  await read();
  t = [$('tph-hole').value, $('tph-pot').value, $('tph-call').value].join('|');
  check('unknown markup is still read', t === 'Ah Kc|70|30', t);
  return results;
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fph-'));
const page = path.join(tmp, 'table.html');
const safe = s => s.replace(/<\/script/gi, '<\\/script');
fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><body><div id="table"></div><script>' + safe(src) + '</script><script>' +
  safe('(' + pageTests + ')().catch(e => [{ name: "test run", ok: false, got: e.stack }]).then(r => { document.body.innerHTML = "<pre id=R></pre>"; document.getElementById("R").textContent = "RESULT" + encodeURIComponent(JSON.stringify(r)) + "END"; });') +
  '</script></body>');
const run = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--user-data-dir=' + path.join(tmp, 'profile'),
  '--window-size=1200,900', '--virtual-time-budget=60000', '--dump-dom', pathToFileURL(page).href + '?sid=holdem'], { encoding: 'utf8', timeout: 120000, maxBuffer: 1 << 26 });
try { fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); } catch (e) {} // the browser may still hold a file
const m = (run.stdout || '').match(/RESULT([^<]*)END/);
if (!m) { console.error('The page gave no result.', run.error || run.stderr); process.exit(1); }
const results = JSON.parse(decodeURIComponent(m[1]));
results.push({ name: 'the version shown matches @version', ok: header === shownVersion, got: header + ' / ' + shownVersion });
for (const r of results) console.log((r.ok ? 'ok    ' : 'FAIL  ') + r.name + (r.ok ? '' : '  -> ' + r.got));
const failed = results.filter(r => !r.ok).length;
console.log(failed ? failed + ' of ' + results.length + ' failed' : 'all ' + results.length + ' passed');
process.exit(failed ? 1 : 0);
