import { root, crumb } from "./dom.js";
import { esc, showToast } from "./markup.js";

let stationLabModule = null;
let stationLabRun = null;
let stationTransferModule = null;
let stationTransferRun = null;
let stationLabTrace = {station:[], transfer:[]};
const stationCheckpointKey = "qilu-station-transfer-v1";
let stationLabReturn = null;
let stationLabRequest = 0;
let stationLabHistory = [];
const stationLabKeys = {ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',w:'up',a:'left',s:'down',d:'right',e:'use',q:'quiet',' ':'wait'};
const stationLabLabels = {N:'北侧楼梯',S:'南侧检修口',C:'警报复位箱',P:'公共闸机',K:'联络台',H:'员工门',X:'公共出口',Y:'员工出口',G:'门控开关',R:'广播开关',D:'卷帘门',T:'检修道',E:'出口',B:'广播喇叭'};
const stationLabSymbols = {N:'北',S:'南',C:'复',P:'公',K:'联',H:'员',X:'出',Y:'出',G:'门',R:'讯',D:'闸',T:'道',E:'出',B:'声'};
const stationLabTerrain = {N:'arrival',S:'arrival',C:'panel',P:'gate',K:'panel',H:'gate',X:'exit',Y:'exit','#':'wall','~':'water',G:'panel',R:'panel',D:'gate',T:'water',E:'exit',B:'speaker'};
const stationLabModes = {patrol:'巡逻',listen:'循声查看',chase:'追踪目击点'};

export async function startStationLab(back) {
  const request = ++stationLabRequest;
  try {
    [stationLabModule,stationTransferModule]=await Promise.all([import("/station-lab.mjs"),import("/station-transfer.mjs")]);
  }
  catch { showToast("行动实验加载失败，请重试。"); return; }
  if (request !== stationLabRequest || document.body.dataset.currentView !== "play") return;
  stationLabReturn = back;
  stationLabRun = stationLabModule.stationStart();
  stationTransferRun = null;
  stationLabTrace = {station:[], transfer:[]};
  stationLabHistory = [];
  try {
    const saved=JSON.parse(localStorage.getItem(stationCheckpointKey)||"null");
    const restored=stationTransferModule.restoreStationCheckpoint(saved);
    if(restored){
      stationLabRun=restored.first;stationTransferRun=restored.second;
      stationLabTrace={station:saved.station,transfer:saved.transfer};
    }
  } catch { /* Private browsing or damaged local checkpoint. */ }
  document.body.dataset.currentView = "station-lab";
  root.dataset.currentView = "station-lab";
  crumb.textContent = "行动实验 · 末班车后";
  root.innerHTML = `<article class="station-lab">
    <header class="station-lab-title">
      <div><p id="station-kicker"></p><h1 id="station-title"></h1><span id="station-objective"></span></div>
      <button class="plain-button" type="button" data-station-ui="back">返回原试玩</button>
    </header>
    <div class="station-lab-meter">
      <span><span id="station-meter-a"></span> <b id="station-power"></b></span><span><span id="station-meter-b"></span> <b id="station-guard"></b></span><span>行动 <b id="station-turn"></b></span>
    </div>
    <div class="station-map-wrap">
      <div class="station-map-top"><span id="station-map-caption"></span><span>西区 / 东区</span></div>
      <div id="station-map" class="station-map" role="img" aria-label="可移动的站厅地图" tabindex="0"></div>
      <div class="station-map-legend" id="station-legend"></div>
    </div>
    <p id="station-carry" class="station-carry" hidden></p>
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
        <button type="button" class="button-primary" data-station-ui="continue" hidden>进入接应站</button>
        <button type="button" class="plain-button" data-station-ui="reset" hidden>重新试一条路</button>
      </div>
    </div>
    <details class="station-lab-help"><summary>地图标记与键位</summary><p id="station-help-map"></p><p>方向键或 WASD 走动，也可点相邻地砖。E 在当前地砖互动；空格等待。</p></details>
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
function stationCheckpointSave() {
  try {
    if (stationLabTrace.station.length+stationLabTrace.transfer.length>stationTransferModule.STATION_TRACE_LIMIT) {
      localStorage.removeItem(stationCheckpointKey);
      return;
    }
    localStorage.setItem(stationCheckpointKey,JSON.stringify({version:stationTransferModule.STATION_CAMPAIGN_VERSION,...stationLabTrace}));
  } catch { /* Saving is optional. */ }
}
function stationLabPaint() {
  const t=stationTransferRun, s=t||stationLabRun, m=stationLabModule;
  const map=t?stationTransferModule.TRANSFER_MAP:m.STATION_MAP, width=map[0].length;
  const sight=new Set(t?[]:m.stationVision(s)), sound=new Set(t?[]:m.stationSoundCells(s));
  const adjacent=new Map(Object.entries(m.STATION_DIR).filter(([,d])=>Math.abs(d)!==1||Math.floor((s.player+d)/width)===Math.floor(s.player/width)).map(([k,d])=>[s.player+d,k]));
  const find=(id)=>root.querySelector("#"+id);
  const word=(id,value)=>{find(id).textContent=value;};
  const board=find("station-map");
  const viewTitle=t?"地面接应站":"停电站厅";
  word("station-title",viewTitle);
  word("station-kicker",t?"《末班车后》 / 02 接应站":"《末班车后》 / 01 站厅");
  word("station-objective",t?"找一个可以通过的出口。上一关的事，已经在这里留下结果。":"从出口撤离。你每行动一次，巡查者也走一步。");
  word("station-map-caption",t?"地面接应站平面图":"地下一层平面图");
  word("station-help-map",t?"「复」是警报复位箱，「联」是值班员联络台。「公」通向公共出口，「员」通向员工出口。":"「门」和「讯」分别给卷帘门和广播供电；「道」是积水检修道，「声」是喇叭。「静步」可以避免踩水声。");
  const carry=find("station-carry");
  carry.hidden=!t;
  if(t)carry.textContent=`上关留下：${t.arrival==="north"?"从北侧楼梯抵达":"从南侧检修口抵达"} · ${t.signal?"应急广播已发出":t.alarm?"卷帘门触发联动警报":"未发广播，未触发警报"}`;
  find("station-legend").innerHTML=t?'<span><i>●</i> 你</span><span>＋ 值班员</span><span>绿：可通行</span>':'<span><i>●</i> 你</span><span><i>◆</i> 巡查者</span><span>斜纹：视线</span><span>冷光：声音范围</span>';
  board.style.setProperty("--station-cols",width);
  board.dataset.power=t?"off":s.power||"off";
  board.dataset.level=t?"transfer":"station";
  board.setAttribute("aria-label",viewTitle+"地图");
  board.innerHTML=map.flatMap((row,y)=>[...row].map((cell,x)=>{
    const i=y*width+x, step=adjacent.get(i);
    const open=t&&((cell==="P"&&t.publicOpen)||(cell==="H"&&t.staffOpen)||(cell==="X"&&t.usedGate==="public")||(cell==="Y"&&t.usedGate==="staff"));
    return `<span class="st-cell st-${stationLabTerrain[cell]||"floor"}${sight.has(i)?" st-visible":""}${sound.has(i)?" st-audible":""}" data-x="${x}" data-y="${y}" ${t&&"PHXY".includes(cell)?`data-open="${!!open}"`:""} ${step&&!s.result&&cell!=='#'?`data-station-dir="${step}"`:""} ${stationLabLabels[cell]?`title="${stationLabLabels[cell]}"`:""} aria-hidden="true">
      ${stationLabSymbols[cell]?`<b class="st-mark">${stationLabSymbols[cell]}</b>`:""}
      ${i===s.player?'<i class="st-player" title="你"></i>':""}${!t&&i===s.guard?'<i class="st-guard" title="巡查者"></i>':""}
      ${t&&i===t.npc?`<i class="st-rescuer${i===s.player?" st-overlap":""}" title="值班员">＋</i>`:""}
    </span>`;
  })).join("");
  const action=t?stationTransferModule.transferInteraction(t):m.stationSwitch(s);
  const use=root.querySelector('[data-station-ui="use"]');
  use.hidden=!action;
  if(action)use.textContent={gate:"给卷帘门供电",radio:"接通广播",reset:"复位警报",escort:"请值班员带路"}[action];
  for (const control of root.querySelectorAll(".station-dpad button,[data-station-ui='wait'],[data-station-ui='quiet']")) control.disabled=!!s.result;
  const quiet=root.querySelector('[data-station-ui="quiet"]');
  quiet.hidden=!!t;
  quiet.setAttribute("aria-pressed",String(!t&&s.quiet));
  quiet.textContent=s.quiet?"静步 · 开":"静步";
  root.querySelector('[data-station-ui="continue"]').hidden=!!t||s.result!=="escaped";
  const reset=root.querySelector('[data-station-ui="reset"]');
  reset.hidden=!s.result;
  reset.textContent=t?"从第一关再来":"重新试一条路";
  word("station-meter-a",t?"公共闸机":"备用电源");
  word("station-meter-b",t?"值班员":"巡查者");
  word("station-power",t?(t.publicOpen?"已开":"警报锁定"):s.power==="gate"?"卷帘门":s.power==="radio"?(s.radio?`广播剩 ${s.radio} 步`:"广播已耗尽"):"待分配");
  word("station-guard",t?({waiting:"等你联系",leading:"正在带路",opened:"已打开员工门",absent:"未到场"}[t.npcMood]):stationLabModes[s.mode]);
  word("station-turn",s.tick);
  const hint=s.notice || ({gate:"供电能抬起卷帘门，但会有声响。",radio:"广播能引开巡查者，不能打开卷帘门。",reset:"这是联动警报的手动复位箱。",escort:"值班员在等你，可以领你走员工通道。"}[action]) || (s.wave?s.wave.label+(s.heard?" · 被巡查者听见":""):"");
  const status=find("station-state");
  status.dataset.result=s.result||"";
  const success=s.result==="escaped"?(t?"全程撤离：":"已通过站厅："):"被发现：";
  status.textContent=s.result?success+hint:hint || (t?"继续找出口。":"继续移动，留意巡查者的视线。");
  find("station-log").innerHTML=stationLabHistory.map(line=>`<li>${esc(line)}</li>`).join("");
}
function stationLabAction(action) {
  if (document.body.dataset.currentView !== "station-lab" || !stationLabRun) return;
  if(action==="back"){const back=stationLabReturn;stationLabRun=null;stationTransferRun=null;stationLabReturn=null;back?.();return;}
  if(action==="continue"){
    if(stationTransferRun)return;
    stationTransferRun=stationTransferModule.transferStart(stationLabRun);
    if(!stationTransferRun)return;
    stationLabHistory=[];stationCheckpointSave();stationLabPaint();root.querySelector("#station-map")?.focus({preventScroll:true});return;
  }
  if(action==="reset"){
    stationLabRun=stationLabModule.stationStart();stationTransferRun=null;stationLabTrace={station:[],transfer:[]};stationLabHistory=[];
    try{localStorage.removeItem(stationCheckpointKey);}catch{}
    stationLabPaint();root.querySelector("#station-map")?.focus({preventScroll:true});return;
  }
  const t=stationTransferRun,before=t||stationLabRun,m=stationLabModule;
  const next=t?stationTransferModule.transferStep(t,action):action==="quiet"?m.stationQuiet(before):m.stationStep(before,action);
  if(next===before){
    if(m.STATION_DIR[action]&&!before.result)root.querySelector("#station-state").textContent="这边过不去。";
    return;
  }
  if(t){stationTransferRun=next;stationLabTrace.transfer.push(action);stationCheckpointSave();}
  else{stationLabRun=next;stationLabTrace.station.push(action);}
  if(next.wave||next.notice){
    const line=[next.wave?next.wave.label+(next.heard?"（被听见）":""):"",next.notice].filter(Boolean).join(" · ");
    stationLabHistory=[`第 ${next.tick} 步 · ${line}`,...stationLabHistory].slice(0,12);
  }
  stationLabPaint();
  if(next.result)root.querySelector(next.result==="escaped"&&!t?'[data-station-ui="continue"]':'[data-station-ui="reset"]')?.focus({preventScroll:true});
}
document.addEventListener("keydown",(event)=>{
  if (document.body.dataset.currentView!=="station-lab" || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key===" "&&event.target?.closest?.("button,summary")) return;
  const action=stationLabKeys[event.key.length===1?event.key.toLowerCase():event.key];
  if (!action) return;
  event.preventDefault();
  stationLabAction(action);
});
