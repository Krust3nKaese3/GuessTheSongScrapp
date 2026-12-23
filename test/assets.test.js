const assert = require('assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const IMAGE_EXT = /\.(?:png|svg|jpe?g|webp|gif|ico|bmp)$/i;
const SKIP_DIRS = new Set(['.git', 'node_modules', 'test']);

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function stripQueryHash(value) {
  return String(value || '').split('#')[0].split('?')[0].trim();
}

function isSkippedRef(value) {
  const raw = String(value || '').trim();
  if (!raw) return true;
  if (raw.includes('${') || raw.includes('{{')) return true;
  if (/^(?:data:|blob:|https?:|\/\/|mailto:|javascript:|#)/i.test(raw)) return true;
  return false;
}

function collectRefs(text) {
  const refs = [];
  const patterns = [
    /\bsrc\s*=\s*(['"])([^'"]+)\1/gi,
    /\bhref\s*=\s*(['"])([^'"]+)\1/gi,
    /\bposter\s*=\s*(['"])([^'"]+)\1/gi,
    /url\(\s*(['"]?)([^'")]+)\1\s*\)/gi,
    /(['"`])([^'"`]+\.(?:png|svg|jpe?g|webp|gif|ico|bmp))\1/gi
  ];
  for (const re of patterns) {
    let match;
    while ((match = re.exec(text))) {
      refs.push(match[2]);
    }
  }
  return refs;
}

function exactFile(rel) {
  const parts = rel.split('/').filter(Boolean);
  let dir = root;
  for (let i = 0; i < parts.length; i += 1) {
    const names = fs.readdirSync(dir);
    const hit = names.find((name) => name === parts[i]);
    assert.ok(hit, 'Pfad fehlt oder Schreibweise weicht ab: ' + rel);
    dir = path.join(dir, hit);
  }
  assert.ok(fs.statSync(dir).isFile(), 'Keine Datei: ' + rel);
}

const files = walk(root, []);
const imageRefs = new Set();

for (const file of files) {
  if (!/\.(?:html|css|js)$/i.test(file)) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const raw of collectRefs(text)) {
    if (isSkippedRef(raw)) continue;
    const rel = stripQueryHash(raw).replace(/^\.\//, '');
    if (!IMAGE_EXT.test(rel)) continue;
    assert.ok(!rel.startsWith('/') && !rel.includes('..'), 'Bildpfad muss relativ zur Mini-App bleiben: ' + raw);
    imageRefs.add(rel);
    exactFile(rel);
  }
}

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const styles = [...html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map((match) => match[1]);
assert.ok(styles.length >= 1, 'index.html braucht den Stilblock');
for (const css of styles) {
  let bal = 0;
  for (const ch of css) {
    if (ch === '{') bal += 1;
    else if (ch === '}') bal -= 1;
    assert.ok(bal >= 0, 'CSS hat eine schließende Klammer zu viel');
  }
  assert.strictEqual(bal, 0, 'CSS-Klammern in index.html sind nicht ausgeglichen');
}

assert.ok(html.includes('.buzzer {'), 'Buzzer-Stil fehlt');
assert.ok(html.includes('.mark svg {'), 'Haken- und X-Stil fehlt');
assert.ok(html.indexOf('.suggest .icon-btn {') < html.indexOf('.buzzer {'), 'Buzzer-Stil steht nach dem Vorschlagsstil');
assert.ok(/\.suggest \.icon-btn \{[\s\S]*?\}/.test(html), 'Vorschlags-Icon-Stil ist nicht geschlossen');

console.log('assets ok', imageRefs.size);
