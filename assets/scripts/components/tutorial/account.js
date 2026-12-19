'use strict';
// Tutorial: account-page stage — profile stats and activity calendar, then hands off to the
// settings page for game modifiers, appearance, data and tutorial replay.
//
// Bundled only into the account page's script bundle, ahead of the bootstrap() call, so these stage functions
// are defined before main() resolves profileReady and tutorial.js's tutDispatch routes to them. The
// cross-page core in scripts/components/tutorial.js (helpers, tutRunTour, tutDispatch) lives in the core bundle.

async function tutRunAccount()
{
    await tutWaitFor(() => $("profile-card"));

    tutRunTour([
        {
            element: "#profile-card",
            title: lc.tutorial_account_stats_title,
            description: lc.tutorial_account_stats,
            side: "bottom",
        },
        {
            element: "#activity-calendar-card",
            title: lc.tutorial_account_activity_title,
            description: lc.tutorial_account_activity,
            side: "top",
            nextBtnText: lc.tutorial_next,
            onNext: () => { tutSetStep(TUT.settings); tutNavigate(window.pageUrl("settings")); return false; },
        },
    ], { overlayOpacity: 0.35, disableActiveInteraction: true });
}
