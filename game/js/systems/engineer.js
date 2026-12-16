import { learning } from "../core/learning.js";

// Each scenario supplies its own event and explanation. Keep only the active
// message and details already shown in this session, never a queue of tips.
export function createEngineer({ scenarioId, topics, readEvent, explain }, progress = learning) {
    const details = new Map();
    let lastEvent;
    let active = null;
    let review = null;

    function history() {
        return progress.get(scenarioId).seen.filter(id => topics.includes(id));
    }

    function current() {
        const event = readEvent();
        if (!event) return null;
        if (event !== lastEvent) {
            lastEvent = event;
            review = null;
            const message = explain(event);
            active = message && !progress.hasSeen(scenarioId, message.id) ? message : null;
        }
        return review ?? active;
    }

    // Reading a suggestion alone does not count as displaying it.
    function shown(message) {
        if (!message || message !== current() || review) return false;
        details.set(message.id, message);
        return progress.markSeen(scenarioId, message.id);
    }

    function reopen(id) {
        if (!readEvent() || !history().includes(id)) return false;
        current();
        review = active?.id === id ? null : details.get(id) ?? { id };
        return true;
    }

    function dismiss() {
        if (review) review = null;
        else active = null;
    }

    return { available: () => !!readEvent(), reviewing: () => !!review, current, shown, history, reopen, dismiss };
}
