import {readFile, writeFile, unlink} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';

// PC owns shared data. Android owns content.js, mobile-ui.js, styles and back handling.
const root = new URL('../', import.meta.url);
const source = new URL('../../browser-extension/', import.meta.url);
const target = 'app/src/main/assets/hint-finder/';
const common = ['page-bridge.js', 'ranking.js', 'gold-skill-map.js', 'traditional-name-map.js', 'factor-recognizer.js', 'request-guard.js'];
const assets = ['app.mjs', 'search.mjs', 'style.css', 'refinement.css', 'desktop.css', 'assets/facets.svg', 'assets/favicon.svg', 'assets/horseshoes.svg', 'data/cn.json'];
const tests = ['candidate-search.test.cjs', 'guide-tables.test.cjs', 'factor-recognizer.test.cjs', 'ranking.test.cjs', 'request-guard.test.cjs', 'gold-skill-map.test.cjs', 'traditional-name-map.test.cjs', 'hint-finder.test.mjs', 'hint-performance.test.mjs'];
const updates = new Map();
const sourceHashes = {};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
for (const [from, to] of [
  ['scripts/build-guide-scopes.mjs', 'scripts/build-guide-scopes.mjs'],
  ...common.map(file => [file, file]),
  ...tests.map(file => ['tests/' + file, 'tests/' + file]),
  ...assets.map(file => ['hint-finder/' + file, target + file]),
  ['hint-finder/index.html', target + 'index.html']
]) {
  const bytes = await readFile(new URL(from, source));
  sourceHashes[from] = hash(bytes);
  if (from === 'tests/candidate-search.test.cjs') {
    // The desktop harness assumes the sidebar DOM. Android tests its own shell separately.
    const text = bytes.toString();
    const start = text.indexOf('const source = fs.readFileSync(');
    const end = text.indexOf('test("page bridge aborts');
    if (start < 0 || end <= start) throw new Error('Review PC search test boundaries');
    updates.set(to, Buffer.from(text.slice(0, start) + text.slice(end)));
    continue;
  }
  updates.set(to, (from.startsWith('tests/') || from === 'scripts/build-guide-scopes.mjs')
    ? Buffer.from(bytes.toString().replaceAll('../hint-finder/', '../app/src/main/assets/hint-finder/'))
    : bytes);
}

const data = JSON.parse(updates.get(target + 'data/cn.json'));
const previous = JSON.parse(await readFile(new URL(target + 'data/cn.json', root)));
if (data.meta?.server !== 'cn' || !Array.isArray(data.cards) || !Array.isArray(data.skills)
    || data.cards.length !== data.meta.cards || data.skills.length !== data.meta.skills) throw new Error('Invalid PC catalog');
const cardIds = new Set(data.cards.map(card => card.id));
const skillIds = new Set(data.skills.map(skill => skill.id));
if (cardIds.size !== data.cards.length || skillIds.size !== data.skills.length
    || data.cards.some(card => [...card.training, ...card.event].some(id => !skillIds.has(id)))) throw new Error('Invalid catalog identities');
const cutoff = Date.parse(data.meta.availableThrough + 'T23:59:59+08:00');
if (!Number.isFinite(cutoff) || data.cards.some(card => card.source === 'bwiki'
    && (!Number.isFinite(Date.parse(card.availableAt)) || Date.parse(card.availableAt) > cutoff))) throw new Error('Unreleased card in PC catalog');
const retained = new Map(data.cards.map(card => [card.id, card]));
if (previous.cards.filter(card => card.source !== 'bwiki').some(card => JSON.stringify(card) !== JSON.stringify(retained.get(card.id)))) throw new Error('Archived cards changed; review required');

const app = updates.get(target + 'app.mjs').toString();
let html = updates.get(target + 'index.html').toString();
const sharedStyle = '<link rel="stylesheet" href="./desktop.css">';
if (!app.includes("$('#skill-search-button').addEventListener('click'")
    || !app.includes("$('#skill-options').addEventListener('mousedown'")
    || !app.includes('function updateTierView(sections)') || !app.includes('meta.availableThrough')
    || !html.includes(sharedStyle) || !html.includes('src="./embedded.js"')
    || !html.includes('id="filter-fields" hidden') || !html.includes('id="tier-switch"')) throw new Error('PC integration changed; review Android adaptation');
// The shared embedded layout is responsive. Keep native touch styles last.
html = html.replace(sharedStyle, sharedStyle + '\n  <link rel="stylesheet" href="./android.css">');
updates.set(target + 'index.html', Buffer.from(html));
// Track the inspected upstream bytes separately from retained mobile presentation files.
const retainedUiHashes = {};
if (process.argv.includes('--keep-ui')) {
  for (const file of [...assets, 'index.html'].filter(name => /\.(css|html|svg)$/.test(name))) {
    const local = await readFile(new URL(target + file, root));
    retainedUiHashes[file] = hash(local);
    updates.delete(target + file);
  }
}
const revision = execFileSync('git', ['rev-parse', 'HEAD'], {cwd: fileURLToPath(source), encoding: 'utf8'}).trim();
const manifest = JSON.parse(await readFile(new URL('manifest.json', source)));
updates.set(target + 'PROVENANCE.json', Buffer.from(JSON.stringify({
  source: 'yyahz/umamusume-seed-optimizer', revision, pcVersion: manifest.version,
  adaptation: 'Android touch styles follow the shared embedded layout; fixed-origin messaging and mobile shell remain local; test imports use Android assets',
  dataSnapshot: data.meta.snapshotAt, availableThrough: data.meta.availableThrough,
  cards: data.cards.length, skills: data.skills.length, sourceHashes,
  ...(Object.keys(retainedUiHashes).length ? { retainedUiHashes } : {})
}, null, 2) + '\n'));

// Validate before writing; restore exact prior bytes if a write fails.
const originals = new Map(await Promise.all([...updates.keys()].map(async file => {
  try { return [file, await readFile(new URL(file, root))]; }
  catch (error) { if (error.code === 'ENOENT') return [file, null]; throw error; }
})));
try {
  for (const [file, bytes] of updates) {
    if (!originals.get(file) || !bytes.equals(originals.get(file))) await writeFile(new URL(file, root), bytes);
  }
} catch (error) {
  await Promise.all([...originals].map(([file, bytes]) => bytes
    ? writeFile(new URL(file, root), bytes)
    : unlink(new URL(file, root)).catch(error => { if (error.code !== 'ENOENT') throw error; })));
  throw error;
}
console.log(`Synced PC ${manifest.version}: ${data.cards.length} cards / ${data.skills.length} skills; Android shell preserved.`);
