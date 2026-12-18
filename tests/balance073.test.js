import { TRACKS, LEGACY_CIRCUIT_02 } from '../game/js/data/tracks.js';
import { createOpponents, prepareOpponentTimelines } from '../game/js/systems/opponents.js';
import { createTutorialExperiment } from '../game/js/systems/annealingTutorial.js';
import { evaluateConfiguration } from '../game/js/optimization/annealing.js';
import { calculateFuelConsumption } from '../game/js/optimization/model.js';
import { createInitialState, gameState } from '../game/js/core/state.js';
import { serializeGame, deserializeGame } from '../game/js/core/save.js';
import { createSetupSession, runSetupAction, finalizeSetup } from '../game/js/systems/setup.js';
import { startSeasonRace, completeSeasonRace, getSeasonCalendar } from '../game/js/systems/season.js';
import { createRace, executeLap, completeLap, RACE_STATUS } from '../game/js/systems/race.js';
let passed=0, failed=0;
function test(name,fn){try{fn();passed++}catch(e){failed++;const p=document.createElement('p');p.textContent=name+': '+e.stack;document.querySelector('#results').append(p)}}
function assert(ok,msg='Assertion failed'){if(!ok)throw Error(msg)}
const c={p:.6,a:.8,h:.6};
const dev=(engine=1,aerodynamics=1,suspension=1)=>({engine,aerodynamics,suspension});
function near(a,b){assert(Math.abs(a-b)<.001,`${a} != ${b}`)}
test('GP1, training and tutorial conditions are unchanged',()=>{
 assert(JSON.stringify(TRACKS[0])===JSON.stringify({id:'circuit-01',name:'Circuit 01',laps:8,baseLapTime:86,highSpeedRatio:.55,preferredSuspension:.45,tyreWearFactor:1.2}));
 near(evaluateConfiguration(c,{development:dev()},TRACKS[0]),632.181);
 near(createTutorialExperiment().initialTime,662.281);
});
test('Circuit 02, opponent profiles and engine-aware consumption',()=>{
 assert(TRACKS[1].highSpeedRatio===.9&&TRACKS[1].preferredSuspension===.3&&TRACKS[1].laps===8&&TRACKS[1].tyreWearFactor===1.4);
 const next=createOpponents(TRACKS[1],null,true),old=createOpponents(LEGACY_CIRCUIT_02),first=createOpponents(TRACKS[0]);
 for(const id of ['vortex','aurora']){const p=next.find(x=>x.id===id);assert(JSON.stringify(p.car.configuration)===JSON.stringify({p:.8,a:.2,h:.3}));assert(JSON.stringify(p.car.development)===JSON.stringify(dev(2,1,2)));assert(!old.find(x=>x.id===id).car.development)}
 for(const id of ['velocity','forge','nova'])assert(JSON.stringify(first.find(x=>x.id===id).car)===JSON.stringify(next.find(x=>x.id===id).car));
 const opponents=prepareOpponentTimelines(TRACKS[1],null,true);near(opponents.find(x=>x.id==='aurora').totalTime,667.479995);near(opponents.find(x=>x.id==='vortex').totalTime,669.379995);
 for(const o of opponents) for(const entry of o.actionHistory){assert(entry.stateAfter.fuel>=0);assert(calculateFuelConsumption(o.car.configuration,entry.action.mode,o.car.development)>0)}
});
test('Four published GP2 control calculations',()=>{
 for(const [d,baseline,best] of [[dev(2,1,2),673.961,665.280],[dev(2,2,1),676.061,666.480]]){
  near(evaluateConfiguration(c,{development:d},TRACKS[1]),baseline);near(evaluateConfiguration({p:.8,a:.2,h:.3},{development:d},TRACKS[1]),best);
 }
});
test('Several distinct seed-42 setup sequences reach a winning configuration within quota',()=>{
 const sequences=[
  [dev(2,1,2),'R H H E E R R E H E H E R R E H R'],
  [dev(2,1,2),'R R H E E R E H R R E E R R R E H E'],
  [dev(2,2,1),Array(20).fill('E').join(' ')],
  [dev(2,2,1),[...Array(12).fill('E'),...Array(8).fill('R')].join(' ')]
 ];
 for(const [d,sequence] of sequences){
  const session=createSetupSession({configuration:c,development:d},TRACKS[1],42);
  for(const token of sequence.split(' '))assert(runSetupAction(session,{E:'EXPLORE',R:'REFINE',H:'REHEAT'}[token]));
  assert(session.resources>=0&&session.bestTime<667.479995);
 }
});
function afterGP1(){
 Object.assign(gameState,createInitialState());let race=startSeasonRace();race.selectedAction={mode:'ATTACK',pitStop:false};
 while(executeLap(race).valid)completeLap(race);assert(completeSeasonRace(race));gameState.race=null;
}
test('Legacy unfinished setup migrates without refund, RNG reset or car changes',()=>{
 afterGP1();let session=createSetupSession(gameState.car,LEGACY_CIRCUIT_02,42);assert(runSetupAction(session,'EXPLORE'));session.round=2;gameState.setupSession=session;
 const savedCar=JSON.stringify(gameState.car),rng=session.rngState,restored=deserializeGame(serializeGame(gameState));
 assert(restored.setupSession.resources===95&&restored.setupSession.rngState===rng&&restored.setupSession.track.highSpeedRatio===.9);
 assert(JSON.stringify(restored.car)===savedCar);near(restored.setupSession.currentTime,evaluateConfiguration(restored.setupSession.currentConfiguration,restored.car,TRACKS[1]));
});
test('Legacy finalized setup keeps installed configuration and resource balance',()=>{
 afterGP1();const session=createSetupSession(gameState.car,LEGACY_CIRCUIT_02,42);assert(runSetupAction(session,'EXPLORE'));
 const installed=structuredClone(gameState.car);assert(finalizeSetup(session,installed));gameState.car=installed;session.round=2;gameState.setupSession=session;
 const restored=deserializeGame(serializeGame(gameState));
 assert(restored.setupSession.finalized&&restored.setupSession.resources===95&&restored.setupSession.track.highSpeedRatio===.9);
 assert(JSON.stringify(restored.car.configuration)===JSON.stringify(installed.configuration));
});
test('Legacy suspended GP2 retains track and opponent timelines',()=>{
 afterGP1();let race=createRace(LEGACY_CIRCUIT_02,gameState.car);race.seasonRound=2;race.status=RACE_STATUS.DECISION;gameState.race=race;
 assert(executeLap(race).valid&&completeLap(race));const old=JSON.stringify(race.opponents);
 const restored=deserializeGame(serializeGame(gameState));assert(restored.race.status===RACE_STATUS.SUSPENDED&&restored.race.track.highSpeedRatio===.3);
 assert(JSON.stringify(restored.race.opponents)===old);
 const v1=JSON.parse(serializeGame(gameState));delete v1.race.conditions;
 const withoutSnapshot=deserializeGame(JSON.stringify(v1));assert(withoutSnapshot.race.track.highSpeedRatio===.3&&JSON.stringify(withoutSnapshot.race.opponents)===old);
});
test('Legacy completed GP2 classification and times survive loading',()=>{
 afterGP1();let race=createRace(LEGACY_CIRCUIT_02,gameState.car);race.seasonRound=2;race.status=RACE_STATUS.DECISION;gameState.race=race;
 while(race.status===RACE_STATUS.DECISION){race.selectedAction={mode:'BALANCED',pitStop:race.lap===5};if(executeLap(race).valid)completeLap(race)}
 assert(completeSeasonRace(race));const old=JSON.stringify(gameState.season.results), restored=deserializeGame(serializeGame(gameState));
 assert(JSON.stringify(restored.season.results)===old&&restored.race.track.highSpeedRatio===.3);
 assert(getSeasonCalendar()[1].track.highSpeedRatio===.3);
});
document.querySelector('#summary').textContent=`RESULT / ${passed} passed, ${failed} failed`;
