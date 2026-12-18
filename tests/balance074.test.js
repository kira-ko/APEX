import { TRACKS } from '../game/js/data/tracks.js';
import { prepareOpponentTimelines } from '../game/js/systems/opponents.js';
import { createInitialState, gameState } from '../game/js/core/state.js';
import { createRace, executeLap, completeLap, RACE_STATUS } from '../game/js/systems/race.js';
import { startSeasonRace, completeSeasonRace } from '../game/js/systems/season.js';
import { serializeGame, deserializeGame } from '../game/js/core/save.js';
import { setupEvent } from '../game/js/systems/setupRadio.js';
import { setLanguage, t } from '../game/js/core/i18n.js';
let passed=0,failed=0;
function test(name,fn){try{fn();passed++}catch(e){failed++;const p=document.createElement('p');p.textContent=name+': '+e.stack;document.querySelector('#results').append(p)}}
function assert(ok,msg='Assertion failed'){if(!ok)throw Error(msg)}
const near=(a,b)=>assert(Math.abs(a-b)<.00001,`${a} != ${b}`);
test('New rivals use requested profiles and actual model',()=>{
 const field=prepareOpponentTimelines(TRACKS[1]);
 const a=field.find(x=>x.id==='aurora'),v=field.find(x=>x.id==='vortex');
 near(a.totalTime,673.376403);near(v.totalTime,673.505552);
 assert(a.car.configuration.a===.1&&v.car.configuration.a===.25&&v.car.configuration.h===.35);
 assert(a.car.development.engine===2&&v.car.development.suspension===2);
});
function afterGP1(){Object.assign(gameState,createInitialState());let r=startSeasonRace();r.selectedAction={mode:'ATTACK',pitStop:false};while(executeLap(r).valid)completeLap(r);assert(completeSeasonRace(r));gameState.race=null}
test('V.07.3 suspended GP2 without opponent snapshot restores its original opponents',()=>{
 afterGP1();const race=createRace(TRACKS[1],gameState.car,{legacyOpponents:true});race.seasonRound=2;race.status=RACE_STATUS.DECISION;gameState.race=race;
 assert(executeLap(race).valid&&completeLap(race));const old=JSON.stringify(race.opponents);
 const saved=JSON.parse(serializeGame(gameState));delete saved.race.conditions.opponentProfiles;
 const restored=deserializeGame(JSON.stringify(saved));assert(restored.race.status===RACE_STATUS.SUSPENDED&&JSON.stringify(restored.race.opponents)===old);
 near(restored.race.opponents.find(x=>x.id==='aurora').totalTime,667.479994);
});
test('New GP2 snapshots opponents through save and reload',()=>{
 afterGP1();const race=startSeasonRace();assert(executeLap(race).valid&&completeLap(race));const old=JSON.stringify(race.opponents);
 const restored=deserializeGame(serializeGame(gameState));assert(JSON.stringify(restored.race.opponents)===old);near(restored.race.opponents.find(x=>x.id==='aurora').totalTime,673.376403);
});
test('V.07.3 completed GP2 keeps its classification and old opponent times',()=>{
 afterGP1();const race=createRace(TRACKS[1],gameState.car,{legacyOpponents:true});race.seasonRound=2;race.status=RACE_STATUS.DECISION;gameState.race=race;
 while(race.status===RACE_STATUS.DECISION){race.selectedAction={mode:'BALANCED',pitStop:race.lap===5};if(executeLap(race).valid)completeLap(race)}
 assert(completeSeasonRace(race));const saved=JSON.parse(serializeGame(gameState));delete saved.race.conditions.opponentProfiles;delete saved.season.results[1].strategyHistory.conditions.opponentProfiles;
 const old=JSON.stringify(saved.season.results),restored=deserializeGame(JSON.stringify(saved));assert(JSON.stringify(restored.season.results)===old);near(restored.race.opponents.find(x=>x.id==='aurora').totalTime,667.479994);
});
test('Engineer responds to actual stagnation, cooling, improvements and accepted worsening',()=>{
 const base={finalized:false,resources:50,initialTime:100,bestTime:100,iteration:15,temperature:10,history:Array.from({length:15},(_,i)=>({iteration:i+1,newBest:false}))};
 assert(setupEvent(base,{iteration:10,bestTime:100,resources:55,temperature:12},'EXPLORE')==='stagnation');
 assert(setupEvent({...base,temperature:4},{iteration:10,bestTime:100,resources:55,temperature:8},'REFINE')==='coldStagnation');
 assert(setupEvent({...base,bestTime:97},{iteration:10,bestTime:100,resources:55,temperature:12},'EXPLORE')==='promising');
 assert(setupEvent({...base,iteration:1,history:[{iteration:1,accepted:true,delta:2,newBest:false}]},{iteration:0,bestTime:100,resources:55,temperature:12},'EXPLORE')==='acceptedWorse');
 assert(setupEvent({...base,finalized:true},null,null)==='installed');
});
test('All new explanations are localized and interpolate actual improvement',()=>{
 for(const lang of ['ru','en']){setLanguage(lang);for(const key of ['promising','stagnation','coldStagnation','acceptedWorse'])assert(t('setup.radio.'+key)!=='setup.radio.'+key);assert(t('setup.radio.result',{seconds:'2.500'}).includes('2.500'))}
});
document.querySelector('#summary').textContent=`RESULT / ${passed} passed, ${failed} failed`;
