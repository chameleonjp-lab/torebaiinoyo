const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const html=readFileSync(require('node:path').resolve(__dirname,'../index.html'),'utf8');
const take=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const code=[
  take('const STICK_COUNT =','const MIN_ARRIVAL_MS =')+'const MIN_ARRIVAL_MS=300, MAX_ARRIVAL_MS=450;',
  take('const state = {','function showScreen('),
  take('function clamp(','function readStored('),
  take('let lastCountedPlay','function tickFall('),
  take('function retireGame()','function countEvaluations()'),
  take('function returnHome()','function bindEvents()'),
  'globalThis.inspect={state,startGame,restartGame,retireGame,returnHome}'].join('\n');
const noop=()=>{},events={},starts=[],elements={classList:{add:noop,remove:noop},style:{}};
let now=0, frames=0, id=0;
const timers=new Map();
const on=(event,fn)=>(events[event]??=[]).push(fn);
const fire=event=>events[event]?.forEach(fn=>fn());
const world={
  document:{hidden:false,addEventListener:on},performance:{now:()=>now},addEventListener:on,
  setTimeout:(fn,delay)=>{timers.set(++id,{fn,delay});return id},clearTimeout:key=>timers.delete(key),
  requestAnimationFrame:()=>++frames,cancelAnimationFrame:noop,
  els:{playerNameInput:{value:'Pilot'},countdown:elements},normalizePlayName:n=>n,saveName:noop,
  makeStickConfigs:()=>Array.from({length:8},()=>({element:elements})),renderSticks:noop,resetStickClasses:noop,
  getStageMetricsForStick:()=>({targetOffset:20,lineCenterY:240}),updateHud:noop,setJudgeText:noop,tr:k=>k,
  showScreen:s=>world.inspect.state.screen=s,renderResult:noop,updateBestInfo:noop,loadResultRanking:noop,
  loadSavedName:noop,playStarts:{record:()=>starts.push({now,hidden:world.document.hidden})}
};
world.window=world;
runInNewContext(code,world);
const {state,startGame,restartGame,retireGame,returnHome}=world.inspect;
function next(){
  assert.equal(timers.size,1);const [[key,{fn,delay}]]=timers;timers.delete(key);now+=delay;fn();
}
function hide(value){world.document.hidden=value;fire('visibilitychange')}
function between(){for(let i=0;i<5;i++)next();assert.equal(state.phase,'between')}
startGame();startGame();between();
const [queued]=timers.values();
now+=100;hide(true);fire('pagehide');now+=5000;queued.fn();
assert.equal(starts.length,0,'first stick recorded while hidden');
assert.equal(frames,0);assert.equal(state.phase,'between');assert.equal(state.startedAt,0);
hide(false);assert.equal(timers.size,0);fire('pageshow');fire('pageshow');hide(false);
assert.equal([...timers.values()][0].delay,queued.delay-100);
queued.fn();assert.equal(starts.length,0);next();
assert.deepEqual(starts,[{now,hidden:false}]);assert.equal(frames,1);assert.equal(state.startedAt,now);
retireGame();restartGame();next();
const [middle]=timers.values();now+=230;hide(true);now+=10000;hide(false);hide(false);
assert.equal([...timers.values()][0].delay,490);middle.fn();assert.equal(elements.textContent,'3');
next();assert.equal(elements.textContent,'2');hide(true);retireGame();hide(false);
assert.equal(timers.size,0);restartGame();between();hide(true);returnHome();hide(false);
assert.equal(timers.size,0);assert.equal(starts.length,1);startGame();between();next();
assert.equal(starts.length,2);assert.equal(frames,2);
console.log('PASS: delayed first stick, countdown remaining time, stale callbacks, home, retire and replay');
