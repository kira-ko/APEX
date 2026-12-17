const STORAGE_KEY = "apex.audio";
const defaults = { enabled: true, musicEnabled: true, effectsEnabled: true, music: 0.225, effects: 0.5 };
const root = new URL("../../assets/audio/", import.meta.url);
const file = path => new URL(path, root).href;
const defaultTracks = {
    hq: { music: file("music/music-management.mp3") },
    garage: { music: file("music/music-management.mp3") },
    lab: { music: file("music/music-management.mp3") },
    briefing: { music: file("music/music-management.mp3") },
    results: { music: file("music/music-management.mp3") },
    race: { music: file("music/music-race.mp3") },
    menu: { music: file("music/music-management.mp3") }
};
const effects = {
    radio: ["sfx-radio.mp3", 0.55], radioStart: ["sfx-radio-start.mp3", 0.55],
    radioFinish: ["sfx-radio-finish.mp3", 0.55], start: ["sfx-race-start.mp3", 0.65],
    pass: ["sfx-car-pass.mp3", 0.28], pit: ["sfx-pit-stop.mp3", 0.55],
    prize: ["sfx-coin.mp3", 0.45], click: ["sfx-ui-click.mp3", 0.22],
    upgrade: ["sfx-upgrade.mp3", 0.55]
};
const themes = { menu: "menu", hq: "hq", guidedHQ: "hq", garage: "garage", season: "hq",
    setup: "lab", annealingTutorial: "lab", preRace: "briefing", preseason: "briefing",
    training: "briefing", race: "race", results: "results" };

export function createAudioManager({ storage = () => localStorage, tracks = defaultTracks,
    mediaFactory = src => new Audio(src), scheduler = globalThis,
    contextFactory = () => { const Context = globalThis.AudioContext || globalThis.webkitAudioContext; return Context ? new Context() : null; },
    requiresGain = /iPad|iPhone|iPod/.test(globalThis.navigator?.userAgent ?? "") || (globalThis.navigator?.platform === "MacIntel" && globalThis.navigator?.maxTouchPoints > 1) } = {}) {
    let settings = { ...defaults }, unlocked = false, location = null, current = null, fade = null, duck = false;
    let radio = null, radioElement = null, significant = false;
    const pool = new Map(), active = new Map();
    const channels = new WeakMap();
    let context = null, gainUnavailable = false;
    function unavailable() {
        if (!requiresGain || gainUnavailable) return;
        gainUnavailable = true;
        globalThis.document?.dispatchEvent(new Event("apex-audio-unavailable"));
    }
    function connect(media) {
        if (channels.has(media)) return channels.get(media);
        try {
            if (!context) throw Error("Web Audio unavailable");
            const source = context.createMediaElementSource(media);
            const gain = context.createGain();
            gain.gain.value = 0;
            source.connect(gain); gain.connect(context.destination);
            media.volume = 1;
            const channel = { gain, value: 0 };
            channels.set(media, channel); return channel;
        } catch {
            unavailable();
            channels.set(media, null); return null;
        }
    }
    function setVolume(media, value) {
        value = Math.max(0, Math.min(1, value));
        const channel = connect(media);
        if (channel) {
            channel.value = value;
            const param = channel.gain.gain;
            param.cancelScheduledValues(context.currentTime);
            param.setTargetAtTime(value, context.currentTime, 0.025);
        } else if (gainUnavailable) { media.muted = true; }
        else media.volume = value;
    }
    function getVolume(media) { return channels.get(media)?.value ?? media.volume; }
    function resumeContext() { try { context?.resume()?.catch(() => {}); } catch {} }
    try {
        const saved = JSON.parse(storage().getItem(STORAGE_KEY));
        for (const key of ["enabled", "musicEnabled", "effectsEnabled"]) if (typeof saved?.[key] === "boolean") settings[key] = saved[key];
        for (const key of ["music", "effects"]) if (Number.isFinite(saved?.[key])) settings[key] = Math.max(0, Math.min(1, saved[key]));
    } catch {}
    const musicVolume = () => settings.enabled && settings.musicEnabled ? settings.music * (duck ? 0.45 : 1) : 0;
    function musicFor(source) {
        if (!pool.has(source)) {
            const media = mediaFactory(source);
            media.loop = true;
            setVolume(media, 0);
            media.onerror = () => { media.pause(); if (current === media) current = null; };
            pool.set(source, media);
        }
        return pool.get(source);
    }
    function playMedia(media) {
        try { const promise = media.play(); promise?.catch(() => {}); } catch {}
    }
    function fadeTo(target) {
        if (fade) scheduler.clearInterval(fade);
        const snapshot = [...pool.values()].map(media => [media, getVolume(media)]);
        let step = 0;
        fade = scheduler.setInterval(() => {
            step++;
            for (const [media, initial] of snapshot) {
                try { setVolume(media, initial + ((media === target ? musicVolume() : 0) - initial) * step / 8); } catch {}
                if (step === 8 && media !== target) media.pause();
            }
            if (step >= 8) { scheduler.clearInterval(fade); fade = null; }
        }, 40);
    }
    function transition(screen) {
        const next = themes[screen] ?? screen;
        location = next;
        const source = tracks[next]?.music;
        if (!unlocked || !source) { if (unlocked && current) { current = null; fadeTo(null); } return; }
        try {
            const nextMedia = musicFor(source);
            if (nextMedia === current) return;
            current = nextMedia;
            if (settings.enabled && settings.musicEnabled) playMedia(nextMedia);
            fadeTo(nextMedia);
        } catch { current = null; }
    }
    function update(values) {
        for (const key of ["enabled", "musicEnabled", "effectsEnabled"]) if (typeof values[key] === "boolean") settings[key] = values[key];
        for (const key of ["music", "effects"]) if (Number.isFinite(values[key])) settings[key] = Math.max(0, Math.min(1, values[key]));
        try { storage().setItem(STORAGE_KEY, JSON.stringify(settings)); } catch {}
        if (!settings.enabled || !settings.effectsEnabled || settings.effects === 0) {
            for (const sound of active.values()) sound.pause();
            active.clear(); duck = false;
        } else for (const [event, sound] of active) setVolume(sound, settings.effects * effects[event][1]);
        if (current && unlocked && settings.enabled && settings.musicEnabled) playMedia(current);
        if (unlocked) fadeTo(current);
    }
    function unlock() {
        unlocked = true;
        if (!context) { try { context = contextFactory(); } catch {} }
        if (!context) unavailable();
        resumeContext();
        if (location && !current) transition(location);
        else if (current && settings.enabled && settings.musicEnabled) playMedia(current);
    }
    function play(event) {
        if (!unlocked || !settings.enabled || !settings.effectsEnabled || !settings.effects || !effects[event] || active.has(event)) return false;
        try {
            const [name, volume] = effects[event], media = mediaFactory(file("sfx/" + name));
            setVolume(media, settings.effects * volume);
            active.set(event, media);
            const isRadio = event === "radio" || event === "radioStart" || event === "radioFinish";
            if (isRadio) { duck = true; if (current) fadeTo(current); }
            const finish = () => {
                if (active.get(event) === media) active.delete(event);
                if (isRadio && !["radio", "radioStart", "radioFinish"].some(key => active.has(key))) {
                    duck = false; if (current) fadeTo(current);
                }
            };
            media.onended = finish;
            media.onerror = finish;
            try { media.play()?.catch(finish); } catch { finish(); return false; }
            significant = event !== "click";
            if (significant) queueMicrotask(() => { significant = false; });
            return true;
        } catch { return false; }
    }
    function bindRadio(owner, element) {
        if (owner !== radio) return;
        radioElement?.classList.remove("radio-active");
        radioElement = element;
        radioElement?.classList.add("radio-active");
    }
    function openRadio(owner, element) {
        if (radio === owner) { if (element) bindRadio(owner, element); return; }
        if (radio) closeRadio();
        const closing = active.get("radioFinish");
        if (closing) { closing.pause(); active.delete("radioFinish"); }
        radio = owner;
        if (element) bindRadio(owner, element);
        play("radioStart");
    }
    function closeRadio(owner = radio) {
        if (!radio || owner !== radio) return;
        radio = null;
        radioElement?.classList.remove("radio-active");
        radioElement = null;
        const opening = active.get("radioStart");
        if (opening) { opening.pause(); active.delete("radioStart"); }
        play("radioFinish");
    }
    function uiClick() { if (significant) { significant = false; return; } play("click"); }
    function silenceRadio() { radio = null; radioElement?.classList.remove("radio-active"); radioElement = null; }
    function visibility(hidden) {
        if (hidden) for (const item of pool.values()) item.pause();
        else if (unlocked && current && settings.enabled && settings.musicEnabled) { resumeContext(); playMedia(current); }
    }
    return { unlock, play, update, transition, openRadio, closeRadio, silenceRadio, bindRadio, uiClick, visibility,
        get volumeControlAvailable() { return !gainUnavailable; },
        get location() { return location; }, get settings() { return { ...settings }; } };
}
export const audio = createAudioManager();
