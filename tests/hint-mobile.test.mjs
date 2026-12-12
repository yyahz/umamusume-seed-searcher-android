import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import * as search from '../app/src/main/assets/hint-finder/search.mjs';

const read = name => readFileSync(new URL('../app/src/main/assets/hint-finder/' + name, import.meta.url), 'utf8');

test('the embedded page applies Android touch styles last and uses the local back handler', () => {
  const html = read('index.html');
  const styles = [...html.matchAll(/rel="stylesheet" href="\.\/([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(styles, ['style.css', 'refinement.css', 'desktop.css', 'android.css']);
  for (const style of styles) assert.ok(read(style).length > 0);
  assert.match(html, /<script defer src="\.\/embedded\.js"><\/script>/);
  assert.match(html, /id="filter-fields" hidden/);
});

test('only the toolbox parent can dismiss overlays and it receives no skill text', () => {
  const messages = [];
  const parent = { postMessage(data, origin) { messages.push([data, origin]); } };
  const origin = 'https://game.bilibili.com';
  const window = { addEventListener(name, fn) { this[name] = fn; } };
  const dialog = { open:true, close() { this.open = false; } };
  const options = { hidden:false };
  const input = { value:'紫电', blur() { this.blurred = true; options.hidden = true; } };
  const feedback = {};
  const elements = {'#detail-dialog':dialog, '#skill-input':input, '#skill-options':options, '#skill-feedback':feedback};
  class MutationObserver {
    constructor(fn) { this.fn = fn; }
    observe(node) { node.onChange = this.fn; }
  }
  runInNewContext(read('embedded.js'), { document:{querySelector:sel=>elements[sel]}, window, parent, MutationObserver });
  const back = { source:parent, origin, data:{type:'uma-hints-back'} };
  window.message({...back, origin:'https://example.invalid'});
  window.message({...back, source:{}});
  window.message({...back, data:{type:'other'}});
  assert.equal(dialog.open,true);
  assert.equal(messages.length,0);
  window.message(back);
  assert.equal(dialog.open,false);
  assert.equal(options.hidden,false);
  feedback.onChange();
  assert.ok(!input.blurred);
  window.message(back);
  assert.equal(options.hidden,true);
  assert.deepEqual(messages.map(([data])=>data.open),[true,false]);
  for (const [data,target] of messages) {
    assert.equal(target,origin);
    assert.deepEqual({...data},{type:'uma-hints-overlay', open:data.open});
  }
  input.value = '';
  input.blurred = false;
  feedback.onChange();
  assert.equal(input.blurred,true);
});

test('tapping a suggestion, filtering, and resetting retain separate gold and lower-only previews', async () => {
  const data = JSON.parse(read('data/cn.json'));
  const nodes = new Map();
  function node(sel) {
    if (!nodes.has(sel)) nodes.set(sel, {
      setAttribute(k,v){this[k]=v;}, removeAttribute(k){delete this[k];},
      addEventListener(k,fn){this[k]=fn;}, querySelector:node, querySelectorAll:()=>[],
      replaceChildren(){this.innerHTML='';}
    });
    return nodes.get(sel);
  }
  const document = node('document');
  await runInNewContext(read('app.mjs').replace(/^import[^;]+;/,''), {
    ...search, document, window:node('window'), URLSearchParams, location:{search:''},
    fetch:async()=>({ok:true,json:async()=>data}), history:{replaceState(){}}
  });
  const tap = (sel,dataset={}) => node(sel).click({target:{closest:()=>({dataset})}});
  const input = node('#skill-input');
  input.value = '紫电';
  input.input();
  const add = node('#skill-options').innerHTML.match(/data-add="(\d+)"/)[1];
  tap('#skill-options',{add});
  assert.equal(input.value,'');
  assert.equal(node('#skill-options').hidden,true);
  assert.match(node('#results').innerHTML,/樱花进王/);
  assert.match(node('#results').innerHTML,/rarity-gold match"[^>]*data-skill="200973"/);
  assert.equal(node('.pagination:not(.lower-pagination)').hidden,true);
  tap('#tier-switch',{resultTier:'lower'});
  assert.match(node('#lower-results').innerHTML,/rarity-normal match"[^>]*data-skill="\d+"[^>]*短距离弯道/);
  assert.doesNotMatch(node('#lower-results').innerHTML,/data-card="30184"/);
  tap('#type-filters',{type:'耐力'});
  assert.equal(node('#filter-count').textContent,1);
  tap('#reset-filters');
  assert.equal(node('#filter-count').hidden,true);
  assert.equal(node('#direct-section').hidden,true);
  assert.match(node('#lower-description').textContent,/不能获取上位金技能「紫电圆刃」/);
  tap('#tier-switch',{resultTier:'gold'});
  assert.match(node('#results').innerHTML,/樱花进王/);
});
