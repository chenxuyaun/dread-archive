import { root, crumb } from "./dom.js";
import { esc, showToast } from "./markup.js";

let stationLabModule = null;
let stationLabRun = null;
let stationLabReturn = null;
let stationLabRequest = 0;
let stationLabHistory = [];
const stationLabKeys = {ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',a:'left',s:'down',d:'right',e:'use',q:'quiet',' ':'wait'};
const stationLabLabels = {G:'门控开关',R:'广播开关',D:'卷帘门',T:'检修道',E:'出口',B:'广播喇叭'};
const stationLabSymbols = {G:'门',R:'讯',D:'闸',T:'道',E:'出',B:'声'};
const stationLabTerrain = {'#':'wall','~':'water',G:'panel',R:'panel',D:'gate',T:'water',E:'exit',B:'speaker'};
const stationLabModes = {patrol:'巡逻',listen:'循声查看',chase:'追踪目击点'};

export async function startStationLab(back) {
  const request = ++stationLabRequest;
  try { stationLabModule ||= await import("/station-lab.mjs"); }
  catch { showToast("行动实验加载失败，请重试。"); return; }
  if (request !== stationLabRequest || document.body.dataset.currentView !== "play") return;
  stationLabReturn = back;
  stationLabRun = stationLabModule.stationStart();
  stationLabHistory = [];
  document.body.dataset.currentView = "station-lab";
  root.dataset.currentView = "station-lab";
  crumb.textContent = "行动实验 · 末班车后";
  root.innerHTML = `<article class="station-lab">
    <header class="station-lab-title">
      <div><p>《末班车后》 / 行动实验 01</p><h1>停电站厅</h1><span>从出口撤离。你每行动一次，巡查者也走一步。</span></div>
      <button class="plain-button" type="button" data-station-ui="back">返回原试玩</button>
    </header>
    <div class="station-lab-meter">
      <span>备用电源 <b id="station-power"></b></span><span>巡查者 <b id="station-guard"></b></span><span>行动 <b id="station-turn"></b></span>
    </div>
    <div class="station-map-wrap">
      <div class="station-map-top"><span>地下一层平面图</span><span>西区 / 东区</span></div>
      <div id="station-map" class="station-map" role="img" aria-label="可移动的站厅地图" tabindex="0"></div>
      <div class="station-map-legend"><span><i>●</i> 你</span><span><i>◆</i> 巡查者</span><span>斜纹：视线</span><span>冷光：声音范围</span></div>
    </div>
    <p id="station-state" class="station-state" role="status" aria-live="polite"></p>
    <div class="station-controls">
      <div class="station-dpad" aria-label="走动">
        <button type="button" data-station-ui="up" aria-label="向上">↑</button><button type="button" data-station-ui="left" aria-label="向左">←</button>
        <button type="button" data-station-ui="down" aria-label="向下">↓</button><button type="button" data-station-ui="right" aria-label="向右">→</button>
      </div>
      <div class="station-tools">
        <button type="button" class="button-primary" data-station-ui="use" hidden>接通电源</button>
        <button type="button" class="plain-button" data-station-ui="quiet" aria-pressed="false">静步</button>
        <button type="button" class="plain-button" data-station-ui="wait">原地等</button>
        <button type="button" class="plain-button" data-station-ui="reset" hidden>重新试一条路</button>
      </div>
    </div>
    <details class="station-lab-help"><summary>地图标记与键位</summary><p>走到「门」或「讯」所在格才可接电；「闸」是卷帘门，「道」是有遮挡的积水道，「出」是出口。「声」标出喇叭。一个电源只能选一路。</p><p>方向键或 WASD 走动，可点方向键或相邻地砖；E 接电、Q 静步、空格等待。</p></details>
    <details class="station-lab-help"><summary>行动记录</summary><ol id="station-log"></ol></details>
  </article>`;
  root.onclick=(event)=>{
    const action=event.target.closest("[data-station-ui]")?.dataset.stationUi;
    if (action) return stationLabAction(action);
    const step=event.target.closest("[data-station-dir]")?.dataset.stationDir;
    if (step) stationLabAction(step);
  };
  stationLabPaint();
  root.querySelector("#station-map")?.focus({preventScroll:true});
}
function stationLabPaint() {
  const s=stationLabRun, m=stationLabModule, width=m.STATION_MAP[0].length;
  const sight=new Set(m.stationVision(s)), sound=new Set(m.stationSoundCells(s));
  const adjacent=new Map(Object.entries(m.STATION_DIR).filter(([,d])=>Math.abs(d)!==1||Math.floor((s.player+d)/width)===Math.floor(s.player/width)).map(([k,d])=>[s.player+d,k]));
  const board=root.querySelector("#station-map");
  board.style.setProperty("--station-cols",width);
  board.dataset.power=s.power||"off";
  board.innerHTML=m.STATION_MAP.flatMap((row,y)=>[...row].map((t,x)=>{
    const i=y*width+x, step=adjacent.get(i);
    return `<span class="st-cell st-${stationLabTerrain[t]||"floor"}${sight.has(i)?" st-visible":""}${sound.has(i)?" st-audible":""}" data-x="${x}" data-y="${y}" ${step&&!s.result&&t!=='#'?`data-station-dir="${step}"`:""} ${stationLabLabels[t]?`title="${stationLabLabels[t]}"`:""} aria-hidden="true">
      ${stationLabSymbols[t]?`<b class="st-mark">${stationLabSymbols[t]}</b>`:""}
      ${i===s.player?'<i class="st-player" title="你"></i>':""}${i===s.guard?'<i class="st-guard" title="巡查者"></i>':""}
    </span>`;
  })).join("");
  const action=m.stationSwitch(s);
  const use=root.querySelector('[data-station-ui="use"]');
  use.hidden=!action;
  if (action) use.textContent=action==="gate"?"给卷帘门供电":"接通广播";
  for (const control of root.querySelectorAll(".station-dpad button,[data-station-ui='wait'],[data-station-ui='quiet']")) control.disabled=!!s.result;
  const quiet=root.querySelector('[data-station-ui="quiet"]');
  quiet.setAttribute("aria-pressed",String(s.quiet));
  quiet.textContent=s.quiet?"静步 · 开":"静步";
  root.querySelector('[data-station-ui="reset"]').hidden=!s.result;
  root.querySelector("#station-power").textContent=s.power==="gate"?"卷帘门":s.power==="radio"?(s.radio?`广播剩 ${s.radio} 步`:"广播已耗尽"):"待分配";
  root.querySelector("#station-guard").textContent=stationLabModes[s.mode];
  root.querySelector("#station-turn").textContent=s.tick;
  const hint=s.notice || (action ? (action==="gate"?"供电能抬起卷帘门，但会有声响。":"广播能把巡查者引向喇叭，不能打开卷帘门。") : s.wave ? s.wave.label+(s.heard?" · 被巡查者听见":"") : "");
  const status=root.querySelector("#station-state");
  status.dataset.result=s.result||"";
  status.textContent=s.result?(s.result==="escaped"?"已撤离：":"被发现：")+hint:hint || "继续移动，留意巡查者的视线。";
  root.querySelector("#station-log").innerHTML=stationLabHistory.map(line=>`<li>${esc(line)}</li>`).join("");
}
function stationLabAction(action) {
  if (document.body.dataset.currentView !== "station-lab" || !stationLabRun) return;
  if (action==="back") {const back=stationLabReturn; stationLabRun=null; stationLabReturn=null; back?.();return;}
  if (action==="reset") {stationLabRun=stationLabModule.stationStart();stationLabHistory=[];stationLabPaint();root.querySelector("#station-map")?.focus({preventScroll:true});return;}
  const before=stationLabRun, m=stationLabModule;
  const next=action==="quiet"?m.stationQuiet(before):m.stationStep(before,action);
  if (next===before) {
    if (m.STATION_DIR[action] && !before.result) root.querySelector("#station-state").textContent="这边过不去。";
    return;
  }
  stationLabRun=next;
  if (next.wave || next.notice) {
    const line=[next.wave ? next.wave.label+(next.heard?"（被听见）":"") : "", next.notice].filter(Boolean).join(" · ");
    stationLabHistory=[`第 ${next.tick} 步 · ${line}`,...stationLabHistory].slice(0,12);
  }
  stationLabPaint();
  if (next.result) root.querySelector('[data-station-ui="reset"]')?.focus({preventScroll:true});
}
document.addEventListener("keydown",(event)=>{
  if (document.body.dataset.currentView!=="station-lab" || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key===" "&&event.target?.closest?.("button,summary")) return;
  const action=stationLabKeys[event.key.length===1?event.key.toLowerCase():event.key];
  if (!action) return;
  event.preventDefault();
  stationLabAction(action);
});
