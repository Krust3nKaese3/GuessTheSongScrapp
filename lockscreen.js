/*
 * Sperrbildschirm für Song raten.
 * Keine Spiellogik: nur die Anzeige und welche bestehende Aktion sie auslöst.
 * Titel, Text und Beschriftungen enthalten nie Titel oder Interpret.
 *
 * Bridge: window.OpenScrBridge.lockscreen, ersatzweise window.EveryAppBridge.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.OpenScrLockscreen = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const TITLE = 'Song raten';
  const TITLE_MAX = 80;
  const TEXT_MAX = 240;
  const ID_MAX = 64;
  const LABEL_MAX = 24;
  const MAX_CHOICES = 32;

  function clean(value, max) {
    const text = String(value == null ? '' : value)
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return text.length > max ? text.slice(0, max) : text;
  }

  function haltError(error) {
    const message = String((error && (error.message || error)) || error || '').toLowerCase();
    return message.indexOf('nicht erlaubt') !== -1
      || message.indexOf('berechtigung') !== -1
      || message.indexOf('permission') !== -1
      || message.indexOf('post_notifications') !== -1
      || message.indexOf('anderen') !== -1
      || message.indexOf('gehört') !== -1
      || message.indexOf('gehoert') !== -1;
  }

  function playerChoices(players) {
    const list = Array.isArray(players) ? players : [];
    const choices = [];
    for (let i = 0; i < list.length && choices.length < MAX_CHOICES; i += 1) {
      const player = list[i];
      if (!player || player.id == null || player.id === '') continue;
      const id = clean('player:' + player.id, ID_MAX);
      const label = clean(player.name, LABEL_MAX);
      if (!id || !label || id.indexOf('__ls_') === 0) continue;
      choices.push({ id: id, label: label });
    }
    return choices;
  }

  function statusText(view) {
    if (view.phase === 'playing' && view.canBuzz) return 'Läuft \u2013 buzzern!';
    if (view.phase === 'guess' || view.phase === 'mark') {
      const name = clean(view.guesserName, 80);
      if (name) return clean(name + ' hat gebuzzert', TEXT_MAX);
      return 'Gebuzzert';
    }
    const round = Number(view.songsStarted) || 0;
    if (round > 0) return 'Runde ' + round;
    return 'Spiel läuft';
  }

  function payloadFor(view) {
    if (!view || view.active !== true) return null;
    const solo = !view.role;
    const host = solo || view.role === 'host';
    const actions = [];
    if (view.phase === 'playing' && view.canBuzz) {
      if (solo) {
        const choices = playerChoices(view.players);
        if (choices.length) actions.push({ id: 'who', label: 'Wer?', choices: choices });
        else actions.push({ id: 'buzz', label: 'Buzzer' });
      } else {
        actions.push({ id: 'buzz', label: 'Buzzer' });
      }
    } else if ((view.phase === 'guess' || view.phase === 'mark') && host) {
      actions.push({ id: 'yes', label: 'Richtig' });
      actions.push({ id: 'no', label: 'Falsch' });
      if (!view.guesserId) {
        const choices = playerChoices(view.players);
        if (choices.length) actions.push({ id: 'who', label: 'Wer?', choices: choices });
      }
    } else if (view.phase === 'reveal' && host) {
      actions.push({ id: 'next', label: 'Nächster' });
    }
    return {
      title: clean(TITLE, TITLE_MAX),
      text: statusText(view),
      actions: actions
    };
  }

  function handleAction(id, handlers) {
    const key = String(id == null ? '' : id);
    if (!key || key.indexOf('__ls_') === 0 || !handlers) return false;
    if (key === 'buzz' && typeof handlers.buzz === 'function') {
      handlers.buzz();
      return true;
    }
    if (key === 'yes' && typeof handlers.correct === 'function') {
      handlers.correct();
      return true;
    }
    if (key === 'no' && typeof handlers.wrong === 'function') {
      handlers.wrong();
      return true;
    }
    if (key === 'next' && typeof handlers.next === 'function') {
      handlers.next();
      return true;
    }
    return false;
  }

  function seatId(raw) {
    const text = String(raw == null ? '' : raw);
    return /^[0-9]+$/.test(text) ? Number(text) : text;
  }

  function applyPlayer(rawId, ctx) {
    if (!ctx) return;
    const id = seatId(rawId);
    const role = typeof ctx.role === 'function' ? ctx.role() : '';
    const phase = typeof ctx.phase === 'function' ? ctx.phase() : '';
    if (!role && phase === 'playing' && typeof ctx.buzz === 'function') {
      ctx.buzz();
      const next = typeof ctx.phase === 'function' ? ctx.phase() : '';
      if (next !== 'guess' && next !== 'mark') return;
    }
    if (typeof ctx.pick === 'function') ctx.pick(id);
  }

  function create(options) {
    const opts = options || {};
    let queue = Promise.resolve();
    let stopped = false;
    let visible = false;
    let lastKey = '';
    let bound = false;

    function bridge() {
      return typeof opts.bridge === 'function' ? opts.bridge() : opts.bridge;
    }

    function act(id) {
      if (typeof opts.act !== 'function') return;
      try { opts.act(id); } catch (error) {}
    }

    async function step() {
      if (stopped) return;
      let api;
      try { api = bridge(); } catch (error) { return; }
      if (!api || api.guest === true) return;
      const lockscreen = api.lockscreen;
      if (!lockscreen || typeof lockscreen.isSupported !== 'function') return;
      let supported = false;
      try { supported = (await lockscreen.isSupported()) === true; } catch (error) { return; }
      if (!supported) return;
      let view = null;
      try { view = typeof opts.view === 'function' ? opts.view() : null; } catch (error) { return; }
      const payload = payloadFor(view);
      if (!payload) {
        if (!visible) return;
        visible = false;
        lastKey = '';
        try { await lockscreen.hide(); } catch (error) {}
        return;
      }
      const key = JSON.stringify(payload);
      if (key === lastKey) return;
      if (!bound && typeof lockscreen.onAction === 'function') {
        bound = true;
        try { lockscreen.onAction(act); } catch (error) { bound = false; }
      }
      try {
        const result = visible && typeof lockscreen.update === 'function'
          ? await lockscreen.update(payload)
          : await lockscreen.show(payload);
        if (result && result.ok === false) {
          if (result.supported === false) stopped = true;
          return;
        }
        visible = true;
        lastKey = key;
      } catch (error) {
        if (haltError(error)) {
          stopped = true;
          return;
        }
        lastKey = key;
      }
    }

    function sync() {
      const run = queue.then(step, step);
      queue = run.then(function () {}, function () {});
      return run;
    }

    return { sync: sync };
  }

  return {
    TITLE: TITLE,
    payloadFor: payloadFor,
    handleAction: handleAction,
    applyPlayer: applyPlayer,
    create: create
  };
});
