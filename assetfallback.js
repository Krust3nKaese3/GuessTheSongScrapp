/*
 * Sichtbare Ersatzknöpfe, wenn Buzzer, Haken, X oder der Timer-Ring
 * fehlen oder durch CSS-/Renderfehler unsichtbar sind.
 * Das Aussehen steht inline am Element, damit verworfene Stylesheets
 * den Fallback nicht mit ausblenden.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.OpenScrAssetFallback = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BUZZER_MIN = 96;
  const MARK_MIN = 64;
  const ICON_MIN = 24;
  const RING_MIN = 48;

  function viewOf(doc) {
    return (doc && doc.defaultView) || (typeof window !== 'undefined' ? window : null);
  }

  function styleOf(el, view) {
    if (!el || !view || typeof view.getComputedStyle !== 'function') return null;
    try {
      return view.getComputedStyle(el);
    } catch (error) {
      return null;
    }
  }

  function rectOf(el) {
    if (!el || typeof el.getBoundingClientRect !== 'function') {
      return { width: 0, height: 0 };
    }
    return el.getBoundingClientRect();
  }

  function hiddenByStyle(style) {
    if (!style) return true;
    if (style.display === 'none') return true;
    if (style.visibility === 'hidden' || style.visibility === 'collapse') return true;
    if (Number(style.opacity) === 0) return true;
    return false;
  }

  function ancestorHides(el, view) {
    let node = el && el.parentElement;
    const body = el && el.ownerDocument && el.ownerDocument.body;
    while (node && node !== body) {
      if (hiddenByStyle(styleOf(node, view))) return true;
      node = node.parentElement;
    }
    return false;
  }

  function tooSmall(el, minW, minH) {
    const rect = rectOf(el);
    return rect.width < minW || rect.height < minH;
  }

  function radiusPx(style, size) {
    if (!style) return 0;
    const raw = String(style.borderTopLeftRadius || style.borderRadius || '0').trim();
    const n = parseFloat(raw);
    if (!Number.isFinite(n)) return 0;
    if (raw.indexOf('%') !== -1) return (n / 100) * (Number(size) || 0);
    return n;
  }

  function buzzerPainted(style) {
    const bg = String((style && style.backgroundColor) || '');
    return bg === 'rgb(163, 230, 53)' || bg === 'rgb(239, 68, 68)' || bg === 'rgb(63, 74, 40)';
  }

  function assetMissing(el, view, minW, minH) {
    if (!el || el.isConnected === false) return true;
    if (ancestorHides(el, view)) return false;
    if (hiddenByStyle(styleOf(el, view))) return true;
    if (tooSmall(el, minW, minH)) return true;
    return false;
  }

  function buzzerLooksUnstyled(el, view) {
    const style = styleOf(el, view);
    if (!style) return true;
    const rect = rectOf(el);
    const size = Math.min(rect.width, rect.height);
    const round = radiusPx(style, size) >= size * 0.35;
    return !round && !buzzerPainted(style);
  }

  function markLooksUnstyled(el, view) {
    const style = styleOf(el, view);
    if (!style) return true;
    return radiusPx(style, rectOf(el).width) < 8;
  }

  function iconLooksUnstyled(svg, view) {
    if (!svg) return true;
    const rect = rectOf(svg);
    if (rect.width < ICON_MIN || rect.height < ICON_MIN) return true;
    if (rect.width > 180 || rect.height > 180) return true;
    const style = styleOf(svg, view);
    if (hiddenByStyle(style)) return true;
    return false;
  }

  function ringLooksUnstyled(ring, buzzer, view) {
    if (!ring) return true;
    const style = styleOf(ring, view);
    if (!style || style.position !== 'absolute') return true;
    const ringBox = rectOf(ring);
    const buzzBox = rectOf(buzzer);
    if (ringBox.width < RING_MIN || ringBox.height < RING_MIN) return true;
    if (buzzBox.width > 0 && ringBox.width < buzzBox.width * 0.5) return true;
    const svg = ring.querySelector && ring.querySelector('svg');
    if (!svg) return true;
    if (hiddenByStyle(styleOf(svg, view)) || tooSmall(svg, RING_MIN, RING_MIN)) return true;
    return false;
  }

  function setInline(el, styles) {
    if (!el || !el.style) return;
    Object.keys(styles).forEach((key) => {
      el.style.setProperty(key, styles[key], 'important');
    });
  }

  function paintBuzzerFallback(btn) {
    const lit = btn.classList && btn.classList.contains('lit');
    btn.setAttribute('data-fallback', 'buzzer');
    btn.textContent = 'Buzzer';
    setInline(btn, {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      width: 'min(68vw, 280px)',
      height: 'min(68vw, 280px)',
      'min-width': '160px',
      'min-height': '160px',
      'border-radius': '50%',
      border: '0',
      padding: '0',
      margin: '0',
      background: lit ? '#EF4444' : '#A3E635',
      color: lit ? '#fff' : '#111',
      'font-size': '28px',
      'font-weight': '800',
      'line-height': '1',
      'box-sizing': 'border-box',
      opacity: '1',
      visibility: 'visible',
      'pointer-events': 'auto'
    });
  }

  function paintMarkFallback(btn, kind) {
    const good = kind === 'yes';
    btn.setAttribute('data-fallback', good ? 'yes' : 'no');
    btn.textContent = good ? '✓' : '✕';
    setInline(btn, {
      display: 'flex',
      'align-items': 'center',
      'justify-content': 'center',
      width: 'min(42vw, 200px)',
      height: 'min(42vw, 200px)',
      'min-width': '96px',
      'min-height': '96px',
      'border-radius': '32px',
      border: '0',
      padding: '0',
      background: '#141418',
      color: good ? '#A3E635' : '#f43f5e',
      'font-size': '72px',
      'font-weight': '700',
      'line-height': '1',
      'box-sizing': 'border-box',
      opacity: '1',
      visibility: 'visible',
      'pointer-events': 'auto'
    });
  }

  function paintRingFallback(btn, ring) {
    let node = ring;
    if (!node) {
      node = btn.ownerDocument.createElement('span');
      node.className = 'timer-ring';
      node.id = 'roundRing';
      btn.insertBefore(node, btn.firstChild);
    }
    node.setAttribute('data-fallback', 'ring');
    node.textContent = '';
    setInline(btn, { position: 'relative' });
    setInline(node, {
      display: 'block',
      position: 'absolute',
      inset: '10px',
      width: 'auto',
      height: 'auto',
      'border-radius': '50%',
      border: '4px solid rgba(0, 0, 0, 0.35)',
      'pointer-events': 'none',
      'box-sizing': 'border-box',
      opacity: '1',
      visibility: 'visible',
      background: 'transparent'
    });
  }

  function insertMissingBuzzer(stage) {
    const btn = stage.ownerDocument.createElement('button');
    btn.type = 'button';
    btn.className = 'buzzer';
    btn.setAttribute('data-action', 'buzz');
    btn.setAttribute('aria-label', 'Stopp, Song anhalten');
    const head = stage.querySelector('.round-head');
    if (head && head.nextSibling) stage.insertBefore(btn, head.nextSibling);
    else stage.appendChild(btn);
    paintBuzzerFallback(btn);
    return btn;
  }

  function ensureBuzzer(btn, view) {
    if (!btn) return;
    if (btn.getAttribute('data-fallback') === 'buzzer') {
      paintBuzzerFallback(btn);
      return;
    }
    if (ancestorHides(btn, view)) return;
    const rect = rectOf(btn);
    const layoutPending = rect.width === 0 && rect.height === 0 && !hiddenByStyle(styleOf(btn, view));
    if (layoutPending) return;
    if (assetMissing(btn, view, BUZZER_MIN, BUZZER_MIN) || buzzerLooksUnstyled(btn, view)) {
      paintBuzzerFallback(btn);
      return;
    }
    const ring = btn.querySelector('.timer-ring, #roundRing');
    if (ring && ring.getAttribute('data-fallback') === 'ring') return;
    if (ringLooksUnstyled(ring, btn, view)) paintRingFallback(btn, ring);
  }

  function ensureMark(btn, kind, view) {
    if (!btn) return;
    if (btn.getAttribute('data-fallback') === kind) {
      paintMarkFallback(btn, kind);
      return;
    }
    if (ancestorHides(btn, view)) return;
    const rect = rectOf(btn);
    const layoutPending = rect.width === 0 && rect.height === 0 && !hiddenByStyle(styleOf(btn, view));
    if (layoutPending) return;
    const svg = btn.querySelector('svg');
    if (
      assetMissing(btn, view, MARK_MIN, MARK_MIN)
      || markLooksUnstyled(btn, view)
      || iconLooksUnstyled(svg, view)
    ) {
      paintMarkFallback(btn, kind);
    }
  }

  function ensure(doc) {
    const root = doc || (typeof document !== 'undefined' ? document : null);
    if (!root) return;
    const view = viewOf(root);
    const stage = root.querySelector('.stage');
    let buzzer = root.querySelector('[data-action="buzz"]');
    if (!buzzer && stage) buzzer = insertMissingBuzzer(stage);
    if (buzzer) ensureBuzzer(buzzer, view);
    root.querySelectorAll('.mark[data-action="judge-yes"]').forEach((btn) => ensureMark(btn, 'yes', view));
    root.querySelectorAll('.mark[data-action="judge-no"]').forEach((btn) => ensureMark(btn, 'no', view));
  }

  function schedule(doc) {
    const root = doc || (typeof document !== 'undefined' ? document : null);
    if (!root) return;
    const view = viewOf(root);
    ensure(root);
    if (view && typeof view.requestAnimationFrame === 'function') {
      view.requestAnimationFrame(function () { ensure(root); });
    }
  }

  return {
    ensure: ensure,
    schedule: schedule,
    assetMissing: assetMissing
  };
});
