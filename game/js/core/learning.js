export const LEARNING_KEY = "apex.learning";
export const LEARNING_STATUS = Object.freeze({
    NEW: "NEW",
    STARTED: "STARTED",
    SKIPPED: "SKIPPED",
    COMPLETED: "COMPLETED"
});

const VERSION = 1;
const { NEW, STARTED, SKIPPED, COMPLETED } = LEARNING_STATUS;
const validId = id => typeof id === "string" && id.trim().length > 0;

function validRecord(record) {
    return record && Object.hasOwn(record, "status")
        && Object.values(LEARNING_STATUS).includes(record.status)
        && Array.isArray(record.seen) && record.seen.every(validId);
}

// Profile-level milestones only. No race, answers, translated text or season data.
export function createLearningProgress(storage) {
    let scenarios = Object.create(null);
    let issue = null;
    let loaded = false;

    function load() {
        if (loaded) return;
        loaded = true;
        let raw;
        try {
            raw = storage().getItem(LEARNING_KEY);
        } catch {
            issue = "unavailable";
            return;
        }
        if (raw === null) return;
        try {
            const data = JSON.parse(raw);
            if (!Number.isInteger(data.version)) throw new Error();
            if (data.version !== VERSION) {
                issue = "version";
                return;
            }
            if (!data.scenarios || typeof data.scenarios !== "object" || Array.isArray(data.scenarios)
                || !Object.entries(data.scenarios).every(([id, record]) => validId(id) && validRecord(record))) {
                throw new Error();
            }
            scenarios = Object.assign(Object.create(null), data.scenarios);
        } catch {
            issue = "corrupt";
        }
    }

    function get(id) {
        load();
        const record = validId(id) && scenarios[id];
        return record ? { status: record.status, seen: [...record.seen] } : { status: NEW, seen: [] };
    }

    // Return whether the in-memory profile changed. issue reports persistence errors.
    function save(id, record) {
        scenarios[id] = record;
        // Keep playing in memory if storage is unavailable or must be preserved.
        if (issue && issue !== "failed") return true;
        try {
            storage().setItem(LEARNING_KEY, JSON.stringify({ version: VERSION, scenarios }));
            issue = null;
        } catch {
            issue = "failed";
        }
        return true;
    }

    function setStatus(id, status) {
        if (!validId(id)) return false;
        const record = get(id);
        if (record.status === COMPLETED || record.status === status) return false;
        if (status === COMPLETED && record.status !== STARTED) return false;
        return save(id, { status, seen: record.seen });
    }

    function markSeen(id, explanation) {
        if (!validId(id) || !validId(explanation)) return false;
        const record = get(id);
        if (record.seen.includes(explanation)) return false;
        record.seen.push(explanation);
        return save(id, record);
    }

    return {
        get,
        start: id => setStatus(id, STARTED),
        skip: id => setStatus(id, SKIPPED),
        complete: id => setStatus(id, COMPLETED),
        hasSeen: (id, explanation) => get(id).seen.includes(explanation),
        markSeen,
        get issue() { load(); return issue; }
    };
}

export const learning = createLearningProgress(() => localStorage);
