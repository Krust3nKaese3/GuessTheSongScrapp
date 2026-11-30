const assert = require('assert');
const players = require('../players.js');
const lockscreen = require('../lockscreen.js');

const SONG = 'Bohemian Rhapsody';
const ARTIST = 'Queen';

function names() {
  return players.displayNames([
    { id: 1, first: 'Max', last: 'Bausch' },
    { id: 2, first: 'Max', last: 'Sommer' },
    { id: 3, first: 'Anna', last: 'Kranz' }
  ]);
}

function view(extra) {
  return Object.assign({
    active: true,
    phase: 'playing',
    role: '',
    canBuzz: true,
    songsStarted: 3,
    guesserId: '',
    guesserName: '',
    players: names(),
    secretTitle: SONG,
    secretArtist: ARTIST,
    round: { secretTitle: SONG, secretArtist: ARTIST }
  }, extra || {});
}

function blob(payload) {
  return JSON.stringify(payload);
}

function assertNoSong(payload) {
  const text = blob(payload);
  assert.ok(!text.includes(SONG), text);
  assert.ok(!text.includes(ARTIST), text);
  assert.ok(!text.includes('secretTitle'), text);
  assert.ok(!text.includes('secretArtist'), text);
}

const soloPlay = lockscreen.payloadFor(view());
assert.strictEqual(soloPlay.title, 'Song raten');
assert.strictEqual(soloPlay.text, 'Läuft \u2013 buzzern!');
assert.deepStrictEqual(soloPlay.actions.map((row) => row.id), ['who']);
assert.strictEqual(soloPlay.actions[0].label, 'Wer?');
assert.deepStrictEqual(soloPlay.actions[0].choices, [
  { id: 'player:1', label: 'Max B.' },
  { id: 'player:2', label: 'Max S.' },
  { id: 'player:3', label: 'Anna' }
]);
assertNoSong(soloPlay);

const hostPlay = lockscreen.payloadFor(view({ role: 'host' }));
assert.deepStrictEqual(hostPlay.actions, [{ id: 'buzz', label: 'Buzzer' }]);
assertNoSong(hostPlay);

const guestPlay = lockscreen.payloadFor(view({ role: 'guest' }));
assert.deepStrictEqual(guestPlay.actions, [{ id: 'buzz', label: 'Buzzer' }]);
assertNoSong(guestPlay);

const hostBuzz = lockscreen.payloadFor(view({
  phase: 'guess',
  role: 'host',
  canBuzz: false
}));
assert.strictEqual(hostBuzz.text, 'Gebuzzert');
assert.deepStrictEqual(hostBuzz.actions.map((row) => row.label), ['Richtig', 'Falsch', 'Wer?']);
assert.strictEqual(hostBuzz.actions[2].choices[0].id, 'player:1');
assertNoSong(hostBuzz);

const named = lockscreen.payloadFor(view({
  phase: 'mark',
  role: '',
  canBuzz: false,
  guesserId: 1,
  guesserName: 'Max B.'
}));
assert.strictEqual(named.text, 'Max B. hat gebuzzert');
assert.deepStrictEqual(named.actions.map((row) => row.id), ['yes', 'no']);
assertNoSong(named);

const guestBuzz = lockscreen.payloadFor(view({
  phase: 'guess',
  role: 'guest',
  canBuzz: false,
  guesserName: 'Max B.',
  guesserId: 1
}));
assert.deepStrictEqual(guestBuzz.actions, []);
assert.ok(!blob(guestBuzz).includes('Richtig'));
assert.ok(!blob(guestBuzz).includes('Nächster'));
assertNoSong(guestBuzz);

const between = lockscreen.payloadFor(view({ phase: 'reveal', canBuzz: false, role: 'host' }));
assert.strictEqual(between.text, 'Runde 3');
assert.deepStrictEqual(between.actions, [{ id: 'next', label: 'Nächster' }]);
assertNoSong(between);

const guestBetween = lockscreen.payloadFor(view({ phase: 'reveal', canBuzz: false, role: 'guest' }));
assert.deepStrictEqual(guestBetween.actions, []);
assertNoSong(guestBetween);

const soloBetween = lockscreen.payloadFor(view({ phase: 'reveal', canBuzz: false, role: '' }));
assert.deepStrictEqual(soloBetween.actions, [{ id: 'next', label: 'Nächster' }]);

assert.strictEqual(lockscreen.payloadFor(view({ active: false })), null);
assert.strictEqual(lockscreen.payloadFor(null), null);

const started = lockscreen.payloadFor(view({ phase: 'dj', canBuzz: false, songsStarted: 0, players: [] }));
assert.strictEqual(started.text, 'Spiel läuft');
assert.deepStrictEqual(started.actions, []);
assertNoSong(started);

const longName = 'Maximilian-Durch-Und-Durch';
const clipped = lockscreen.payloadFor(view({
  players: [{ id: 'p_lang', name: longName + '\n' + SONG }]
}));
assert.strictEqual(clipped.actions[0].choices[0].label.length, 24);
assert.ok(!clipped.actions[0].choices[0].label.includes(SONG));
assert.ok(!clipped.actions[0].choices[0].id.includes(SONG));

const calls = [];
assert.strictEqual(lockscreen.handleAction('yes', {
  correct: () => calls.push('yes'),
  wrong: () => calls.push('no'),
  buzz: () => calls.push('buzz'),
  next: () => calls.push('next')
}), true);
lockscreen.handleAction('no', { wrong: () => calls.push('no') });
lockscreen.handleAction('buzz', { buzz: () => calls.push('buzz') });
lockscreen.handleAction('next', { next: () => calls.push('next') });
assert.strictEqual(lockscreen.handleAction('__ls_more', { buzz: () => calls.push('nav') }), false);
assert.strictEqual(lockscreen.handleAction('who', { buzz: () => calls.push('who') }), false);
assert.deepStrictEqual(calls, ['yes', 'no', 'buzz', 'next']);

let phase = 'playing';
const picked = [];
lockscreen.applyPlayer('2', {
  role: () => '',
  phase: () => phase,
  buzz: () => { picked.push('buzz'); phase = 'guess'; },
  pick: (id) => picked.push('pick:' + id)
});
assert.deepStrictEqual(picked, ['buzz', 'pick:2']);

phase = 'playing';
const blocked = [];
lockscreen.applyPlayer('2', {
  role: () => '',
  phase: () => phase,
  buzz: () => blocked.push('buzz'),
  pick: () => blocked.push('pick')
});
assert.deepStrictEqual(blocked, ['buzz']);

const hostPick = [];
lockscreen.applyPlayer('4', {
  role: () => 'host',
  phase: () => 'guess',
  buzz: () => hostPick.push('buzz'),
  pick: (id) => hostPick.push('pick:' + id)
});
assert.deepStrictEqual(hostPick, ['pick:4']);

function mockBridge(overrides) {
  const bridge = {
    guest: false,
    eventsOn: 0,
    shows: [],
    updates: [],
    hides: 0,
    supported: true,
    showResult: { ok: true },
    updateResult: { ok: true },
    showError: null,
    updateError: null,
    action: null,
    onActionCalls: 0,
    lockscreen: {}
  };
  bridge.lockscreen.isSupported = function () {
    bridge.supportChecks = (bridge.supportChecks || 0) + 1;
    return Promise.resolve(bridge.supported);
  };
  bridge.lockscreen.show = function (payload) {
    bridge.shows.push(payload);
    if (bridge.showError) return Promise.reject(bridge.showError);
    return Promise.resolve(bridge.showResult);
  };
  bridge.lockscreen.update = function (payload) {
    bridge.updates.push(payload);
    if (bridge.updateError) return Promise.reject(bridge.updateError);
    return Promise.resolve(bridge.updateResult);
  };
  bridge.lockscreen.hide = function () {
    bridge.hides += 1;
    return Promise.resolve({ ok: true });
  };
  bridge.lockscreen.onAction = function (cb) {
    bridge.onActionCalls += 1;
    bridge.action = cb;
    return function () { bridge.unsubscribed = true; };
  };
  bridge.events = { on: function () { bridge.eventsOn += 1; } };
  return Object.assign(bridge, overrides || {});
}

(async function () {
  const plain = mockBridge();
  let current = view({ role: 'host' });
  const acted = [];
  const ctl = lockscreen.create({
    bridge: () => plain,
    view: () => current,
    act: (id) => {
      acted.push(id);
      lockscreen.handleAction(id, { buzz: () => acted.push('fn:buzz') });
    }
  });
  await ctl.sync();
  await ctl.sync();
  assert.strictEqual(plain.shows.length, 1);
  assert.strictEqual(plain.updates.length, 0);
  assert.strictEqual(plain.onActionCalls, 1);
  assert.strictEqual(plain.eventsOn, 0);
  assertNoSong(plain.shows[0]);
  plain.action('buzz');
  plain.action('buzz');
  assert.deepStrictEqual(acted, ['buzz', 'fn:buzz', 'buzz', 'fn:buzz']);
  current = view({ phase: 'reveal', role: 'host', canBuzz: false });
  await ctl.sync();
  assert.strictEqual(plain.updates.length, 1);
  assert.deepStrictEqual(plain.updates[0].actions, [{ id: 'next', label: 'Nächster' }]);
  assertNoSong(plain.updates[0]);
  current = view({ active: false });
  await ctl.sync();
  await ctl.sync();
  assert.strictEqual(plain.hides, 1);

  const guest = mockBridge();
  guest.guest = true;
  const guestCtl = lockscreen.create({
    bridge: () => guest,
    view: () => view()
  });
  await guestCtl.sync();
  assert.strictEqual(guest.supportChecks || 0, 0);
  assert.strictEqual(guest.shows.length, 0);

  const old = mockBridge();
  old.supported = false;
  const oldCtl = lockscreen.create({ bridge: () => old, view: () => view() });
  await oldCtl.sync();
  await oldCtl.sync();
  assert.strictEqual(old.shows.length, 0);
  assert.ok(old.supportChecks >= 1);

  const missing = lockscreen.create({ bridge: () => ({}), view: () => view() });
  await missing.sync();

  const denied = mockBridge();
  denied.showError = new Error('Benachrichtigungen sind nicht erlaubt.');
  const deniedCtl = lockscreen.create({ bridge: () => denied, view: () => view({ role: 'host' }) });
  await deniedCtl.sync();
  await deniedCtl.sync();
  current = view({ phase: 'reveal', role: 'host', canBuzz: false });
  await deniedCtl.sync();
  assert.strictEqual(denied.shows.length, 1);
  assert.strictEqual(denied.updates.length, 0);

  const foreign = mockBridge();
  foreign.updateError = new Error('Die Sperrbildschirm-Anzeige gehört einer anderen OpenScrapp.');
  let foreignView = view({ role: 'guest' });
  const foreignCtl = lockscreen.create({
    bridge: () => foreign,
    view: () => foreignView
  });
  await foreignCtl.sync();
  foreignView = view({ phase: 'guess', role: 'guest', canBuzz: false });
  await foreignCtl.sync();
  await foreignCtl.sync();
  assert.strictEqual(foreign.shows.length, 1);
  assert.strictEqual(foreign.updates.length, 1);

  const unsupported = mockBridge();
  unsupported.showResult = { ok: false, supported: false };
  const unsupportedCtl = lockscreen.create({
    bridge: () => unsupported,
    view: () => view({ role: 'host' })
  });
  await unsupportedCtl.sync();
  await unsupportedCtl.sync();
  assert.strictEqual(unsupported.shows.length, 1);
  assert.strictEqual(unsupported.updates.length, 0);

  let open = 0;
  let peak = 0;
  const slow = mockBridge();
  slow.lockscreen.show = function (payload) {
    open += 1;
    peak = Math.max(peak, open);
    slow.shows.push(payload);
    return new Promise((resolve) => {
      setTimeout(() => {
        open -= 1;
        resolve({ ok: true });
      }, 20);
    });
  };
  const slowCtl = lockscreen.create({ bridge: () => slow, view: () => view({ role: 'host' }) });
  await Promise.all([slowCtl.sync(), slowCtl.sync()]);
  assert.strictEqual(slow.shows.length, 1);
  assert.strictEqual(peak, 1);

  console.log('lockscreen tests ok');
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
