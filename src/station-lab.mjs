/* Deterministic, step-based station sandbox. No model, timers or production save writes. */
export const STATION_MAP = Object.freeze([
  '##############',
  '#......#..B..#',
  '#..G...D.....#',
  '#..##..#...#.#',
  '#.P....#....E#',
  '#......#..##.#',
  '#..R~~~T~~~..#',
  '#......#.....#',
  '##############',
]);
const W = STATION_MAP[0].length;
const pt = (x, y) => y * W + x;
const tile = (i) => STATION_MAP[Math.floor(i / W)]?.[i % W] ?? '#';
const dist = (a,b) => Math.abs(a%W-b%W)+Math.abs(Math.floor(a/W)-Math.floor(b/W));
export const STATION_DIR = Object.freeze({ up: -W, down: W, left: -1, right: 1 });
const patrol = [pt(9,3),pt(9,4),pt(9,5),pt(8,5),pt(8,4),pt(8,3)];
const speaker = pt(10,1), gate = pt(7,2), tunnel = pt(7,6);
function traversable(i, power) {
  return tile(i) !== '#' && (tile(i) !== 'D' || power === 'gate');
}
function near(i, power) {
  return Object.values(STATION_DIR).map(d=>i+d).filter(n=>dist(i,n)===1&&traversable(n,power));
}
function walk(from, power) {
  const seen = new Map([[from, {steps:0,first:from}]]);
  const queue=[from];
  for (let i=0;i<queue.length;i++) {
    const x=queue[i], prev=seen.get(x);
    for (const n of near(x,power)) if (!seen.has(n)) {
      seen.set(n,{steps:prev.steps+1,first:x===from?n:prev.first});queue.push(n);
    }
  }
  return seen;
}
export function stationVision(state) {
  const out=[];
  for (const delta of Object.values(STATION_DIR)) {
    for (let i=1;i<=3;i++) {
      const p=state.guard+delta*i;
      if (dist(p,p-delta)!==1 || !traversable(p,state.power)) break;
      if (!'~T'.includes(tile(p))) out.push(p);
    }
  }
  return out;
}
export function stationStart() {
  return {player:pt(2,4), guard:patrol[0], patrol:0, tick:0, mode:'patrol', target:null, memory:0, power:null, radio:0, crossed:null, quiet:false, result:null, heard:false, wave:null, notice:'备用电源只够一路。去找卷帘门或广播的开关。'};
}
export function stationSwitch(state) {
  const power = tile(state.player)==='G'?'gate':tile(state.player)==='R'?'radio':null;
  return !state.power && !state.result ? power : null;
}
export function stationStep(old, cmd) {
  if (old.result || !(cmd==='use'||cmd==='wait'||Object.hasOwn(STATION_DIR,cmd))) return old;
  const s={...old,tick:old.tick+1,notice:'',wave:null,heard:false};
  const pulse=(at,radius,label)=>{s.wave={at,radius,label};};
  if (cmd==='use') {
    const circuit=stationSwitch(s);
    if (!circuit) return old;
    s.power=circuit;
    if (circuit==='gate') {
      pulse(gate,9,'卷帘门响');
      s.notice='卷帘门抬起。响声沿通道传了出去。';
    } else {
      s.radio=12;
      s.notice='广播开始反复播放。积水区昏暗，慢走不容易被发现。';
    }
  } else if (cmd!=='wait') {
    const n=s.player+STATION_DIR[cmd];
    if (!near(s.player,s.power).includes(n)) return old;
    s.player=n;
    if (old.player%W===6 && n%W===7) s.crossed=n===gate?'gate':'tunnel';
    if ('~T'.includes(tile(n)) && !s.quiet) pulse(n,4,'踩水声');
  }
  // Local noises take precedence on the step when they happen; repeated broadcasts are not omnipotent.
  if (s.radio>0) {
    if (!s.wave && (s.radio%3===0)) pulse(speaker,11,'广播声');
    if (!--s.radio) s.notice ||= '广播电量耗尽。它开始重新巡逻。';
  }
  if (s.player===s.guard) return {...s,result:'caught',notice:'你迎面撞上了巡查者。'};
  if (tile(s.player)==='E') return {...s,result:'escaped',notice:s.crossed==='gate'?'你从供电后的卷帘门穿过了站厅。':'你沿昏暗的检修道绕出了站厅。'};
  const routes=walk(s.guard,s.power);
  const hasSight=stationVision(s).includes(s.player);
  const hasSound=!!s.wave && (routes.get(s.wave.at)?.steps??Infinity)<=s.wave.radius;
  s.heard=hasSound;
  if (hasSight) {s.mode='chase';s.target=s.player;s.memory=3;s.notice||='它看见了你。拐角和昏暗积水可以挡住视线。';}
  else if (hasSound) {s.mode='listen';s.target=s.wave.at;s.memory=s.wave.label==='广播声'?3:2;s.notice||='它改变方向，正在循声查看。';}
  else if (s.memory>0) {s.memory--;}
  else {s.target=null;s.mode='patrol';}
  if (s.target===null) {
    if (s.guard===patrol[s.patrol]) s.patrol=(s.patrol+1)%patrol.length;
    s.target=patrol[s.patrol];
  }
  // At a sound source it pauses until the memory clears. A new sight/sound can redirect it.
  const heading=routes.get(s.target)?.first;
  if (heading!==undefined) s.guard=heading;
  if (s.guard===s.player) return {...s,result:'caught',notice:'巡查者到了你站的地方。换条路，或把它引开。'};
  return s;
}
export function stationQuiet(state) {
  return state.result ? state : {...state,quiet:!state.quiet,notice:state.quiet?'恢复普通步伐。踩水时会有声音。':'切换静步。穿过积水不会发出踩水声。'};
}
export function stationSoundCells(state) {
  if (!state.wave) return [];
  return [...walk(state.wave.at,state.power)].filter(([,p])=>p.steps<=state.wave.radius).map(([i])=>i);
}
