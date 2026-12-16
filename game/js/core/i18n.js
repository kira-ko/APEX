import { en } from "../locales/en.js";
import { ru } from "../locales/ru.js";

const dictionaries = {
    en: en,
    ru: ru
};

const STORAGE_KEY = "apex.language";

let currentLanguage = "en";

export function initLanguage() {

    try {

        const savedLanguage =
            localStorage.getItem(STORAGE_KEY);

        if (Object.hasOwn(dictionaries, savedLanguage)) {
            currentLanguage = savedLanguage;
        }

    } catch (error) {
        console.warn("Language preference unavailable");
    }

    document.documentElement.lang = currentLanguage;
}

export function getLanguage() {
    return currentLanguage;
}

export function setLanguage(language) {

    if (!Object.hasOwn(dictionaries, language)) {
        return false;
    }

    currentLanguage = language;

    document.documentElement.lang = language;

    try {

        localStorage.setItem(
            STORAGE_KEY,
            currentLanguage
        );

    } catch (error) {
        console.warn("Could not save language preference");
    }

    return true;
}

export function t(key, values) {
    const text = dictionaries[currentLanguage][key]
        ?? dictionaries.en[key]
        ?? key;
    if (!values) return text;
    return text.replace(/\{(\w+)\}/g, (token, name) => {
        if (!Object.hasOwn(values, name)) return token;
        const value = values[name];
        return typeof value === "number" ? value.toLocaleString(currentLanguage) : value;
    });
}
