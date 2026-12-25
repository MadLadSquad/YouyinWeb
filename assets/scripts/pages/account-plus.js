'use strict';
// The account page's account and Plus parts: the hero's identity, the Youyin Plus subscription
// prompt (shown only when the visitor is not already subscribed; active subscription and billing
// controls live on the settings page), and the Plus statistics & revision plan. Loaded after
// scripts/pages/account.js.
//
// renderAccountPage() repaints from the account snapshot and is called by renderAccountChrome
// (account.js) whenever the account changes; statistics are loaded once the profile is ready.

// ---------------------------------------------- Helpers ----------------------------------------------

/**
 * A price in the user's language
 * @param { number } amount - In whole units (2.99)
 * @param { string } currency - ISO code
 * @returns { string }
 */
function formatMoney(amount, currency)
{
    try
    {
        return new Intl.NumberFormat(lc.locale, { style: "currency", currency: currency.toUpperCase() }).format(amount);
    }
    catch (e)
    {
        return amount + " " + currency.toUpperCase();
    }
}

function addButton(parent, text, className, onClick)
{
    const button = addElement("button", text, "", className, "", parent);
    button.type = "button";
    button.addEventListener("click", async () => {
        button.disabled = true;
        try
        {
            await onClick();
        }
        finally
        {
            button.disabled = false;
        }
    });
    return button;
}

// ----------------------------------------------- Hero -----------------------------------------------

function renderAccountHero()
{
    const box = $("profile-auth");
    if (box === null)
        return;

    const a = signedIn() ? accountSnapshot() : null;
    const name = a !== null ? (a.username || a.email || "") : "";
    $("profile-name").textContent = a !== null ? name : lc.guest;
    $("profile-avatar").textContent = a !== null ? name.charAt(0).toUpperCase() : lc.guest_initial;

    const badge = $("profile-plus-badge");
    if (badge !== null)
        badge.hidden = !hasEntitlement("plus");

    const email = $("profile-email");
    const bShowEmail = a !== null && Boolean(a.email) && a.email !== name;
    email.hidden = !bShowEmail;
    email.textContent = bShowEmail ? a.email : "";

    const actions = $("profile-auth-actions");
    if (actions !== null)
        actions.hidden = a !== null;

    $("profile-login").hidden = a !== null;
    $("profile-register").hidden = a !== null;

    // Hide the auth wrapper completely once signed in if there is no separate email line to show
    box.hidden = a !== null && !bShowEmail;
}

// ------------------------------------------ Plus prompt ------------------------------------------

/**
 * Shows the Youyin Plus subscription prompt on the account page when the user does not already
 * hold Plus, by subscription or through Heapforge One. Subscribers manage their plan, payment method and invoices on the settings page.
 */
function renderPlusPrompt()
{
    const card = $("plus-card");
    if (card === null)
        return;

    // Restricted (banned/suspended) accounts are refused checkout by POST /v1/billing/checkout
    card.hidden = hasEntitlement("plus") || accountRestriction() !== null;
    if (card.hidden)
        return;

    const plan = accountPlan();
    const status = $("plus-status");
    const actions = $("plus-actions");
    actions.replaceChildren();
    card.dataset.plan = plan;

    const monthly = lc.plus_buy_monthly.replace("{price}", formatMoney(window.PLUS_PRICES.monthly, "eur"));
    const yearly = lc.plus_buy_yearly.replace("{price}", formatMoney(window.PLUS_PRICES.yearly, "eur"));

    if (plan === "signedOut")
        status.textContent = lc.plus_status_signed_out;
    else if (plan === "lapsed")
        status.textContent = lc.plus_status_lapsed;
    else
        status.textContent = lc.plus_status_free;

    addButton(actions, yearly, "card-button-edit", () => startCheckout("yearly"));
    addButton(actions, monthly, "card-button-edit card-button-secondary", () => startCheckout("monthly"));
}

// ------------------------------------------- Plus statistics -------------------------------------------

let bStatsRequested = false;

// What a locked card shows: an example, so the grey-out has something to grey
const EXAMPLE_STATS = {
    totals: { rounds: 128, time_ms: 5.4e6, gems: 9600 },
    last_30_days: { rounds: 42, time_ms: 1.9e6, active_days: 19, accuracy: 0.91 },
    deck: { items: 240, by_level: [40, 60, 70, 45, 25], mastered: 25, never_reviewed: 12 },
    weakest: [
        { kind: "card", key: "龍", knowledge: 0, error_rate: 0.42, reviews: 6 },
        { kind: "card", key: "書", knowledge: 1, error_rate: 0.31, reviews: 9 },
        { kind: "phrase", key: "你好", knowledge: 1, error_rate: 0.25, reviews: 4 },
    ],
};
const EXAMPLE_PLAN = {
    due_now: 18,
    upcoming: [6, 9, 4, 12, 3, 7, 10, 5, 2, 8, 6, 4, 9, 3].map((count, i) => ({ day: localDayIndex(new Date()) + i, count: count })),
    items: [
        { kind: "card", key: "愛", knowledge: 2, due: true },
        { kind: "card", key: "雨", knowledge: 1, due: true },
        { kind: "phrase", key: "谢谢", knowledge: 3, due: false },
    ],
};

/**
 * Renders a card or phrase key cleanly, splitting "-jp" / "-ko" card variant postfixes into a
 * readable badge instead of printing raw keys like "骨-jp"
 * @param { HTMLElement } parent
 * @param { { kind?: string, key: string } } item
 */
function renderPlusItemKey(parent, item)
{
    const wrap = addElement("span", "", "", "plus-item-key-wrap", "", parent);
    let text = item.key || "";
    let variantLabel = "";
    if (item.kind === "card")
    {
        if (text.endsWith("-jp"))
        {
            text = text.slice(0, -3);
            variantLabel = lc.character_variant_kanji;
        }
        else if (text.endsWith("-ko"))
        {
            text = text.slice(0, -3);
            variantLabel = lc.character_variant_hanja;
        }
    }
    addElement("span", text, "", "plus-item-key", "", wrap);
    if (variantLabel !== "")
        addElement("span", variantLabel, "", "chip plus-item-variant", "", wrap);
}

function renderStatTiles(stats)
{
    const grid = $("plus-stats-grid");
    if (grid === null)
        return;
    grid.replaceChildren();
    const tile = (label, value) => {
        const el = addElement("div", "", "", "plus-stat", "", grid);
        addElement("p", value, "", "t-num-sm", "", el);
        addElement("span", label, "", "stat-label", "", el);
    };
    const accuracyText = stats.last_30_days.accuracy === null || stats.last_30_days.accuracy === undefined
        ? "—"
        : Math.round(stats.last_30_days.accuracy * 100) + "%";
    const time30 = getLocalisedTimePostfix(stats.last_30_days.time_ms || 0);
    tile(lc.plus_stats_rounds_30, String(stats.last_30_days.rounds));
    tile(lc.plus_stats_active_days, String(stats.last_30_days.active_days));
    tile(lc.plus_stats_accuracy, accuracyText);
    tile(lc.plus_stats_time_30, formatDecimal(time30.time) + " " + time30.postfix);
    tile(lc.plus_stats_rounds_total, String(stats.totals.rounds));
    tile(lc.plus_stats_mastered, String(stats.deck.mastered) + " / " + stats.deck.items);
    if (typeof stats.deck.never_reviewed === "number")
        tile(lc.plus_stats_never_reviewed, String(stats.deck.never_reviewed));

    const bars = $("plus-level-bars");
    bars.replaceChildren();
    const most = Math.max(1, ...stats.deck.by_level);
    stats.deck.by_level.forEach((count, level) => {
        const row = addElement("div", "", "", "plus-level", "", bars);
        addElement("span", lc.plus_stats_level.replace("{level}", level), "", "t-meta plus-level-label", "", row);
        const bar = addElement("div", "", "", "bar plus-level-bar", "", row);
        const fill = addElement("i", "", "", "", "", bar);
        fill.style.width = (count / most * 100) + "%";
        addElement("span", String(count), "", "t-meta plus-level-count", "", row);
    });

    const list = $("plus-weakest-list");
    list.replaceChildren();
    if (stats.weakest.length === 0)
        addElement("li", lc.plus_stats_no_weak, "", "t-meta", "", list);
    for (const item of stats.weakest.slice(0, 8))
    {
        const li = addElement("li", "", "", "plus-item", "", list);
        renderPlusItemKey(li, item);
        addElement("span", lc.plus_stats_error_rate.replace("{rate}", Math.round(item.error_rate * 100)), "", "t-meta", "", li);
    }
}

function renderRevisionPlan(plan)
{
    const due = $("plus-plan-due");
    if (due === null)
        return;
    due.textContent = (plan.due_now === 1 ? lc.plus_plan_due_one : lc.plus_plan_due).replace("{count}", plan.due_now);

    const days = $("plus-plan-days");
    days.replaceChildren();
    const most = Math.max(1, ...plan.upcoming.map((d) => d.count));
    for (const day of plan.upcoming)
    {
        const date = new Date(day.day * 86400000);
        const fullDate = date.toLocaleDateString(lc.locale, { month: "short", day: "numeric", timeZone: "UTC" });
        const col = addElement("div", "", "", "plus-plan-day" + (day.count === 0 ? " is-empty" : ""), "", days);
        col.title = `${fullDate}: ${day.count}`;
        const bar = addElement("div", "", "", "plus-plan-bar", "", col);
        bar.style.height = day.count === 0 ? "4%" : Math.max(8, day.count / most * 100) + "%";
        // A local day index, as localDayIndex counts them
        const label = date.toLocaleDateString(lc.locale, { weekday: "narrow", timeZone: "UTC" });
        addElement("span", label, "", "t-meta plus-plan-label", "", col);
    }

    const list = $("plus-plan-list");
    list.replaceChildren();
    if (plan.items.length === 0)
        addElement("li", lc.plus_plan_empty, "", "t-meta", "", list);
    for (const item of plan.items.slice(0, 10))
    {
        const li = addElement("li", "", "", "plus-item", "", list);
        renderPlusItemKey(li, item);
        let statusText;
        if (item.due)
            statusText = lc.plus_plan_due_now;
        else if (item.due_at)
            statusText = lc.plus_plan_due_on.replace("{date}", formatAccountDate(new Date(item.due_at)));
        else
            statusText = lc.plus_stats_level.replace("{level}", formatDecimal(item.knowledge));
        addElement("span", statusText, "", "t-meta", "", li);
    }
}

function renderStatsUnavailable(message)
{
    const grid = $("plus-stats-grid");
    if (grid !== null)
    {
        grid.replaceChildren();
        addElement("p", message, "", "t-meta", "", grid);
    }
    const bars = $("plus-level-bars");
    if (bars !== null)
        bars.replaceChildren();
    const weakest = $("plus-weakest-list");
    if (weakest !== null)
        weakest.replaceChildren();
}

function renderPlanUnavailable(message)
{
    const due = $("plus-plan-due");
    if (due !== null)
        due.textContent = message;
    const days = $("plus-plan-days");
    if (days !== null)
        days.replaceChildren();
    const list = $("plus-plan-list");
    if (list !== null)
        list.replaceChildren();
}

function loadPlusStats()
{
    if ($("plus-stats-card") === null)
        return;
    if (!hasEntitlement("stats"))
    {
        bStatsRequested = false;
        renderStatTiles(EXAMPLE_STATS);
        renderRevisionPlan(EXAMPLE_PLAN);
        return;
    }
    if (accountRestriction() !== null)
    {
        renderStatsUnavailable(lc.plus_stats_restricted);
        renderPlanUnavailable(lc.plus_stats_restricted);
        return;
    }
    if (bStatsRequested)
        return;
    bStatsRequested = true;
    apiFetch("GET", "/v1/stats")
        .then(renderStatTiles)
        .catch((err) => renderStatsUnavailable(describeApiError(err)));
    apiFetch("GET", "/v1/revision-plan?limit=20")
        .then(renderRevisionPlan)
        .catch((err) => renderPlanUnavailable(describeApiError(err)));
}

// ---------------------------------------------- Entry ----------------------------------------------

let bAccountPageReady = false;

/**
 * Repaints the account page's account parts from the account snapshot
 */
window.renderAccountPage = function ()
{
    if (!accountsEnabled())
        return;
    renderAccountHero();
    renderPlusPrompt();
    if (!bAccountPageReady)
        return;
    loadPlusStats();
};

// Paint synchronously from the cached snapshot so non-subscribers see the prompt without waiting on
// IndexedDB, and subscribers never see a flash of the upsell card
if (accountsEnabled())
    window.renderAccountPage();

window.profileReady.then(() => {
    if (!accountsEnabled())
        return;

    const login = $("profile-login");
    if (login !== null)
        login.addEventListener("click", () => startSignIn());
    const register = $("profile-register");
    if (register !== null)
        register.addEventListener("click", () => startSignIn({ register: true }));

    bAccountPageReady = true;
    window.renderAccountPage();

    // Linked to from a Plus button: bring the prompt into view, or hand off to Settings -> Billing
    // when the user is already subscribed
    if (location.hash === "#plus-card")
    {
        const card = $("plus-card");
        if (card !== null && !card.hidden)
            card.scrollIntoView({ block: "start" });
        else if (hasEntitlement("plus"))
            location.replace(window.pageUrl("settings") + "#billing");
    }
});
