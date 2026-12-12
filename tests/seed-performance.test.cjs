const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const ranking = require("../ranking.js");

// Exercise the Android script with local API responses and count writes to each
// part of the view. No account, WebView or timer delays are needed.
const source = fs.readFileSync(path.join(__dirname, "../content.js"), "utf8");
const speed = { type: 1, num: 1, name: "速度", tier: 1, colorId: "blue" };
function mobileFixture() {
  const events = [], controls = [], results = [], copied = [], timers = new Map(), scrollSnapshots = [];
  const node = () => ({
    addEventListener(name, callback) { this[name] = callback; },
    querySelectorAll: () => [], classList: { toggle() {} }, setAttribute() {}, removeAttribute() {},
    focus() {}, scrollIntoView() {}, scrollTop: 0
  });
  const nodes = Object.fromEntries(["launcher","body","panel","scrim","close","status","search-button",
    "force-refresh","role-search","role-catalog-shell","bulk-factor-input","recognize-factor-text",
    "reset-factors","undo-factor-import"].map(id => [id, node()]));
  const rarity = { ...node(), dataset: { roleRarity: "3" } };
  const rerun = node();
  const shadow = {
    ...node(), getElementById: id => nodes[id],
    querySelectorAll: selector => selector === "[data-role-rarity]" ? [rarity] : [],
    querySelector: selector => selector === "[data-results-rerun]" && nodes["results-section"] ? rerun : null,
    dispatchEvent(event) {
      if (event.type === "uma-seed-render-start") scrollSnapshots.push(event.detail.scrollTop);
      if (event.type === "uma-seed-search-status") {
        events.push({ busy: event.detail.busy, status: nodes.status.textContent, hasResults: !!nodes["results-section"] });
      }
    }
  };
  nodes.body.prepend = (...sections) => controls.push(...sections);
  nodes.body.insertAdjacentHTML = (_, markup) => {
    results.push(markup);
    nodes["results-section"] = { remove() { delete nodes["results-section"]; } };
  };
  const host = { style: {}, dataset: { mobileUi: "true" }, attachShadow: () => shadow };
  shadow.host = host;
  const document = {
    documentElement: { appendChild() {} },
    createElement: tag => tag === "div" ? host : {
      set innerHTML(markup) { this.content = { children: [markup] }; }
    }
  };
  const guard = {
    remainingCooldownMs: () => 0,
    clearCache() { this.cleared = true; },
    async request() {
      this.pages++;
      const records = Array.from({length:20}, (_,i) => ({
        role_id:(this.pages - 1) * 20 + i + 1, hero_card:{win_race_count:this.pages * 20 + i}
      }));
      return { value:{code:0,data:{records,has_next_page:true}} };
    },
    pages: 0
  };
  const calls = [];
  const window = {
    ...node(),
    postMessage({ action, requestId }) {
      calls.push(action);
      const data = action === "GET_FACTORS" ? [{factors:[speed]}] : [{card_id:1,name:"特别周"}];
      this.message({source:window,data:{channel:"UMA_SEED_OPTIMIZER_RESPONSE_V1",requestId,ok:true,result:{code:0,data}}});
    }
  };
  const recognizer = {
    builds: 0,
    buildCatalogIndex(factors, { aliases }) { this.builds++; return { factors, aliases }; },
    recognizeFactorText() { return null; }
  };
  const storage = {get:async()=>({}),set() {}};
  const context = {
    document, window, __UMA_SEED_ANDROID_APP__:true, UmaSeedRanking:ranking,
    UmaRequestGuard:{createSearchRequestGuard:()=>guard}, UmaFactorRecognizer:recognizer,
    UmaGoldSkillMap:{extendFactorCatalog:items=>items},
    UmaTraditionalNameMap:{buildAliases:()=>[{alias:"速",target:"速度"}]},
    chrome:{runtime:{getURL:p=>p},storage:{local:storage,session:storage}},
    navigator:{clipboard:{writeText:async text=>copied.push(text)}},
    CustomEvent, setTimeout(fn,ms) { timers.set(fn,ms); return fn; }, clearTimeout(fn) { timers.delete(fn); }
  };
  vm.runInNewContext(source.replace("  initialize();", "  globalThis.api = { state, initialize, setOpen, render };"), context);
  const {state, initialize, setOpen, render} = context.api;
  function open() {
    Object.assign(state,{loadingFactors:false,loadingRoles:false,roles:[{name:"特别周",card_id:1}],factors:[speed],depth:3});
    state.selected.set("1:1",speed);
    setOpen(true);
  }
  return { state, initialize, setOpen, render, open, nodes, events, controls, results, copied, timers,
    guard, recognizer, calls, rarity, rerun, scrollSnapshots };
}

test("native readiness survives parallel initialization and the OCR index is built on first recognition", async () => {
  const { state, initialize, calls, recognizer, setOpen, nodes } = mobileFixture();
  const ready = initialize();
  assert.deepEqual(calls, ["GET_FACTORS", "GET_HERO_CARDS"]);
  await ready;
  assert.match(nodes.status.textContent, /^已读取 /);
  assert.equal(recognizer.builds, 0);
  assert.equal(state.factorSearchAliases.get("速度")[0], "速");
  setOpen(true);
  nodes["bulk-factor-input"].value = "速度";
  nodes["bulk-factor-input"].input();
  assert.equal(nodes["recognize-factor-text"].disabled, false);
  nodes["recognize-factor-text"].click();
  nodes["recognize-factor-text"].click();
  assert.equal(recognizer.builds, 1);
  assert.equal(state.factorIndex.aliases[0].alias, "速");
});

test("role picker builds four cards per page, escapes costumes and resets pagination on query or rarity change", () => {
  const { open, state, render, controls, nodes, rarity } = mobileFixture();
  open();
  state.roles = Array.from({length:9}, (_,i) => ({card_id:i+1,name:"角色"+i,rarity:3}));
  state.roles[0].name = "[追梦<者>]特别周";
  state.selectedRoleIds.add("1");
  render();
  const first = controls.at(-1);
  assert.equal(first.match(/data-role-id=/g).length,4);
  assert.match(first,/class="role-option-name">特别周</);
  assert.match(first,/class="role-costume">追梦&lt;者&gt;</);
  assert.match(first,/data-role-id="1" aria-pressed="true"/);
  assert.match(first,/data-role-page="previous" disabled/);
  const shell = nodes["role-catalog-shell"];
  const next = () => shell.click({ target:{closest:()=>({dataset:{rolePage:"next"}})} });
  next();
  next();
  assert.equal(shell.innerHTML.match(/data-role-id=/g).length,1);
  assert.match(shell.innerHTML,/data-role-page="next" disabled/);
  rarity.click();
  assert.equal(state.rolePage,1);
  next();
  nodes["role-search"].value = "角色";
  nodes["role-search"].input();
  assert.equal(state.rolePage,1);
  nodes["role-search"].value = "追梦";
  nodes["role-search"].input();
  assert.match(shell.innerHTML,/class="mobile-role-pagination"[^>]*hidden/);
});

test("all Android candidates are ranked once, progress skips controls, and the top 80 survive manual reset and undo", async () => {
  const { open, state, nodes, controls, results, events, guard, render, rerun } = mobileFixture();
  open();
  state.forceRefresh = nodes["force-refresh"].checked = true;
  await nodes["search-button"].click();
  assert.equal(guard.cleared,true);
  assert.equal(nodes["force-refresh"].checked,false);
  assert.equal(guard.pages,6);
  assert.equal(events.length,8);
  assert.ok(events.slice(0,-1).every(e=>e.busy && !e.hasResults));
  assert.match(events.at(-2).status,/6\/6 · 已收集 100 位候选/);
  assert.ok(!events.at(-1).busy && events.at(-1).hasResults);
  assert.equal(state.results[0].candidate.role_id,120);
  assert.equal(state.resultTotal,120);
  assert.equal(state.results.length,80);
  assert.equal(rerun.disabled,false);
  assert.equal(controls.length,1);
  assert.equal(results.length,1);
  assert.match(results[0],/data-total-count="120">前 80 \/ 共 120 位/);
  render();
  assert.equal(results.length,1);
  state.colorOrder.reverse();
  render();
  assert.equal(results.length,2);
  nodes["reset-factors"].click();
  assert.equal(state.resultTotal,0);
  assert.equal(nodes["results-section"],undefined);
  const reset = controls.at(-1);
  assert.match(reset,/id="undo-factor-import"[^>]*>撤销本次重置/);
  assert.ok(reset.indexOf('id="recognition-notice"') > reset.indexOf('id="recognize-factor-text"'));
  assert.match(reset,/<\/div>\s*<\/div>\s*<div class="recognition-notice/);
  nodes["undo-factor-import"].click();
  assert.equal(state.resultTotal,120);
  assert.equal(state.results.length,80);
  assert.ok(nodes["results-section"]);
});

test("copy and rerun use a persistent handler and failures end progress without stale cards", async () => {
  const { open, nodes, guard, copied, events } = mobileFixture();
  open();
  await nodes["search-button"].click();
  const label = {};
  const copy = {dataset:{copyId:"123"},querySelector:()=>label};
  await nodes.body.click({target:{closest:q=>q==="[data-copy-id]" && copy}});
  assert.deepEqual(copied,["123"]);
  assert.equal(label.textContent,"已复制");
  guard.request = async () => { throw new Error("offline"); };
  await nodes.body.click({target:{closest:q=>q==="[data-results-rerun]"}});
  assert.equal(nodes.status.className,"status error");
  assert.ok(!events.at(-1).busy && !events.at(-1).hasResults);
  assert.equal(nodes["search-button"].disabled,false);
});

test("cooldown updates both search buttons without rewriting the controls or cards", async () => {
  const { open, nodes, state, timers, guard, controls, results, rerun } = mobileFixture();
  open();
  for (let i=2; i<=15; ++i) state.selected.set("1:"+i,{...speed,num:i});
  let remaining = 0;
  guard.remainingCooldownMs = () => remaining;
  guard.finishSearch = () => { remaining=2_000; };
  await nodes["search-button"].click();
  for (const seconds of [2,1]) {
    assert.equal(nodes["search-button"].textContent,"请稍候 "+seconds+" 秒");
    assert.ok(nodes["search-button"].disabled && rerun.disabled);
    assert.equal(timers.size,1);
    const [[fn,ms]] = timers;
    timers.delete(fn);
    remaining -= ms;
    fn();
  }
  assert.ok(!nodes["search-button"].disabled && !rerun.disabled);
  assert.equal(timers.size,0);
  assert.equal(controls.length,1);
  assert.equal(results.length,1);
});

test("a brief close keeps cards while a five-minute close releases markup and the index, retaining the search", async () => {
  const { open, nodes, state, timers, setOpen, results, scrollSnapshots } = mobileFixture();
  open();
  await nodes["search-button"].click();
  state.factorIndex = {};
  nodes.body.scrollTop = 250;
  setOpen(false);
  setOpen(true);
  assert.equal(timers.size,0);
  assert.equal(results.length,1);
  setOpen(false);
  for (const [fn,ms] of timers) { assert.equal(ms,300_000); fn(); }
  assert.equal(nodes["results-section"],undefined);
  assert.equal(state.factorIndex,null);
  assert.equal(state.selected.size,1);
  assert.equal(state.results.length,80);
  nodes.body.scrollTop = 0;
  setOpen(true);
  assert.equal(nodes.body.scrollTop,250);
  assert.equal(scrollSnapshots.at(-1),250);
  assert.equal(results.length,2);
});
