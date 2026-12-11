import {strict as assert} from 'node:assert';
import {stationStart,stationStep,stationQuiet,stationSwitch,stationSoundCells,stationVision,STATION_MAP} from '../src/station-lab.mjs';

const W=STATION_MAP[0].length;
const at=(x,y)=>y*W+x;
const U='up', D='down', R='right', L='left', S='use', Q='quiet';
const gatePath=[U,U,R,S,U,R,R,R,D,R,R,R,R,R,R,D,D];
const radioPath=[R,D,D,S,Q,R,R,R,R,R,U,R,U,R,R,R];
let passed=0;
function test(name,verify){verify();passed++;console.log('  ✓ '+name);}
function replay(trace,state=stationStart()){
  const states=[state];
  for(const cmd of trace){state=cmd===Q?stationQuiet(state):stationStep(state,cmd);states.push(state);}
  return states;
}
test('地图规整，默认闸门不通行',()=>{
  assert(STATION_MAP.every(r=>r.length===W));
  const s={...stationStart(),player:at(6,2)};
  assert.equal(stationStep(s,R),s);
  assert.equal(stationStep(s,S),s);
});
test('同一电源不能给两路设备',()=>{
  const s=replay(gatePath.slice(0,4)).at(-1);
  assert.equal(s.power,'gate');
  assert.equal(stationSwitch({...s,player:at(3,6)}),null);
});
test('有人听得见门响，且会沿真实通路改变方向',()=>{
  const s=replay(gatePath.slice(0,4)).at(-1);
  assert.equal(s.wave.label,'卷帘门响');assert(s.heard);
  assert.equal(s.mode,'listen');
  assert.equal(s.target,at(7,2));
  assert(stationSoundCells(s).includes(s.guard));
});
test('广播源不在玩家身上，能够在关闭闸门的情况下引开巡查者',()=>{
  const s=replay(radioPath.slice(0,4)).at(-1);
  assert.equal(s.power,'radio');
  assert.equal(s.target,at(10,1));assert.notEqual(s.target,s.player);assert(s.heard);
  assert(!stationSoundCells(s).includes(at(7,2)));
});
test('积水会响；静步才不响，且不改变地形',()=>{
  const s={...stationStart(),player:at(3,6)};
  assert.equal(stationStep(s,R).wave.label,'踩水声');
  assert.equal(stationStep(stationQuiet(s),R).wave,null);
  assert(!stationVision({...s,guard:at(4,5)}).includes(at(4,6)));
});
test('广播会过期，等待推进时间而不是暂停敌人',()=>{
  const s=replay([...radioPath.slice(0,4),...Array(12).fill('wait')]).at(-1);
  assert.equal(s.radio,0);
});
test('卷帘门路线能够实际离开，规则可复跑',()=>{
  const s=replay(gatePath).at(-1);assert.equal(s.result,'escaped');assert.equal(s.crossed,'gate');
  assert.deepEqual(replay(gatePath).at(-1),s);
});
test('广播加静步路线能够实际离开，且没有打开卷帘门',()=>{
  const s=replay(radioPath).at(-1);assert.equal(s.result,'escaped');assert.equal(s.crossed,'tunnel');assert.equal(s.power,'radio');
});
test('撞上巡查者会失败，失败局不再推进',()=>{
  const n=stationStep({...stationStart(),player:at(9,2)},D);
  assert.equal(n.result,'caught');
  assert.equal(stationStep(n,L),n);
});
console.log(`\n结果：${passed} 通过 / 0 失败`);
