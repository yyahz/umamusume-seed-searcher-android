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
function mobileFixture({ realGuide = false, realGuard = false } = {}) {
  const events = [], controls = [], results = [], copied = [], timers = new Map(), scrollSnapshots = [];
  const node = () => ({
    addEventListener(name, callback) { this[name] = callback; },
    querySelectorAll: () => [], classList: { toggle() {} }, setAttribute() {}, removeAttribute() {},
    focus() {}, scrollIntoView() {}, scrollTop: 0
  });
  const nodes = Object.fromEntries(["launcher","body","panel","scrim","close","status","search-button",
    "force-refresh","role-search","role-catalog-shell","bulk-factor-input","recognize-factor-text",
    "reset-factors","undo-factor-import","guide-style","use-guide-order","guide-output","import-guide","stage-factor-recognition",
    "apply-pending-recognition","clear-pending-recognition","high-quality","depth","results-stale"].map(id => [id, node()]));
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
  const guard = realGuard ? require("../request-guard.js").createSearchRequestGuard({
    minimumIntervalMs: 0, intervalJitterMs: 0, maximumRetries: 0
  }) : {
    beginBatch() {}, endBatch() {},
    remainingCooldownMs: () => 0,
    clearCache() { this.cleared = true; },
    async request() {
      this.pages++;
      const records = Array.from({length:20}, (_,i) => ({
        role_id:(this.pages - 1) * 20 + i + 1, hero_card:{factors:[{type:1,num:1,total_rarity:3,rarity:1}],win_race_count:this.pages * 20 + i}
      }));
      return { value:{code:0,data:{records,has_next_page:true}} };
    },
    pages: 0
  };
  const calls = [];
  const window = {
    ...node(),
    postMessage({ action, requestId, payload }) {
      calls.push(action);
      if (action === "SEARCH_PAGE" && this.search) return this.search(payload, requestId);
      const data = action === "GET_FACTORS" ? [{factors:[speed]}] : [{card_id:1,name:"特别周"}];
      this.message({source:window,data:{channel:"UMA_SEED_OPTIMIZER_RESPONSE_V1",requestId,ok:true,result:{code:0,data}}});
    }
  };
  const recognizer = realGuide ? require("../factor-recognizer.js") : {
    builds: 0,
    buildCatalogIndex(factors, { aliases }) { this.builds++; return { factors, aliases }; },
    recognizeFactorText() { return null; }
  };
  const saved = {};
  const storage = {get:async()=>saved,set(items) { Object.assign(saved, items); }};
  const context = {
    document, window, __UMA_SEED_ANDROID_APP__:true, UmaSeedRanking:ranking,
    UmaRequestGuard:{createSearchRequestGuard:()=>guard}, UmaFactorRecognizer:recognizer,
    UmaGoldSkillMap:{extendFactorCatalog:items=>items},
    UmaTraditionalNameMap:realGuide ? require("../traditional-name-map.js") : {buildAliases:()=>[{alias:"速",target:"速度"}]},
    chrome:{runtime:{getURL:p=>p},storage:{local:storage,session:storage}},
    navigator:{clipboard:{writeText:async text=>copied.push(text)}},
    AbortController, CustomEvent, setTimeout(fn,ms) { timers.set(fn,ms); return fn; }, clearTimeout(fn) { timers.delete(fn); }
  };
  vm.runInNewContext(source.replace("  initialize();", "  globalThis.api = { state, initialize, setOpen, render };"), context);
  const {state, initialize, setOpen, render} = context.api;
  function open() {
    Object.assign(state,{loadingFactors:false,loadingRoles:false,roles:[{name:"特别周",card_id:1}],factors:[speed],depth:3});
    state.selected.set("1:1",speed);
    setOpen(true);
  }
  return { window, saved, state, initialize, setOpen, render, open, nodes, events, controls, results, copied, timers,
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

test("Android shows live results without rewriting controls and retains the final top 80 through reset and undo", async () => {
  const { open, state, nodes, controls, results, events, guard, render, rerun } = mobileFixture();
  open();
  state.forceRefresh = nodes["force-refresh"].checked = true;
  await nodes["search-button"].click();
  assert.equal(guard.cleared,true);
  assert.equal(nodes["force-refresh"].checked,false);
  assert.equal(guard.pages,6);
  assert.equal(events.length,9);
  assert.ok(events.slice(0,-1).every(e=>e.busy));
  assert.ok(!events[0].hasResults && events[2].hasResults);
  assert.match(events.at(-2).status,/6\/6 · 已收集 100 位候选/);
  assert.ok(!events.at(-1).busy && events.at(-1).hasResults);
  assert.equal(state.results[0].candidate.role_id,120);
  assert.equal(state.resultTotal,120);
  assert.equal(state.results.length,80);
  assert.equal(rerun.disabled,false);
  assert.equal(controls.length,1);
  assert.equal(results.length,2);
  assert.match(results[0],/data-total-count="20">前 10 \/ 共 20 位/);
  assert.match(results[1],/data-total-count="120">前 80 \/ 共 120 位/);
  render();
  assert.equal(results.length,2);
  state.colorOrder.reverse();
  render();
  assert.equal(nodes["results-stale"].hidden,false);
  assert.notDeepEqual([...state.resultContext.colorOrder],state.colorOrder);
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
  assert.equal(results.length,2);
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
  assert.equal(results.length,2);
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
  assert.equal(results.length,3);
});

function guideFixture() {
  const ui = mobileFixture({realGuide:true});
  ui.open();
  ui.state.factors = [speed, ...["位置感","打基础","尾流"].map((name, i) =>
    ({type:4, num:100+i, colorId:"white", name, subtype:"技能"}))];
  ui.paste = text => {
    const input = ui.nodes["bulk-factor-input"];
    input.value = text;
    input.input();
    ui.nodes["recognize-factor-text"].click();
  };
  return ui;
}

test("style switching, staged priorities, direct import and undo keep manual choices", () => {
  const {nodes, state, controls, paste} = guideFixture();
  paste("通用技能：位置感\n领跑必备：打基础\n跟前可选：尾流");
  assert.match(controls.at(-1), /id="guide-style"/);
  assert.deepEqual(state.recognition.resolved.map(i => i.factor.name), ["位置感"]);
  nodes["guide-style"].change({target:{value:"跟前"}});
  assert.deepEqual(state.recognition.resolved.map(i => i.factor.name), ["位置感","尾流"]);
  nodes["guide-style"].change({target:{value:"领跑"}});
  nodes["stage-factor-recognition"].click();
  paste("可选：打基础、尾流；必备：速度6本体2");
  nodes["import-guide"].click();
  assert.equal(state.selected.size,4);
  assert.equal(state.selected.get("4:101").tier,4);
  assert.equal(state.selected.get("4:102").tier,3);
  assert.equal(state.selected.get("1:1").tier,1);
  assert.equal(state.selected.get("1:1").minStars,6);
  nodes["undo-factor-import"].click();
  assert.equal(state.selected.size,1);
  assert.equal(state.selected.get("1:1").minStars,undefined);
});

test("typing invalidates stale imports and automatic preview waits for composition", () => {
  const {nodes, state, timers, controls} = guideFixture();
  const input = nodes["bulk-factor-input"];
  input.value = "必备：位置感";
  input.input({isComposing:true});
  assert.equal(timers.size,0);
  input.compositionend();
  const [[run, delay]] = timers;
  assert.equal(delay,180);
  run();
  assert.match(nodes["guide-output"].innerHTML,/直接导入 1 项/);
  assert.equal(controls.length,1);
  input.value = "推荐：打基础";
  input.input();
  nodes["import-guide"].click();
  assert.equal(state.selected.size,1);
  assert.equal(nodes["guide-output"].innerHTML,"");
});

function searchFixture(respond) {
  const ui = mobileFixture({realGuard:true});
  ui.open();
  const pages = [];
  ui.window.search = (payload, requestId) => {
    pages.push(payload);
    const result = respond(pages.length, ui);
    if (result) ui.window.message({ source:ui.window, data:{
      channel:"UMA_SEED_OPTIMIZER_RESPONSE_V1", requestId, ok:true, result
    }});
  };
  return {...ui,pages,run:()=>ui.nodes["search-button"].click()};
}

function page(id, more = false) {
  return {code:0, data:{has_next_page:more, records:[
    {role_id:id,hero_card:{factors:[{type:1,num:1,total_rarity:3,rarity:1}]}},
    {role_id:"irrelevant",hero_card:{factors:[]}}
  ]}};
}

test("quality mode remembers ordinary depth and keeps one snapshot for an in-flight search", async () => {
  const ui = searchFixture((i,{nodes}) => {
    if (i===1) nodes["high-quality"].change({target:{checked:false}});
    return page(i,true);
  });
  ui.nodes.depth.change({target:{value:"8"}});
  ui.nodes["high-quality"].change({target:{checked:true}});
  assert.match(ui.controls.at(-1),/id="depth" disabled[^]*value="15"[^>]*selected/);
  assert.equal(ui.saved.umaSeedOptimizerPreferencesV1.depth,8);
  assert.equal(ui.saved.umaSeedOptimizerPreferencesV1.highQuality,true);
  await ui.run();
  assert.equal(ui.state.resultContext.depth,15);
  assert.equal(ui.state.resultContext.highQuality,true);
  assert.equal(Math.max(...ui.pages.map(p=>p.pageNum)),15);
  assert.equal(ui.nodes["results-stale"].hidden,false);
  const requests = ui.pages.length;
  await ui.run();
  assert.equal(ui.pages.length,requests);
  assert.equal(ui.state.resultContext.depth,8);
  assert.equal(ui.state.resultTotal,16);
  assert.match(ui.state.status,/复用 16 页缓存/);
  assert.equal(ui.nodes["results-stale"].hidden,true);
});

test("stop aborts the active bridge request and keeps scored hits for a cached rerun", async () => {
  const ui = searchFixture((i,{nodes,rerun}) => {
    if (i===2) {
      assert.equal(rerun.textContent,"停止搜索");
      void nodes.body.click({target:{closest:q=>q==="[data-results-rerun]"}});
      return;
    }
    return page(i);
  });
  await ui.run();
  assert.equal(ui.calls.at(-1),"CANCEL_SEARCH_PAGE");
  assert.equal(ui.state.resultContext.stopped,true);
  assert.equal(ui.state.resultTotal,1);
  assert.equal(ui.rerun.textContent,"重新搜索");
  await ui.run();
  assert.equal(ui.pages.length,3);
  assert.equal(ui.state.resultTotal,2);
  assert.match(ui.state.status,/复用 1 页缓存/);
});

test("partial hits survive risk control, login expiry clears hits and cached pages",async () => {
  for (const code of [-101,-412]) {
    const ui = searchFixture(i=>i===1 ? page(i) : {code,message:"访问过于频繁".repeat(Number(code===-412))});
    await ui.run();
    assert.equal(ui.state.resultContext.partial,true);
    assert.equal(ui.state.statusKind,"error");
    if (code===-101) {
      assert.equal(ui.state.resultTotal,0);
      assert.equal(ui.nodes["results-section"],undefined);
      assert.equal(ui.guard.cacheSize(),0);
    } else {
      assert.equal(ui.state.resultTotal,1);
      assert.match(ui.results.at(-1),/部分结果/);
      assert.ok(ui.guard.remainingCooldownMs()>0);
    }
  }
});

test("required-only scores show threshold gaps and missing factors", async () => {
  const ui = searchFixture(i=>page(i));
  ui.state.selected.set("1:1",{...speed,tier:4,minStars:6,minSelfStars:3});
  ui.state.selected.set("2:31",{name:"英里",type:2,num:31,colorId:"red",tier:4,minStars:2});
  await ui.run();
  const html=ui.results.at(-1);
  assert.match(html,/必需达标率/);
  assert.match(html,/家系差3★ · 本体差2★/);
  assert.match(html,/必需 · 英里[^]*未找到/);
});
