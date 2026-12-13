const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const html=readFileSync(require('node:path').resolve(__dirname,'../index.html'),'utf8');
const take=(a,b)=>html.slice(html.indexOf(a),html.indexOf(b,html.indexOf(a)));
const code=[
  take('const STICK_COUNT =','const RANKING_LIMIT ='),
  take('const state = {','function showScreen('),
  take('function clamp(','function readStored('),
  take('function getStageMetricsForStick(', 'const slug ='),
  take('let lastCountedPlay','function retireGame()'),
  take('function retireGame()','function countEvaluations()'),
  take('function returnHome()','function bindEvents()'),
  'globalThis.inspect={state,startGame,restartGame,retireGame,returnHome,handleTapArea}'].join('\n');
// Actual countdown, RAF and scoring callbacks, with simulated DOM sizing and hit results.
for (const width of [320,402]) {
const noop=()=>{},events={},starts=[],elements={classList:{add:noop,remove:noop},style:{}};
let now=0, frames=0, id=0;
const timers=new Map();
const on=(event,fn)=>(events[event]??=[]).push(fn);
const fire=event=>events[event]?.forEach(fn=>fn());
const raf=new Map(), scores=[];
const rect=(left,top,width,height)=>({left,top,width,height,right:left+width,bottom:top+height});
let stageH=256,rodH=146,rodX=12,tapTop=400,covered=false,broken=false,invisible=false;
const stage={getBoundingClientRect:()=>rect(0,80,width,stageH),contains:n=>n===stage};
const tapLabel={},tapArea={getBoundingClientRect:()=>rect(10,tapTop,width-20,70),contains:n=>n===tapLabel};
const fixedLine={getBoundingClientRect:()=>rect(0,220,width,8)};
const rod={classList:elements.classList,getBoundingClientRect:()=>rect(rodX,82,12,rodH),
  style:{set transform(v){if(broken)throw Error('transform unavailable')}}};
const world={
  getComputedStyle:el=>({visibility:'visible',opacity:el===rod&&invisible?'0':'1'}),
  innerWidth:width,innerHeight:568,points:String,evaluationText:String,
  getBestScore:()=>undefined,sendScoreOnce:async play=>{scores.push(play);return false},
  document:{hidden:false,addEventListener:on,elementFromPoint:(_,y)=>y<350?stage:covered?null:tapLabel},performance:{now:()=>now},addEventListener:on,
  setTimeout:(fn,delay)=>{timers.set(++id,{fn,delay});return id},clearTimeout:key=>timers.delete(key),
  requestAnimationFrame:fn=>{raf.set(++frames,fn);return frames},cancelAnimationFrame:key=>raf.delete(key),
  els:{stage,fixedLine,tapArea,playerNameInput:{value:'Pilot'},countdown:elements},normalizePlayName:n=>n,saveName:noop,
  makeStickConfigs:()=>Array.from({length:8},()=>({element:rod,targetPct:50})),renderSticks:noop,resetStickClasses:noop,
  updateHud:noop,setJudgeText:noop,tr:k=>k,
  showScreen:s=>world.inspect.state.screen=s,renderResult:noop,updateBestInfo:noop,loadResultRanking:noop,
  loadSavedName:noop,playStarts:{record:()=>starts.push({now,hidden:world.document.hidden})}
};
world.window=world;
runInNewContext(code,world);
const {state,startGame,restartGame,retireGame,returnHome,handleTapArea}=world.inspect;
function frame(ms=16){
  assert.equal(raf.size,1);
  const [[key,cb]]=raf;raf.delete(key);now+=ms;cb(now);
}
function tap(){handleTapArea({preventDefault:noop})}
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
assert.equal(starts.length,0,'booking RAF is not a playable stick');
const [stale]=raf.values(), order=state.order.slice();
tap();assert.equal(state.judgedCount,0);
fire('pagehide');now+=5000;stale(now);assert.equal(raf.size,0);
hide(true);fire('pageshow');assert.equal(raf.size,0);
hide(false);hide(false);stale(now);assert.equal(starts.length,0);
stageH=0;frame();stageH=256;rodH=0;frame();rodH=146;
const originalHit=world.document.elementFromPoint;
for(const [name,view] of [
  ['tap below visible edge',rect(0,0,width,390)],
  ['active lane outside zoom',rect(50,0,width-50,500)],
  ['target mark above zoom',rect(0,170,width,350)]
]){
  world.visualViewport={offsetLeft:view.left,offsetTop:view.top,width:view.width,height:view.height};
  frame(5000);tap();assert.equal(starts.length,0,name);assert.equal(state.judgedCount,0);
}
delete world.visualViewport;
world.document.elementFromPoint=(x,y)=>x<35&&y>=220&&y<228?null:originalHit(x,y);
frame();assert.equal(starts.length,0,'the chosen lane is covered at the catch line');
world.document.elementFromPoint=originalHit;
rodX=width;frame();rodX=width-6;
tapTop=569;frame();tapTop=400;covered=true;frame();covered=false;
invisible=true;frame();invisible=false;
tapArea.disabled=true;frame();tapArea.disabled=false;broken=true;frame();broken=false;
assert.equal(starts.length,0);assert.equal(state.startedAt,0);
tap();assert.equal(state.judgedCount,0);
const [oldFrame]=raf.values();hide(true);now+=5000;hide(false);oldFrame(now);
assert.equal(starts.length,0);
world.visualViewport={offsetLeft:6,offsetTop:100,width:width-6,height:340};
frame();delete world.visualViewport;
assert.deepEqual(starts,[{now,hidden:false}]);assert.equal(state.startedAt,now);
assert.equal(state.activeIndex,order[0]);assert.equal(state.currentY,0);
frame();assert.equal(state.judgedCount,0);tap();tap();assert.equal(state.judgedCount,1);
assert.equal(state.results[0].timedOut,false);
retireGame();restartGame();next();
const [middle]=timers.values();now+=230;hide(true);now+=10000;hide(false);hide(false);
assert.equal([...timers.values()][0].delay,490);middle.fn();assert.equal(elements.textContent,'3');
next();assert.equal(elements.textContent,'2');hide(true);retireGame();hide(false);
assert.equal(timers.size,0);restartGame();between();hide(true);returnHome();hide(false);
assert.equal(timers.size,0);assert.equal(starts.length,1);startGame();between();next();
const [abandoned]=raf.values();retireGame();restartGame();between();next();
abandoned(now);assert.equal(starts.length,1);assert.equal(state.startedAt,0);
world.visualViewport={offsetLeft:0,offsetTop:0,width,height:390};
frame(5000);assert.equal(starts.length,1);assert.equal(state.startedAt,0);
delete world.visualViewport;
frame();assert.equal(starts.length,2);
const play=state.play;
for(let i=0;i<8;i++){
  if(i){next();next()}
  assert.equal(state.activeIndex,state.order[i]);
  if(i===1)frame(5000);else tap();
  assert.equal(state.results[i].timedOut,i===1);
}
next();assert.equal(state.phase,'finished');assert.deepEqual(scores,[play]);
restartGame();between();next();frame();
const zero=state.play;
assert.notEqual(zero,play);assert.equal(starts.length,3,'no tap required');
for(let i=0;i<8;i++){
  if(i){next();next()}
  frame(5000);assert.equal(state.results[i].timedOut,true);
}
next();assert.equal(state.totalScore,0);assert.deepEqual(scores,[play,zero]);
assert.equal(starts.length,3);assert.equal(raf.size,0);assert.equal(timers.size,0);
}
console.log('PASS: first-frame geometry, tap, pause, stale callbacks, home, retire, replay and 8 judgments');
