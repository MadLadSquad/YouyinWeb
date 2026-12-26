'use strict';
// Settings page core (settings.html): multi-view tab controller (Game, Appearance, Account,
// Notifications, Billing, About), game modifiers, daily streak goal, data wipe and tutorial replay.
// Account & Plus controls (sign-in/out, sync, devices, lives, notifications, billing/invoices) live
// in scripts/pages/settings-plus.js, loaded straight after this file.

// ----------------------------------------- View tabs -----------------------------------------

const HORIZONTAL_TABS_QUERY = "(max-width: 860px)";

/**
 * Resolves a URL fragment to a valid settings view id on this page, or null if absent/unknown.
 * Maps the legacy "#plus-card" anchor to "billing" when the Billing view is present.
 * @param { string } hash - location.hash (with or without leading "#")
 * @returns { string|null }
 */
function resolveSettingsView(hash)
{
    let id = (hash || "").replace(/^#/, "").trim().toLowerCase();
    if (id === "plus-card")
        id = "billing";
    if (!id)
        return null;
    return $("settings-panel-" + id) !== null ? id : null;
}

/**
 * Activates one settings view (tab + panel), synchronising ARIA state, roving tabindex,
 * hidden="until-found" on inactive panels and optionally the URL hash. Exported on window so
 * plus-gate.js and the onboarding tutorial (tutorial/settings.js) can switch views directly.
 * @param { string } viewId
 * @param { { updateHash?: boolean, focusTab?: boolean } } [options]
 * @returns { boolean } - True when the view existed and was selected
 */
function selectSettingsView(viewId, options = {})
{
    const tablist = $("settings-tablist");
    if (tablist === null)
        return false;

    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const nextTab = tabs.find((t) => t.dataset.view === viewId);
    const nextPanel = $("settings-panel-" + viewId);
    if (!nextTab || !nextPanel)
        return false;

    for (const tab of tabs)
    {
        const bSelected = tab === nextTab;
        tab.setAttribute("aria-selected", bSelected ? "true" : "false");
        tab.tabIndex = bSelected ? 0 : -1;
    }

    const panels = document.querySelectorAll("#settings-panels > .settings-panel");
    for (const panel of panels)
    {
        if (panel === nextPanel)
            panel.removeAttribute("hidden");
        else
            panel.hidden = "until-found";
    }

    if (options.focusTab)
        nextTab.focus();

    // Keep the newly selected tab visible inside the horizontal mobile tablist without scrolling
    // the outer document
    try
    {
        nextTab.scrollIntoView({ block: "nearest", inline: "nearest", container: "nearest" });
    }
    catch (e)
    {
        nextTab.scrollIntoView({ block: "nearest", inline: "nearest" });
    }

    if (options.updateHash && location.hash !== "#" + viewId)
    {
        try
        {
            history.replaceState(history.state, "", location.pathname + location.search + "#" + viewId);
        }
        catch (e) {}
    }

    return true;
}
window.selectSettingsView = selectSettingsView;

function setupSettingsTabs()
{
    const tablist = $("settings-tablist");
    const panelsContainer = $("settings-panels");
    if (tablist === null || panelsContainer === null)
        return;

    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    if (tabs.length === 0)
        return;

    const media = window.matchMedia(HORIZONTAL_TABS_QUERY);
    const syncOrientation = () => {
        tablist.setAttribute("aria-orientation", media.matches ? "horizontal" : "vertical");
    };
    syncOrientation();
    if (media.addEventListener)
        media.addEventListener("change", syncOrientation);

    // Selection by activation: click activates a tab; arrows move focus only, and Enter/Space
    // triggers the native button click.
    for (const tab of tabs)
    {
        tab.addEventListener("click", () => {
            selectSettingsView(tab.dataset.view, { updateHash: true });
        });
    }

    tablist.addEventListener("keydown", (e) => {
        const index = tabs.indexOf(document.activeElement);
        if (index === -1)
            return;

        const bHorizontal = media.matches;
        const prevKey = bHorizontal ? "ArrowLeft" : "ArrowUp";
        const nextKey = bHorizontal ? "ArrowRight" : "ArrowDown";

        let target = -1;
        if (e.key === nextKey)
            target = (index + 1) % tabs.length;
        else if (e.key === prevKey)
            target = (index - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home")
            target = 0;
        else if (e.key === "End")
            target = tabs.length - 1;

        if (target === -1)
            return;

        e.preventDefault();
        tabs.forEach((t, i) => { t.tabIndex = i === target ? 0 : -1; });
        tabs[target].focus();
    });

    // Entering the tablist again must always land on the currently selected tab (nomemory semantics),
    // not whichever tab was last arrowed past without activating
    tablist.addEventListener("focusout", (e) => {
        if (e.relatedTarget && tablist.contains(e.relatedTarget))
            return;
        for (const tab of tabs)
            tab.tabIndex = tab.getAttribute("aria-selected") === "true" ? 0 : -1;
    });

    // Browser Find-in-Page matching text inside an inactive hidden="until-found" panel fires
    // beforematch: switch to that view so the tablist and panel stay in sync
    panelsContainer.addEventListener("beforematch", (e) => {
        const panel = e.target.closest(".settings-panel");
        if (panel && panel.dataset.view)
            selectSettingsView(panel.dataset.view, { updateHash: true });
    });

    window.addEventListener("hashchange", () => {
        const view = resolveSettingsView(location.hash) || tabs[0].dataset.view;
        selectSettingsView(view, { updateHash: false });
    });

    // Edge-fade fallback for browsers without CSS scroll-driven animations
    if (!CSS.supports("animation-timeline", "scroll()") && "IntersectionObserver" in window)
    {
        const first = tabs[0];
        const last = tabs[tabs.length - 1];
        const observer = new IntersectionObserver((entries) => {
            for (const entry of entries)
            {
                const bOverflowing = entry.intersectionRatio < 1;
                if (entry.target === first)
                    tablist.classList.toggle("more-start", bOverflowing);
                else if (entry.target === last)
                    tablist.classList.toggle("more-end", bOverflowing);
            }
        }, { root: tablist, threshold: 1, rootMargin: "1px" });
        observer.observe(first);
        observer.observe(last);
    }

    // Apply initial deep link immediately, before profileReady resolves, so there is no flash of
    // the default panel when landing directly on #billing, #account, #notifications, etc.
    const initial = resolveSettingsView(location.hash);
    if (initial !== null)
        selectSettingsView(initial, { updateHash: false });
}

// --------------------------------------- Game settings ---------------------------------------

function renderSettingsValue(id, value)
{
    const el = $(id);
    if (el !== null)
        el.textContent = value;
}

/**
 * Wires the daily streak-goal slider. Follows the level-reduce slider's split below: the label
 * tracks the drag live, but the value is only persisted once the drag settles.
 */
function setupStreakGoal()
{
    const slider = $("streak-goal-slider");
    if (slider === null)
        return;

    // The bounds come from the constants in index.js, the same ones the goal prompt's slider uses
    slider.min = window.STREAK_GOAL_MIN;
    slider.max = window.STREAK_GOAL_MAX;
    const goal = window.profileData.streakGoal;
    slider.value = goal > 0 ? goal : window.STREAK_GOAL_MIN;
    renderLabel(slider);

    slider.addEventListener("input", (e) => renderLabel(e.target));

    slider.addEventListener("change", (e) => {
        setStreakGoal(Number(e.target.value));
        // In server mode setStreakGoal sends PUT /v1/game/streak-goal directly; streakGoal is
        // server-owned and not part of /v1/sync
        if (!window.serverMode)
            saveProfileData(window.profileData).catch(reportSaveFailure);
    });

    // streakGoalText is defined by streak-goal.js, loaded before this file
    function renderLabel(el)
    {
        renderSettingsValue("streak-goal-value", streakGoalText(el.value));
    }
}

function setupGameModifiers()
{
    const extensiveModeCheckbox = $("extensive-mode-checkbox");
    if (extensiveModeCheckbox !== null)
    {
        extensiveModeCheckbox.checked = window.gameModifiers.extensive;
        extensiveModeCheckbox.addEventListener("change", function () {
            window.gameModifiers.extensive = this.checked;
            saveGameModifiers().catch(reportSaveFailure);
        });
    }

    const levelReduce = $("level-reduce-slider");
    if (levelReduce !== null)
    {
        levelReduce.value = window.gameModifiers.levelReduce;
        renderSettingsValue("level-reduce-value", formatDecimal(levelReduce.value));

        // Update the label live as the slider is dragged, but only persist once the drag settles
        // (the "change" event) — writing to IndexedDB on every "input" event fired a storage write
        // per pixel of the drag. Coerced to a Number so the stored modifier stays numeric.
        levelReduce.addEventListener("input", (e) => {
            renderSettingsValue("level-reduce-value", formatDecimal(e.target.value));
        });

        levelReduce.addEventListener("change", (e) => {
            window.gameModifiers.levelReduce = Number(e.target.value);
            saveGameModifiers().catch(reportSaveFailure);
        });
    }
}

/**
 * Refreshes the settings controls from window.profileData / window.gameModifiers after a background
 * sync or server game answer updates them
 */
function syncSettingsControls()
{
    const extensiveModeCheckbox = $("extensive-mode-checkbox");
    if (extensiveModeCheckbox !== null && window.gameModifiers)
        extensiveModeCheckbox.checked = window.gameModifiers.extensive === true;

    const levelReduce = $("level-reduce-slider");
    if (levelReduce !== null && window.gameModifiers)
    {
        levelReduce.value = window.gameModifiers.levelReduce;
        renderSettingsValue("level-reduce-value", formatDecimal(levelReduce.value));
    }

    const streakSlider = $("streak-goal-slider");
    if (streakSlider !== null && window.profileData)
    {
        const goal = window.profileData.streakGoal;
        streakSlider.value = goal > 0 ? goal : window.STREAK_GOAL_MIN;
        renderSettingsValue("streak-goal-value", streakGoalText(streakSlider.value));
    }

    const hearts = $("plus-hearts-checkbox");
    if (hearts !== null && window.profileData)
        hearts.checked = window.profileData.heartsOn === true;
}
window.syncSettingsControls = syncSettingsControls;

// ----------------------------------------- Local data -----------------------------------------

/**
 * Wipes every trace of the user's account from storage — the profile (decks, sessions, streak,
 * time spent) and the game modifiers — then reloads so main() reinitializes a clean set of defaults.
 * Guarded behind a confirm() because it is irreversible. The legacy localStorage copies are dropped
 * too so a stale one isn't re-migrated back into IndexedDB on the next load. The wipe is announced
 * like any save, so other open tabs reload instead of writing their copy of the profile back.
 */
function clearAccountData()
{
    // Signed in, this clears what the device holds (its local profile and its copy of the account's);
    // the account itself is left alone and is downloaded again
    if (!confirm(window.serverMode ? lc.clear_account_confirm_signed_in : lc.clear_account_confirm_text))
        return;

    window.localStorage.removeItem(window.CARD_DATA_KEY);
    window.localStorage.removeItem(window.GAME_MODIFIERS_KEY);

    // Await all deletes before reloading, otherwise the page teardown can abort transactions
    Promise.all([
        idbDelete(window.CARD_DATA_KEY),
        idbDelete(window.GAME_MODIFIERS_KEY),
        window.serverMode ? forgetServerProfile() : Promise.resolve(),
    ]).then(() => {
        announceProfileChange();
        document.location.reload();
    }).catch((err) => {
        console.error("Error: failed to clear the account data", err);
        reportSaveFailure();
    });
}

// ------------------------------------------- Entry -------------------------------------------

// Wire tab navigation immediately (does not need profile data)
setupSettingsTabs();

function settingsmain()
{
    setupGameModifiers();
    setupStreakGoal();

    const replayButton = $("replay-tutorial-button");
    if (replayButton && window.startTutorialReplay)
        replayButton.addEventListener("click", () => window.startTutorialReplay());

    const clearButton = $("clear-account-button");
    if (clearButton)
        clearButton.addEventListener("click", clearAccountData);
}

// Settings only need the profile and modifiers, not the character database
window.profileReady.then(() => settingsmain());
