// Run with: node tests/balance074.benchmark.js
// Uses production model, opponent timelines, ranking, setup actions and RNG.
import { TRACKS } from '../game/js/data/tracks.js';
import { DEVELOPMENT_SETTINGS } from '../game/js/data/settings.js';
import { evaluateConfiguration } from '../game/js/optimization/annealing.js';
import { solveBellman } from '../game/js/optimization/bellman.js';
import { simulateLap } from '../game/js/optimization/model.js';
import { createSetupSession, runSetupAction, canRunSetupAction } from '../game/js/systems/setup.js';
import { prepareOpponentTimelines } from '../game/js/systems/opponents.js';
import { getRaceStandings } from '../game/js/systems/race.js';
import { buildStandings, getAward } from '../game/js/systems/championship.js';

const base={p:.6,a:.8,h:.6}, modes=['ATTACK','BALANCED','SAVE'];
const player={name:'APEX',color:'#F47C35'};
const opponents=TRACKS.map(track=>prepareOpponentTimelines(track));
const development=(engine=1,aerodynamics=1,suspension=1)=>({engine,aerodynamics,suspension});
const car=d=>({configuration:{...base},development:d});
const key=c=>[c.p,c.a,c.h].map(x=>Math.round(x*10)).join(':');
const devKey=d=>[d.engine,d.aerodynamics,d.suspension].join('/');
const cost=d=>Object.entries(DEVELOPMENT_SETTINGS).reduce((s,[k,v])=>s+v.prices.slice(0,d[k]-1).reduce((a,b)=>a+b,0),0);
const devs=[];for(let e=1;e<=3;e++)for(let a=1;a<=3;a++)for(let s=1;s<=3;s++){let d=development(e,a,s);if(cost(d)<=14000)devs.push(d)}
const grids=new Map();
for(const d of devs){
 const values={}, machine=car(d);let minimum=Infinity, solutions=[];
 for(let p=0;p<=10;p++)for(let a=0;a<=10;a++)for(let h=0;h<=10;h++){
  const c={p:p/10,a:a/10,h:h/10},v=evaluateConfiguration(c,machine,TRACKS[1]);values[key(c)]=v;
  if(v!==null && v<minimum-1e-8){minimum=v;solutions=[c]}else if(v!==null && Math.abs(v-minimum)<1e-8)solutions.push(c);
 }
 grids.set(devKey(d),{values,minimum,solutions});
 console.error('grid',devKey(d),cost(d),minimum.toFixed(6));
}
function makeRandom(seed){let state=seed>>>0;return ()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)}
function outcome(trackIndex,run){
 const race={lap:run.laps+1,totalTime:run.time,status:run.finished?'FINISHED':'DNF',actionHistory:[],opponents:opponents[trackIndex]};
 const classification=getRaceStandings(race,player).map(({id,position,status,totalTime,completedLaps})=>({id,position,status,totalTime,completedLaps,...getAward(position,status)}));
 return {classification,player:classification.find(x=>x.id==='player')};
}
function optimal(trackIndex,c,d){const t=evaluateConfiguration(c,car(d),TRACKS[trackIndex]);return {time:t,laps:8,finished:Number.isFinite(t)}}
function drive(trackIndex,c,d,style,random){
 const machine={configuration:c,development:d},track=TRACKS[trackIndex];let state={lap:1,fuel:100,tyres:100},time=0;
 for(let i=0;i<track.laps;i++){
  const choices=modes.flatMap(mode=>[false,true].map(pitStop=>({mode,pitStop}))).map(action=>({action,result:simulateLap(state,action,machine,track)})).filter(x=>x.result.valid);
  if(!choices.length)return {time,laps:i,finished:false};let chosen;
  if(style==='random') chosen=choices[Math.floor(random()*choices.length)];
  if(style==='simple') {const preferred=choices.filter(x=>x.action.pitStop===(state.tyres<25));const options=preferred.length?preferred:choices;chosen=options[Math.floor(random()*options.length)]}
  if(style==='balanced') chosen=choices.find(x=>x.action.mode==='BALANCED'&&!x.action.pitStop)??choices.find(x=>x.action.mode==='BALANCED')??null;
  if(style==='greedy') chosen=choices.reduce((a,b)=>a.result.lapTime<=b.result.lapTime?a:b);
  if(!chosen)return {time,laps:i,finished:false};time+=chosen.result.lapTime;state=chosen.result.nextState;
 }
 return {time,laps:8,finished:true};
}
const templates=new Map(devs.map(d=>[devKey(d),createSetupSession(car(d),TRACKS[1],42)]));
function setup(d,seed,policy,random=()=>0){
 const session=structuredClone(templates.get(devKey(d)));session.seed=seed>>>0;session.rngState=seed>>>0;session.cache=grids.get(devKey(d)).values;
 session.experimentalActions=[];
 let index=0;
 while(session.resources>=5){
  let action=policy(index++,session,random);
  if(!canRunSetupAction(session,action))break;
  session.experimentalActions.push(action);
  runSetupAction(session,action);
 }
 return session;
}
const policies={wide:i=>'EXPLORE',local:i=>'REFINE',mixed:i=>i<12?'EXPLORE':'REFINE',
 reheat:(i,s)=>i>0&&i%4===0&&canRunSetupAction(s,'REHEAT')?'REHEAT':'EXPLORE',
 random:(i,s,r)=>{const a=['EXPLORE','REFINE','REHEAT'].filter(x=>canRunSetupAction(s,x));return a[Math.floor(r()*a.length)]}};
const gp1=outcome(0,optimal(0,base,development()));
function title(first,second){const rows=buildStandings(player.name,[first,second]);const p=rows.find(x=>x.id==='player');return {rank:p.rank,points:p.points,shared:rows.filter(x=>x.rank===1).length>1}}
function summarize(first,second,c,d){let t=title(first,second);return {configuration:c,development:d,gp1:first.player.position,gp1Time:first.player.totalTime,gp2:second.player.status==='DNF'?'DNF':second.player.position,gp2Time:second.player.status==='DNF'?null:second.player.totalTime,points:t.points,rank:t.rank,shared:t.shared}}
const d1=development(2,1,2),d2=development(2,2,1), winner=grids.get(devKey(d1)).solutions[0];
const cases={};
for(const [name,d,c,style] of [['A',development(),base,'optimal'],['B',d1,base,'optimal'],['C',d1,setup(d1,42,policies.random,makeRandom(111)).bestConfiguration,'optimal'],['D',d1,winner,'balanced'],['E',d1,winner,'greedy'],['F',d1,winner,'optimal']]){
 const run=style==='optimal'?optimal(1,c,d):drive(1,c,d,style,makeRandom(1));cases[name]=summarize(gp1,outcome(1,run),c,d);
}
const budget=10000+gp1.player.prize+gp1.player.funding;
const allPurchases=devs.filter(d=>cost(d)<=budget).map(d=>({cost:cost(d),...summarize(gp1,outcome(1,optimal(1,base,d)),base,d)}));
const annealing=[];
for(const d of [d1,d2])for(const [name,policy] of Object.entries(policies).filter(([x])=>x!=='random')){
 let wins=0,near=0,min=Infinity,max=0,sum=0;const seed42=setup(d,42,policy);
 for(let seed=1;seed<=100;seed++){const s=setup(d,seed,policy);const standing=title(gp1,outcome(1,{time:s.bestTime,laps:8,finished:true}));if(standing.rank===1)wins++;if(s.bestTime<opponents[1].find(x=>x.id==='aurora').totalTime)near++;min=Math.min(min,s.bestTime);max=Math.max(max,s.bestTime);sum+=s.bestTime}
 annealing.push({development:d,policy:name,seed42:{time:seed42.bestTime,configuration:seed42.bestConfiguration,resources:seed42.resources},wins,near,min,mean:sum/100,max});
}
function chooseDevelopment(budget){return [d1,d2,development(1,2,2),development(2,1,1),development(1,2,1),development(1,1,2),development()].find(d=>cost(d)<=budget)}
const counts={randomRace:{win:0,shared:0,dnf:0},simpleRace:{win:0,shared:0,dnf:0},randomSetup:{win:0,shared:0,dnf:0},both:{win:0,shared:0,dnf:0},randomRaceOptimized:{win:0,shared:0,dnf:0}};
const winningPaths=[];
for(let i=1;i<=10000;i++)for(const type of Object.keys(counts)){
 const rng=makeRandom((i*2654435761+Object.keys(counts).indexOf(type))>>>0);
 const first=type==='randomSetup'?gp1:outcome(0,drive(0,base,development(),type==='simpleRace'?'simple':'random',rng));
 const d=chooseDevelopment(10000+first.player.prize+first.player.funding);
 const session=(type==='randomSetup'||type==='both')?setup(d,42,policies.random,rng):null;
 const c=session?session.bestConfiguration:type==='randomRaceOptimized'?grids.get(devKey(d)).solutions[0]:base;
 const style=type==='randomSetup'?'optimal':type==='simpleRace'?'simple':'random';
 const run=style==='optimal'?{time:grids.get(devKey(d)).values[key(c)],laps:8,finished:true}:drive(1,c,d,style,rng);
 const final=title(first,outcome(1,run));if(final.rank===1){counts[type].win++;if(final.shared)counts[type].shared++}if(!run.finished)counts[type].dnf++;
 if(type==='randomSetup'&&final.rank===1&&winningPaths.length<8&&(!winningPaths.some(x=>x.actions.join()===session.experimentalActions.join()))) winningPaths.push({trial:i,actions:session.experimentalActions,configuration:c,time:session.bestTime});
}
const successful=winningPaths.find(x=>x.time>grids.get(devKey(d1)).minimum+1e-8)??winningPaths[0];
if(successful)for(const [name,style] of [['D','balanced'],['E','greedy'],['F','optimal']]){
 const run=style==='optimal'?optimal(1,successful.configuration,d1):drive(1,successful.configuration,d1,style,makeRandom(1));
 cases[name]=summarize(gp1,outcome(1,run),successful.configuration,d1);
}
const aurora=opponents[1].find(x=>x.id==='aurora').totalTime;
const vortex=opponents[1].find(x=>x.id==='vortex').totalTime;
const randomComparison=[];
for(const d of [d1,d2]){
 let wins=0,wins42=0;
 for(let seed=1;seed<=100;seed++)for(let trial=1;trial<=100;trial++){
  const rng=makeRandom((seed*2654435761+trial)>>>0),s=setup(d,seed,policies.random,rng);
  if(title(gp1,outcome(1,{time:s.bestTime,laps:8,finished:true})).rank===1){wins++;if(seed===42)wins42++}
 }
 randomComparison.push({development:d,wins,trials:10000,seed42Wins:wins42,seed42Trials:100});
}
const nearStrategies=[];
for(const d of [d1,d2]){
 const grid=grids.get(devKey(d));
 for(const [encoded,time] of Object.entries(grid.values)){
  if(time===null||time>=aurora)continue;
  const [p,a,h]=encoded.split(':').map(n=>Number(n)/10),config={p,a,h},machine={configuration:config,development:d};
  const steps=solveBellman({lap:1,fuel:100,tyres:100},machine,TRACKS[1]).strategy;
  let example=null;
  for(let i=0;i<steps.length&&!example;i++)for(const mode of modes)for(const pitStop of [false,true]){
   if(mode===steps[i].action.mode&&pitStop===steps[i].action.pitStop)continue;
   const result=simulateLap(steps[i].stateBefore,{mode,pitStop},machine,TRACKS[1]);
   if(!result.valid)continue;
   const future=solveBellman(result.nextState,machine,TRACKS[1]);
   const total=steps.slice(0,i).reduce((sum,step)=>sum+step.lapTime,0)+result.lapTime+future.minimumTime;
   if(future.feasible&&total>time+1e-8&&title(gp1,outcome(1,{time:total,laps:8,finished:true})).rank===1){example={lap:i+1,action:{mode,pitStop},time:total,loss:total-time};break}
  }
  if(example){nearStrategies.push({development:d,configuration:config,optimum:time,global:Math.abs(time-grid.minimum)<1e-8,...example});break}
 }
}
if(Math.abs(aurora-673.376403)>.001 || Math.abs(vortex-673.505552)>.001) throw Error('GP2 opponent controls failed');
for (const [d, expected] of [[d1,665.279994342617],[d2,666.479994342617]]) {
 const grid=grids.get(devKey(d));
 if(Math.abs(grid.minimum-expected)>.001 || key(grid.solutions[0])!=='8:2:3') throw Error('GP2 grid control failed: '+devKey(d));
}
for (const [d, expected] of [[development(2,1,1),2],[d1,6],[d2,4]]) {
 const count=Object.values(grids.get(devKey(d)).values).filter(time=>time!==null&&time<aurora).length;
 if(count!==expected)throw Error('Competitive grid count failed: '+devKey(d)+' '+count);
}
if(nearStrategies.length!==2 || nearStrategies.some(x=>x.global || x.loss<=0))throw Error('Nonoptimal configuration and strategy control failed');
if(allPurchases.some(x=>x.rank===1))throw Error('Starting configuration won with purchases alone');
if(gp1.player.position!==2 || Math.abs(gp1.player.totalTime-632.181016451)>.001) throw Error('GP1 control failed');
console.log(JSON.stringify({gp1:gp1.player,opponents:opponents.map(x=>x.map(({name,totalTime,status})=>({name,totalTime,status}))),budget,grids:Object.fromEntries([...grids].map(([k,v])=>[k,{minimum:v.minimum,solutions:v.solutions,baseline:v.values[key(base)],fasterThanAurora:Object.entries(v.values).filter(([,time])=>time!==null&&time<aurora).map(([configuration,time])=>({configuration,time}))}])),cases,allPurchases,annealing,randomComparison,nearStrategies,counts,winningPaths},null,2));
