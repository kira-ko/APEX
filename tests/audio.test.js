import { createAudioManager } from "../game/js/core/audio.js";
import { audio } from "../game/js/core/audio.js";
import { createEngineer } from "../game/js/systems/engineer.js";
import { renderEngineer } from "../game/js/screens/engineer.js";
let passed = 0, failed = 0;
const results = document.querySelector("#results");
function test(name, fn) {
    try { fn(); passed++; } catch (error) {
        failed++;
        const row = document.createElement("p");
        row.textContent = name + " " + error.stack;
        results.append(row);
    }
}
function assert(value) { if (!value) throw Error("Assertion failed"); }
function setup() {
    const data = new Map(), nodes = [], timers = new Map();
    let next = 0;
    const scheduler = { setInterval(fn) { timers.set(++next, fn); return next; }, clearInterval(id) { timers.delete(id); } };
    const storage = () => ({ getItem: key => data.get(key) ?? null, setItem: (key,value) => data.set(key,value) });
    const mediaFactory = source => {
        const node = { source, volume: 0, paused: true, playCount: 0,
            play() { this.paused = false; this.playCount++; return Promise.resolve(); },
            pause() { this.paused = true; } };
        nodes.push(node); return node;
    };
    const manager = createAudioManager({ storage, mediaFactory, scheduler,
        tracks: { menu:{music:"manage"}, hq:{music:"manage"}, garage:{music:"manage"},
            race:{music:"race"}, results:{music:"manage"} } });
    return { manager, data, nodes, storage, tick() { for (const fn of [...timers.values()]) fn(); } };
}
test("New volume and existing preferences remain independent", () => {
    const {manager, data, storage} = setup();
    assert(manager.settings.music === 0.225 && manager.settings.effects === 0.5);
    data.set("apex.audio", JSON.stringify({music:0.35,effects:0.7}));
    const restored = createAudioManager({storage});
    assert(restored.settings.music === 0.35 && restored.settings.effects === 0.7);
});
test("Radio indicator follows its channel, including replacement and silence", () => {
    const {manager} = setup(); const one={}, two={};
    const first=document.createElement("div"), second=document.createElement("div");
    manager.openRadio(one, first); assert(first.classList.contains("radio-active"));
    manager.openRadio(two, second); assert(!first.classList.contains("radio-active") && second.classList.contains("radio-active"));
    manager.closeRadio(one); assert(second.classList.contains("radio-active"));
    manager.silenceRadio(); assert(!second.classList.contains("radio-active"));
});
test("Web Audio changes music and effect gains independently", () => {
    const nodes=[], gains=[], timers=[];
    const context={currentTime:0,destination:{},resume:()=>Promise.resolve(),
        createMediaElementSource:()=>({connect(){}}),createGain(){const gain={value:0,cancelScheduledValues(){},setTargetAtTime(v){this.value=v}}; gains.push(gain);return {gain,connect(){}}}};
    const manager=createAudioManager({storage:()=>({getItem:()=>null,setItem(){}}),contextFactory:()=>context,
        requiresGain:true, tracks:{menu:{music:"manage"}}, scheduler:{setInterval(fn){timers.push(fn);return 1},clearInterval(){}},
        mediaFactory:()=>{const node={volume:1,play(){return Promise.resolve()},pause(){}}; nodes.push(node);return node}});
    manager.transition("menu");manager.unlock();for(let i=0;i<8;i++)timers.at(-1)();
    assert(gains[0].value===0.225 && nodes[0].volume===1);
    manager.update({music:0.1,effects:0.8});for(let i=0;i<8;i++)timers.at(-1)();
    assert(Math.abs(gains[0].value-0.1)<1e-8 && manager.play("pit"));
    assert(Math.abs(gains[1].value-0.44)<1e-8 && nodes[1].volume===1);
    manager.update({music:0.2});for(let i=0;i<8;i++)timers.at(-1)();
    assert(gains.length===2 && Math.abs(gains[1].value-0.44)<1e-8);
});
test("iOS without a gain graph mutes playback without overwriting preferences", () => {
    const {storage,data}=setup();
    data.set("apex.audio",JSON.stringify({music:0.7}));
    const manager=createAudioManager({storage,requiresGain:true,contextFactory:()=>null,tracks:{menu:{music:"manage"}},
        mediaFactory:()=>({volume:1,play(){return Promise.resolve()},pause(){}})});
    manager.transition("menu");manager.unlock();
    assert(!manager.volumeControlAvailable && manager.settings.music===0.7 && JSON.parse(data.get("apex.audio")).music===0.7);
});
test("Playback starts after user gesture and same track is reused", () => {
    const {manager,nodes,tick}=setup();
    manager.transition("menu"); assert(nodes.length===0); manager.unlock();
    for(let i=0;i<8;i++)tick();
    assert(nodes.length===1 && nodes[0].source==="manage" && nodes[0].volume===0.225);
    manager.transition("hq"); manager.transition("garage");
    assert(nodes.length===1 && nodes[0].playCount===1);
    manager.transition("race"); for(let i=0;i<8;i++)tick();
    assert(nodes.length===2 && nodes[0].paused && !nodes[1].paused);
    manager.transition("results");for(let i=0;i<8;i++)tick();
    assert(nodes.length===2 && nodes[1].paused && !nodes[0].paused);
});
test("Effects do not stack and switches persist", () => {
    const {manager,nodes,data,storage}=setup(); manager.unlock();
    assert(manager.play("pass") && !manager.play("pass") && nodes.length===1);
    nodes[0].onended(); assert(manager.play("pass"));
    manager.update({effectsEnabled:false,musicEnabled:false,music:0.2,effects:0.7});
    assert(nodes[1].paused && !manager.play("pass") && !data.has("apex.save"));
    const restored=createAudioManager({storage});
    assert(!restored.settings.effectsEnabled && !restored.settings.musicEnabled && restored.settings.music===0.2);
});
test("Radio opens once, closes on interaction, ducks only during signals", () => {
    const {manager,nodes,tick}=setup(); manager.transition("hq");manager.unlock();
    for(let i=0;i<8;i++)tick();
    const owner={};manager.openRadio(owner);manager.openRadio(owner);
    assert(nodes.length===2 && nodes[1].source.endsWith("sfx-radio-start.mp3"));
    for(let i=0;i<8;i++)tick();assert(nodes[0].volume<0.225);
    nodes[1].onended();for(let i=0;i<8;i++)tick();assert(nodes[0].volume===0.225);
    manager.closeRadio(owner);assert(nodes.length===3 && nodes[2].source.endsWith("sfx-radio-finish.mp3"));
    manager.closeRadio(owner);assert(nodes.length===3);
});
test("Visibility, missing files and blocked autoplay are safe", () => {
    const {manager,nodes}=setup();manager.transition("hq");manager.unlock();manager.visibility(true);
    assert(nodes[0].paused);manager.visibility(false);assert(!nodes[0].paused);
    nodes[0].onerror();assert(nodes[0].paused);
    const broken=createAudioManager({storage:()=>{throw Error("denied")},mediaFactory:()=>{throw Error("missing")}});
    broken.transition("race");broken.unlock();assert(!broken.play("radio"));
});
test("A quick transition reuses a music instance and independent switches apply", () => {
    const {manager,nodes,tick}=setup();
    manager.transition("hq"); manager.unlock();
    manager.transition("race"); manager.transition("hq");
    for(let i=0;i<8;i++)tick();
    assert(nodes.length===2 && !nodes[0].paused && nodes[1].paused);
    manager.update({musicEnabled:false});
    for(let i=0;i<8;i++)tick();
    assert(nodes[0].volume===0 && manager.play("pit"));
    manager.update({effectsEnabled:false, musicEnabled:true});
    for(let i=0;i<8;i++)tick();
    assert(nodes[0].volume===0.225 && !manager.play("pit"));
});
test("Closing before opening signal ends does not overlap radio effects", () => {
    const {manager,nodes}=setup();
    manager.unlock(); const owner={}; manager.openRadio(owner);
    manager.closeRadio(owner);
    assert(nodes.length===2 && nodes[0].paused && !nodes[1].paused);
    manager.openRadio({});
    assert(nodes.length===3 && nodes[1].paused && !nodes[2].paused);
});
test("Radio rendering emits once and history stays silent", () => {
    let event={},sounds=0;const seen=new Set();
    const radio=createEngineer({scenarioId:"test",topics:["brief","transition"],readEvent:()=>event,
        explain:()=>({id:event.id??"brief"})},{get:()=>({seen:[...seen]}),hasSeen:(_,id)=>seen.has(id),
        markSeen:(_,id)=>{if(seen.has(id))return false;seen.add(id);return true}});
    const host=document.createElement("section");document.body.append(host);
    const open=audio.openRadio;audio.openRadio=()=>sounds++;
    try {renderEngineer(host,radio);renderEngineer(host,radio);assert(sounds===1);radio.reopen("brief");
        renderEngineer(host,radio);assert(sounds===1);event={id:"transition"};renderEngineer(host,radio);assert(sounds===2)}
    finally {audio.openRadio=open;host.remove()}
});
document.querySelector("#summary").textContent=`RESULT / ${passed} passed, ${failed} failed`;
