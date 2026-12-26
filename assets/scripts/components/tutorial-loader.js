'use strict';
// Lazy loader for the onboarding tutorial (driver.js + driver.css + tutorial.css + tutorial-i18n +
// tutorial.js + all per-page tutorial stage functions). Bundled into core.<locale>.js so returning
// visitors (tutorialDone === "true", or no active tutorialStep) never load or parse ~35 KB of
// tutorial assets with the page. The service worker precaches them, so a tour also runs offline. The
// replay trigger lives here so settings.js can start a replay without loading Driver.js on the settings
// page itself.

(function () {
    const TUTORIAL_JS_SRC = "{{ .tutorialJsURL }}";
    const TUTORIAL_CSS_SRC = "{{ .tutorialCssURL }}";

    // Sets up a replay run: the user already completed the tutorial once (tutorialDone is set), so
    // clear it and seed the highlight-only walkthrough from the start. Called from the settings page.
    window.startTutorialReplay = function ()
    {
        window.localStorage.removeItem("tutorialDone");
        window.localStorage.setItem("tutorialMode", "replay");
        window.localStorage.setItem("tutorialStep", "intro");
        window.location.href = window.pageUrl("index");
    };

    let loading = false;

    window.profileReady.then(function () {
        if (loading)
            return;
        if (window.localStorage.getItem("tutorialDone") === "true")
            return;
        if (window.localStorage.getItem("tutorialStep") === null)
            return;

        loading = true;

        // Start fetching the tutorial JS in parallel while waiting for its stylesheet to apply so
        // Driver.js never measures an unstyled popover, with zero sequential round-trip penalty.
        const preload = document.createElement("link");
        preload.rel = "preload";
        preload.as = "script";
        preload.href = TUTORIAL_JS_SRC;
        document.head.appendChild(preload);

        const injectScript = function () {
            const script = document.createElement("script");
            script.src = TUTORIAL_JS_SRC;
            document.head.appendChild(script);
        };

        const css = document.createElement("link");
        css.rel = "stylesheet";
        css.href = TUTORIAL_CSS_SRC;
        css.onload = injectScript;
        css.onerror = injectScript;
        document.head.appendChild(css);
    });
})();
