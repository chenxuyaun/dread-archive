import {strict as assert} from 'node:assert';
import {STATION_MAP, stationQuiet,stationStart,stationStep} from '../src/station-lab.mjs';
import {TRANSFER_MAP,STATION_CAMPAIGN_VERSION,transferStart,transferInteraction,transferStep,restoreStationCheckpoint} from '../src/station-transfer.mjs';
const U='up',D='down',R='right',L='left',S='use',W='wait',Q='quiet';
const mix=(trace)=>trace.reduce((s,c)=>c===Q?stationQuiet(s):stationStep(s,c),stationStart());
const gate=[U,U,R,S,U,R,R,R,D,R,R,R,R,R,R,D,D];
const radio=[R,D,D,S,Q,R,R,R,R,R,U,R,U,R,R,R];
const publicPath=[R,R,D,S,D,D,...Array(9).fill(R),U,U,U];
const staffPath=[R,R,R,S,D,W,...Array(8).fill(R)];
const play=(s,commands)=>commands.reduce(transferStep,s);
const width=TRANSFER_MAP[0].length, xy=(x,y)=>y*width+x;
let pass=0;
function test(name,fn){fn();pass++;console.log('  ✓ '+name);}
test('两关地图宽度一致，未通过第一关不能开第二关',()=>{
  assert(TRANSFER_MAP.every(row=>row.length===STATION_MAP[0].length));
  assert.equal(transferStart(stationStart()),null);
  assert.equal(transferStart({result:'escaped',power:null,crossed:'gate'}),null);
});
test('卷帘门导致北侧抵达、警报锁定且没有值班员',()=>{
  const s=transferStart(mix(gate));assert.equal(s.player,xy(1,1));assert.equal(s.npc,null);assert(!s.publicOpen);
  const before={...s,player:xy(4,4)};assert.equal(transferStep(before,R),before);
});
test('实际复位以后才能走公共出口',()=>{
  const s=transferStart(mix(gate)), panel=play(s,[R,R,D]);
  assert.equal(transferInteraction(panel),'reset');assert(transferStep(panel,S).publicOpen);
  assert.equal(play(s,publicPath).exit,'public');
});
test('广播决定值班员是否到场，入口由真实过道决定',()=>{
  const s=transferStart(mix(radio));assert.equal(s.player,xy(1,6));assert.equal(s.npc,xy(4,6));
  const mixed=transferStart({result:'escaped',power:'gate',crossed:'tunnel'});
  assert.equal(mixed.player,s.player);assert(mixed.alarm&&!mixed.signal&&!mixed.publicOpen);
  const neutral=transferStart({result:'escaped',power:null,crossed:'tunnel'});
  assert(neutral.publicOpen&&!neutral.signal&&!neutral.staffOpen);
});
test('值班员会自己走到员工门；门未开时玩家过不去',()=>{
  const s=transferStart(mix(radio)), before=play(s,[R,R,R,S,D]);
  assert.equal(before.npc,xy(4,7));assert(!before.staffOpen);assert.equal(transferStep(before,R),before);
  const after=transferStep(before,W);
  assert.equal(after.npc,xy(5,7));assert(after.staffOpen);assert.equal(after.npcMood,'opened');
  assert.equal(play(s,staffPath).exit,'staff');
});
test('存档只接受有效的第一关记录，能确定性恢复第二关现场和结局',()=>{
  const version=STATION_CAMPAIGN_VERSION;
  const saved={version,station:radio,transfer:staffPath.slice(0,5)};
  const restored=restoreStationCheckpoint(JSON.parse(JSON.stringify(saved)));
  assert.deepEqual(restored.second,play(transferStart(mix(radio)),saved.transfer));
  assert.equal(play(restored.second,staffPath.slice(5)).exit,'staff');
  assert.equal(restoreStationCheckpoint({...saved,station:[S]}),null);
  assert.equal(restoreStationCheckpoint({...saved,version:2}),null);
  assert.equal(restoreStationCheckpoint({...saved,transfer:[Q]}),null);
  const done=restoreStationCheckpoint({...saved,station:gate,transfer:publicPath});
  assert.equal(done.second.exit,'public');
});
console.log(`\n结果：${pass} 通过 / 0 失败`);
