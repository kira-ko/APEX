import { TRACKS } from "../game/js/data/tracks.js";
import { evaluateStrategyAction } from "../game/js/systems/strategy.js";
import { simulateLap } from "../game/js/optimization/model.js";
import { createRace, RACE_STATUS, selectDrivingMode } from "../game/js/systems/race.js";
import { createTrainingSession } from "../game/js/systems/training.js";
import { openStrategyLab } from "../game/js/screens/strategy.js";
import { gpEngineer } from "../game/js/systems/gpEngineer.js";
import { setLanguage, t } from "../game/js/core/i18n.js";
let passed=0, failed=0;
function test(name, fn) { try { fn(); passed++; } catch(e) { failed++; document.querySelector('#results').append(name+': '+e.stack); } }
function assert(ok, message='Assertion failed') { if(!ok) throw Error(message); }
test('Circuit 01 Bellman control', () => {
    const state={lap:4,fuel:55,tyres:37}, car={configuration:{p:.6,a:.8,h:.6},development:{engine:1,aerodynamics:1,suspension:1}};
    const expected=[[74.298,413.888],[79.298,412.888],[85.298,413.888],[93.398,412.988],[98.398,411.988],[104.398,412.988]];
    for (const [i,action] of [false,true].flatMap(pitStop=>['ATTACK','BALANCED','SAVE'].map(mode=>({mode,pitStop}))).entries()) {
        const r=evaluateStrategyAction(state,action,car,TRACKS[0]);
        assert(r.valid && Math.abs(r.lapTime-expected[i][0])<.0005 && Math.abs(r.lapTime+r.remainingTime-expected[i][1])<.0005, JSON.stringify(r));
    }
});
const car={configuration:{p:.6,a:.8,h:.6},development:{engine:1,aerodynamics:1,suspension:1}};
function official() { const race=createRace(TRACKS[0],car); Object.assign(race,{status:RACE_STATUS.DECISION,lap:4,fuel:55,tyres:37}); return race; }
function click(selector) { const el=document.querySelector(selector); assert(el && !el.disabled, 'Unavailable '+selector); el.click(); }
function dialog() { return document.querySelector('#strategy-lab'); }
function cleanup() { dialog()?.remove(); }
for (const language of ['ru','en']) test(language+' official one- and two-lap forecasts are isolated and do not disclose Bellman', () => {
    setLanguage(language); const race=official(), snapshot=JSON.stringify(race);
    const saved=localStorage.getItem('apex.save'); openStrategyLab(race);
    for (const pitStop of [false,true]) for (const mode of ['ATTACK','BALANCED','SAVE']) {
        if(!document.querySelector('#strategy-reset').disabled) click('#strategy-reset');
        document.querySelector('#strategy-pit').checked=pitStop;
        click(`[data-strategy-mode="${mode}"]`);
        const lap=simulateLap({lap:4,fuel:55,tyres:37},{mode,pitStop},car,TRACKS[0]);
        const text=dialog().textContent;
        assert(text.includes(lap.nextState.fuel) && text.includes(lap.nextState.tyres), 'Wrong resources');
        assert(text.includes(lap.lapTime.toLocaleString(language,{minimumFractionDigits:2,maximumFractionDigits:2})), 'Wrong lap time');
        assert(text.includes(t('lab.selectedTime')) && !text.includes(t('lab.minimum')) && !text.includes(t('lab.future')), 'Global continuation leaked');
        click('[data-strategy-mode="SAVE"]');
        const second=simulateLap(lap.nextState,{mode:'SAVE',pitStop:false},car,TRACKS[0]);
        assert(dialog().textContent.includes((lap.lapTime+second.lapTime).toLocaleString(language,{minimumFractionDigits:2,maximumFractionDigits:2})), 'Wrong two-lap total');
        assert(dialog().querySelectorAll('.strategy-history-row').length===2, 'Expected two laps');
        assert([...dialog().querySelectorAll('[data-strategy-mode]')].every(b=>b.disabled), 'Third lap enabled');
        click('#strategy-back'); assert(!dialog().querySelector('[data-strategy-mode]').disabled, 'Back did not permit another candidate');
    }
    assert(JSON.stringify(race)===snapshot && localStorage.getItem('apex.save')===saved, 'Forecast changed official state');
    cleanup();
});
test('Immediately invalid actions report the actual resource failure without global forecast', () => {
    const race=official();race.fuel=0;openStrategyLab(race);click('[data-strategy-mode="ATTACK"]');
    assert(dialog().textContent.includes(t('race.lowFuel')) && !dialog().textContent.includes(t('lab.future')));
    assert(!dialog().querySelector('.strategy-history-row'));cleanup();
});
test('Every second-lap mode and pit choice uses the model and leaves the real choice free', () => {
    const race=official(), snapshot=JSON.stringify(race);openStrategyLab(race);
    const first=simulateLap({lap:4,fuel:55,tyres:37},{mode:'BALANCED',pitStop:false},car,TRACKS[0]);
    for (const pitStop of [false,true]) for(const mode of ['ATTACK','BALANCED','SAVE']) {
        if(!document.querySelector('#strategy-reset').disabled) click('#strategy-reset');
        click('[data-strategy-mode="BALANCED"]');document.querySelector('#strategy-pit').checked=pitStop;
        const second=simulateLap(first.nextState,{mode,pitStop},car,TRACKS[0]);
        click(`[data-strategy-mode="${mode}"]`);
        assert(second.valid && dialog().querySelectorAll('.strategy-history-row').length===2);
        assert(dialog().textContent.includes((first.lapTime+second.lapTime).toLocaleString('en',{minimumFractionDigits:2,maximumFractionDigits:2})));
    }
    assert(JSON.stringify(race)===snapshot);cleanup();
    assert(selectDrivingMode(race,'SAVE') && race.selectedAction.mode==='SAVE');
});
test('Historical official lab retains the full Bellman analysis', () => {
    const race=official();openStrategyLab(race,{mode:'BALANCED',pitStop:false});click('[data-strategy-mode="SAVE"]');
    assert(dialog().textContent.includes(t('lab.minimum')) && dialog().textContent.includes(t('lab.future')));
    click('[data-strategy-mode="SAVE"]'); assert(!dialog().querySelector('[data-strategy-mode]').disabled);cleanup();
});
test('Training keeps comparison and optimal continuation', () => {
    const race=createTrainingSession().race;openStrategyLab(race);
    assert(dialog().querySelector('#check-prediction')); assert(dialog().textContent.includes(t('lab.predict')));cleanup();
});
test('Official radio gives no Bellman ranking for selected actions', () => {
    const race=official(), radio=gpEngineer(race);const blocked=['gpPotential','gpLoss','finishLost'];
    for(const mode of ['ATTACK','BALANCED','SAVE']) for(const pitStop of [false,true]) {
        race.selectedAction={mode,pitStop};const message=radio.current();assert(!message||!blocked.includes(message.id));
    }
});
document.querySelector('#summary').textContent=`RESULT / ${passed} passed, ${failed} failed`;
