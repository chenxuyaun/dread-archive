import {STATION_DIR, stationStart, stationStep, stationQuiet} from './station-lab.mjs';

/* Facts from a completed encounter are the only inputs to this small local campaign. */
export const STATION_CAMPAIGN_VERSION = 1;
export const STATION_TRACE_LIMIT = 512;
export const TRANSFER_MAP = Object.freeze([
  '##############',
  '#N...#......X#',
  '#..C.#..#....#',
  '#....#..#....#',
  '#....P.......#',
  '#..#.#.###...#',
  '#S..K#.......#',
  '#....H......Y#',
  '##############',
]);
const width=TRANSFER_MAP[0].length;
const idx=(x,y)=>y*width+x;
const mark=(i)=>TRANSFER_MAP[Math.floor(i/width)]?.[i%width]??'#';
const desk=idx(4,6), westStaff=idx(4,7), staffGate=idx(5,7);
const gap=(a,b)=>Math.abs(a%width-b%width)+Math.abs(Math.floor(a/width)-Math.floor(b/width));

export function transferStart(first) {
  if(first?.result!=='escaped'||!['gate','tunnel'].includes(first.crossed)||![null,'gate','radio'].includes(first.power))return null;
  if(first.crossed==='gate'&&first.power!=='gate') return null;
  const arrival=first.crossed==='gate'?'north':'south';
  const alarm=first.power==='gate', signal=first.power==='radio';
  return {
    player:arrival==='north'?idx(1,1):idx(1,6), tick:0, arrival, alarm, signal,
    npc:signal?desk:null, npcMood:signal?'waiting':'absent', publicOpen:!alarm,
    staffOpen:false, usedGate:null, result:null, exit:null,
    notice:signal?'值班员听到了上一关的应急广播，正在联络台等你。':alarm?'卷帘门触发的联动警报锁住了公共闸机。值班室没人，先去找复位箱。':'你从检修道出来。无人收到广播，但公共闸机没有上锁。',
  };
}
export function transferInteraction(s) {
  if(s.result)return null;
  if(!s.publicOpen&&mark(s.player)==='C') return 'reset';
  if(s.npcMood==='waiting'&&s.player===desk)return 'escort';
  return null;
}
function transferBlocks(i,s) {
  const t=mark(i);
  return t==='#'||(t==='P'&&!s.publicOpen)||(t==='H'&&!s.staffOpen)
    ||(t==='X'&&s.usedGate!=='public')||(t==='Y'&&s.usedGate!=='staff');
}
export function transferStep(old,cmd) {
  if(!old||old.result||!(cmd==='use'||cmd==='wait'||Object.hasOwn(STATION_DIR,cmd)))return old;
  const s={...old,tick:old.tick+1,notice:''};
  if(cmd==='use') {
    const action=transferInteraction(old);
    if(!action)return old;
    if(action==='reset'){
      s.publicOpen=true;
      s.notice='联动警报已复位。公共闸机打开了。';
    }else{
      s.npcMood='leading';
      s.notice='值班员认出了站厅的应急信号，拿钥匙走向员工通道。';
    }
  }else if(cmd!=='wait'){
    const n=s.player+STATION_DIR[cmd];
    if(gap(n,s.player)!==1||transferBlocks(n,s))return old;
    if(n%width===5){
      const open=n===staffGate?'staff':'public';
      if(s.player%width===4)s.usedGate=open;
      else if(s.player%width===6)s.usedGate=null;
    }
    s.player=n;
    if(mark(n)==='X'||mark(n)==='Y'){
      s.result='escaped';s.exit=mark(n)==='Y'?'staff':'public';
      s.notice=s.exit==='staff'?'值班员接应成功。你从员工通道离开。':'你从公共通道离开，抵达地面。';
    }
  }
  if(old.npcMood==='leading'){
    s.npc=old.npc===desk?westStaff:staffGate;
    if(s.npc===staffGate){
      s.npcMood='opened';s.staffOpen=true;s.notice||='值班员已经把员工门打开。';
    }
  }
  return s;
}
/** Saves contain only validated commands, not mutable world flags. */
export function restoreStationCheckpoint(checkpoint) {
  if(!checkpoint||checkpoint.version!==STATION_CAMPAIGN_VERSION||!Array.isArray(checkpoint.station)||!Array.isArray(checkpoint.transfer)
    ||checkpoint.station.length+checkpoint.transfer.length>STATION_TRACE_LIMIT)return null;
  let first=stationStart(), second;
  for(const cmd of checkpoint.station){
    if(typeof cmd!=='string'||first.result)return null;
    const n=cmd==='quiet'?stationQuiet(first):stationStep(first,cmd);if(n===first)return null;first=n;
  }
  second=transferStart(first);
  if(!second)return null;
  for(const cmd of checkpoint.transfer){
    if(typeof cmd!=='string'||second.result)return null;
    const n=transferStep(second,cmd);if(n===second)return null;second=n;
  }
  return {first,second};
}
