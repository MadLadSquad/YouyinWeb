'use strict';
// Tutorial: settings-page stage — game modifiers, daily goal, appearance (language/theme), clear
// account data and tutorial replay across the settings views.
//
// Part of the lazy tutorial bundle (see scripts/components/tutorial-loader.js), ahead of the cross-page core
// in scripts/components/tutorial.js (helpers, tutRunTour, tutDispatch), whose tutDispatch routes to these
// stage functions.

async function tutRunSettings()
{
    await tutWaitFor(() => $("extensive-mode-checkbox"));

    if (window.selectSettingsView)
        window.selectSettingsView("game", { updateHash: false });

    const switchView = (view) => {
        if (window.selectSettingsView)
            window.selectSettingsView(view, { updateHash: false });
    };

    // Each view-boundary step switches to the next view inside onNext (before Driver queries and
    // measures the next step's element), so the target panel is visible and laid out in time.
    tutRunTour([
        {
            element: "#extensive-mode-checkbox",
            title: lc.tutorial_account_extensive_title,
            description: lc.tutorial_account_extensive,
            side: "bottom",
        },
        {
            element: "#level-reduce-slider",
            title: lc.tutorial_account_levelreduce_title,
            description: lc.tutorial_account_levelreduce,
            side: "bottom",
        },
        {
            // The goal drives the streak, the daily bar on the account and practice pages, and the
            // price of a streak freeze, so it is worth a stop of its own
            element: "#streak-goal-slider",
            title: lc.tutorial_account_goal_title,
            description: lc.tutorial_account_goal,
            side: "bottom",
            onNext: () => { switchView("appearance"); return true; },
        },
        {
            element: "#lang-select-settings",
            title: lc.tutorial_account_language_title,
            description: lc.tutorial_account_language,
            openBox: "lang-select-settings",
        },
        {
            element: "#theme-button-settings",
            title: lc.tutorial_account_theme_title,
            description: lc.tutorial_account_theme,
            openBox: "theme-button-settings",
            onNext: () => { switchView("account"); return true; },
        },
        {
            element: "#clear-account-button",
            title: lc.tutorial_account_clear_title,
            description: lc.tutorial_account_clear,
            side: "top",
            onNext: () => { switchView("about"); return true; },
        },
        {
            element: "#replay-tutorial-button",
            title: lc.tutorial_account_replay_title,
            description: lc.tutorial_account_replay,
            side: "top",
            onNext: () => { tutSetStep(TUT.outro); tutNavigate(window.pageUrl("index")); return false; },
        },
    ], { overlayOpacity: 0.35, disableActiveInteraction: true });
}
