const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const fallbackSrc = fs.readFileSync(path.join(root, 'assetfallback.js'), 'utf8');
const styleMatch = html.match(/<style\b[^>]*>([\s\S]*?)<\/style>/i);
assert.ok(styleMatch, 'index.html braucht den Stilblock');
const fullCss = styleMatch[1];
const brokenCss = fullCss.replace('.suggest .icon-btn {\n      width: 44px;\n      height: auto;\n      flex: 0 0 44px;\n      border-radius: 0;\n      background: transparent;\n      color: #d4d4d8;\n    }', '.suggest .icon-btn {\n      width: 44px;\n      height: auto;\n      flex: 0 0 44px;\n      border-radius: 0;\n      background: transparent;\n      color: #d4d4d8;');
assert.notStrictEqual(brokenCss, fullCss, 'Testdaten müssen die fehlende Klammer nachbauen');

assert.ok(html.includes('src="assetfallback.js"'), 'index.html lädt assetfallback.js');
assert.ok(html.includes('scheduleAssetFallbacks()'), 'render prüft die Grafiken nach dem Aufbau');
assert.ok(fallbackSrc.includes("setProperty(key, styles[key], 'important')") || fallbackSrc.includes('setInline'), 'Fallback setzt Inline-Styles');
assert.ok(fallbackSrc.includes('getComputedStyle'), 'Erkennung liest berechnete Stile');
assert.ok(fallbackSrc.includes('getBoundingClientRect'), 'Erkennung liest die Größe');

const chrome = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']
  .map((name) => spawnSync('which', [name], { encoding: 'utf8' }))
  .map((result) => (result.status === 0 ? result.stdout.trim() : ''))
  .find(Boolean);
assert.ok(chrome, 'Chrome wird für den Fallback-Test gebraucht');

function pageHtml(css, body) {
  return `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <style>${css}</style>
</head>
<body>
  <input id="nameField" type="text" value="Max">
  ${body}
  <pre id="result"></pre>
  <script>${fallbackSrc}</script>
  <script>
    const result = { errors: [] };
    function note(key, value) { result[key] = value; }
    try {
      const field = document.getElementById('nameField');
      field.focus();
      const buzzHits = [];
      const yesHits = [];
      const noHits = [];
      document.body.addEventListener('click', (event) => {
        const btn = event.target.closest('[data-action]');
        if (!btn) return;
        if (btn.dataset.action === 'buzz') buzzHits.push(1);
        if (btn.dataset.action === 'judge-yes') yesHits.push(1);
        if (btn.dataset.action === 'judge-no') noHits.push(1);
      });
      window.OpenScrAssetFallback.ensure(document);
      const buzzer = document.querySelector('[data-action="buzz"]');
      const yes = document.querySelector('.mark[data-action="judge-yes"]');
      const no = document.querySelector('.mark[data-action="judge-no"]');
      const ring = document.getElementById('roundRing');
      note('focusKept', document.activeElement === field);
      note('buzzerFallback', buzzer && buzzer.getAttribute('data-fallback'));
      note('buzzerText', buzzer && buzzer.textContent.trim());
      note('buzzerAction', buzzer && buzzer.getAttribute('data-action'));
      note('buzzerBox', buzzer && buzzer.getBoundingClientRect());
      note('buzzerInline', buzzer && buzzer.getAttribute('style'));
      note('yesFallback', yes && yes.getAttribute('data-fallback'));
      note('yesText', yes && yes.textContent.trim());
      note('yesAction', yes && yes.getAttribute('data-action'));
      note('yesBox', yes && yes.getBoundingClientRect());
      note('noFallback', no && no.getAttribute('data-fallback'));
      note('noText', no && no.textContent.trim());
      note('noAction', no && no.getAttribute('data-action'));
      note('ringFallback', ring && ring.getAttribute('data-fallback'));
      note('ringBox', ring && ring.getBoundingClientRect());
      if (buzzer) buzzer.click();
      if (yes) yes.click();
      if (no) no.click();
      note('buzzHits', buzzHits.length);
      note('yesHits', yesHits.length);
      note('noHits', noHits.length);
    } catch (error) {
      result.errors.push(String(error && error.stack || error));
    }
    document.getElementById('result').textContent = JSON.stringify(result);
  </script>
</body>
</html>`;
}

const assets = `
  <section class="stage">
    <div class="round-head"><p class="round-label">Runde 1</p></div>
    <button type="button" class="buzzer" data-action="buzz" aria-label="Stopp, Song anhalten">
      <span class="timer-ring" id="roundRing" style="--p:0"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47"></circle><circle class="prog" cx="50" cy="50" r="47"></circle></svg></span>
      <span class="buzzer-label">BUZZ</span>
    </button>
  </section>
  <div class="marks">
    <button type="button" class="mark good" data-action="judge-yes" aria-label="Richtig"><svg viewBox="0 0 512 512" aria-hidden="true"><path d="M416 128 192 384 96 288" fill="none" stroke="currentColor" stroke-width="32"/></svg></button>
    <button type="button" class="mark bad" data-action="judge-no" aria-label="Falsch"><svg viewBox="0 0 512 512" aria-hidden="true"><path d="M368 368 144 144M368 144 144 368" fill="none" stroke="currentColor" stroke-width="32"/></svg></button>
  </div>`;

function runCase(name, css, body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'songraten-fallback-'));
  const file = path.join(dir, name + '.html');
  fs.writeFileSync(file, pageHtml(css, body));
  const dumped = spawnSync(chrome, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--allow-file-access-from-files',
    '--virtual-time-budget=2500',
    '--dump-dom',
    'file://' + file
  ], { encoding: 'utf8', timeout: 20000 });
  assert.strictEqual(dumped.status, 0, name + ' Chrome: ' + (dumped.stderr || dumped.stdout));
  const match = dumped.stdout.match(/<pre id="result">([^<]*)<\/pre>/);
  assert.ok(match, name + ' ohne Ergebnis: ' + dumped.stdout.slice(-400));
  const data = JSON.parse(match[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&'));
  assert.deepStrictEqual(data.errors, [], name + ' ' + data.errors.join('\n'));
  return data;
}

const normal = runCase('normal', fullCss, assets);
assert.strictEqual(normal.buzzerFallback, null, 'Normalfall lässt den Buzzer unverändert');
assert.ok(normal.buzzerText.includes('BUZZ'), 'Normalfall behält BUZZ');
assert.strictEqual(normal.yesFallback, null, 'Normalfall lässt den Haken unverändert');
assert.strictEqual(normal.noFallback, null, 'Normalfall lässt das X unverändert');
assert.strictEqual(normal.ringFallback, null, 'Normalfall lässt den Timer-Ring unverändert');
assert.strictEqual(normal.focusKept, true, 'Prüfung darf den Fokus nicht nehmen');
assert.strictEqual(normal.buzzHits, 1);
assert.strictEqual(normal.yesHits, 1);
assert.strictEqual(normal.noHits, 1);

const broken = runCase('broken-css', brokenCss, assets);
assert.strictEqual(broken.buzzerFallback, 'buzzer', 'Verworfenes CSS zeigt den Buzzer-Fallback');
assert.strictEqual(broken.buzzerText, 'Buzzer');
assert.strictEqual(broken.buzzerAction, 'buzz');
assert.ok(broken.buzzerBox.width >= 96 && broken.buzzerBox.height >= 96, 'Fallback-Buzzer behält die Größe');
assert.ok(broken.buzzerInline && broken.buzzerInline.includes('background'), 'Fallback-Aussehen steht inline');
assert.strictEqual(broken.yesFallback, 'yes');
assert.strictEqual(broken.yesText, '✓');
assert.strictEqual(broken.yesAction, 'judge-yes');
assert.ok(broken.yesBox.width >= 64 && broken.yesBox.height >= 64);
assert.strictEqual(broken.noFallback, 'no');
assert.strictEqual(broken.noText, '✕');
assert.strictEqual(broken.noAction, 'judge-no');
assert.strictEqual(broken.buzzHits, 1, 'Fallback-Buzzer löst dieselbe Aktion aus');
assert.strictEqual(broken.yesHits, 1, 'Fallback-Haken löst dieselbe Aktion aus');
assert.strictEqual(broken.noHits, 1, 'Fallback-X löst dieselbe Aktion aus');
assert.strictEqual(broken.focusKept, true);

const hidden = runCase('hidden', fullCss + '\n.buzzer,.mark,.timer-ring{display:none !important;opacity:0;visibility:hidden;width:0;height:0;}', assets);
assert.strictEqual(hidden.buzzerFallback, 'buzzer', 'Unsichtbarer Buzzer bekommt den Fallback');
assert.strictEqual(hidden.buzzerText, 'Buzzer');
assert.ok(hidden.buzzerBox.width >= 96 && hidden.buzzerBox.height >= 96);
assert.strictEqual(hidden.yesFallback, 'yes');
assert.strictEqual(hidden.yesText, '✓');
assert.strictEqual(hidden.noFallback, 'no');
assert.strictEqual(hidden.noText, '✕');
assert.strictEqual(hidden.buzzHits, 1);
assert.strictEqual(hidden.yesHits, 1);
assert.strictEqual(hidden.noHits, 1);

const missing = runCase('missing', fullCss, `
  <section class="stage">
    <div class="round-head"><p class="round-label">Runde 1</p></div>
  </section>
  <div class="marks">
    <button type="button" class="mark good" data-action="judge-yes" aria-label="Richtig"></button>
    <button type="button" class="mark bad" data-action="judge-no" aria-label="Falsch"></button>
  </div>`);
assert.strictEqual(missing.buzzerFallback, 'buzzer', 'Fehlender Buzzer wird eingesetzt');
assert.strictEqual(missing.buzzerText, 'Buzzer');
assert.strictEqual(missing.buzzerAction, 'buzz');
assert.strictEqual(missing.yesFallback, 'yes', 'Haken ohne SVG bekommt den Fallback');
assert.strictEqual(missing.yesText, '✓');
assert.strictEqual(missing.noFallback, 'no');
assert.strictEqual(missing.noText, '✕');
assert.strictEqual(missing.buzzHits, 1);

const ringOnly = runCase('ring-hidden', fullCss + '\n.timer-ring{display:none !important;width:0;height:0;}', assets);
assert.strictEqual(ringOnly.buzzerFallback, null, 'Sichtbarer Buzzer bleibt, wenn nur der Ring fehlt');
assert.strictEqual(ringOnly.ringFallback, 'ring', 'Unsichtbarer Timer-Ring bekommt einen sichtbaren Ersatz');
assert.ok(ringOnly.ringBox.width >= 48 && ringOnly.ringBox.height >= 48);
assert.strictEqual(ringOnly.buzzHits, 1);

console.log('fallback ok');
