const screens = {};

let currentScreen = null;

export function registerScreen(name, renderFunction) {
    screens[name] = renderFunction;
}

export function navigateTo(name) {
    const renderFunction = screens[name];

    if (!renderFunction) {
        console.error("Screen not found:", name);
        return;
    }

    currentScreen = name;

    renderFunction();

    console.log("Current screen:", currentScreen);
}

export function getCurrentScreen() {
    return currentScreen;
}