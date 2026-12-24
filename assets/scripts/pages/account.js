'use strict';

/**
 * Writes one statistic's value. Every stat on this page is a tile whose label is its own element in
 * the template, so this only ever replaces the value — which makes each write idempotent and safe to
 * repeat. (The rows used to carry "Label: " baked in and JS appended to it with `textContent +=`,
 * which flattened any child markup and could not be re-rendered without doubling up.)
 * @param { string } id - ID of the value element
 * @param { string|number } value - The value to render
 */
function renderStatValue(id, value)
{
    const el = $(id);
    if (el === null)
        return;

    el.textContent = value;
}

/**
 * Writes a statistic whose value carries a unit ("2.63" + "min."), with the unit as its own smaller
 * inline element. Two reasons over one concatenated string: the unit is metadata and shouldn't be
 * set in the same 29px numeral as the figure, and the pair gives the line a break opportunity —
 * "2.63min." is a single unbreakable token and overflowed the hero's narrow featured column on a
 * small phone, printing over the card's border.
 * @param { string } id - ID of the value element
 * @param { string } value - The formatted figure
 * @param { string } unit - The localised unit suffix
 */
function renderStatWithUnit(id, value, unit)
{
    const el = $(id);
    if (el === null)
        return;

    el.replaceChildren();
    // A real space between the two, not a margin: whitespace is what gives the line somewhere to
    // break, and a margin on the unit would not
    addTextNode(el, value + " ");
    addElement("span", unit, "", "t-num-unit", "", el);
}

/**
 * Sets data about the current user. Deals with calculating most of the statistics and showcasing them
 */
function setProfileCardData()
{
    renderStatValue("total-sessions-field", window.profileData.sessions);
    renderStreakField();
    renderGemsField();
    renderStatValue("deck-card-num-field", window.profileData.cards.length);
    renderStatValue("deck-phrase-num-field", window.profileData.phrases.length);

    let totalTime = (window.profileData.totalTimeInSessions * 1);
    if (isNaN(totalTime))
        totalTime = 0;

    // Average in milliseconds first, then localise each value separately — the average and the
    // total usually land in different units (e.g. seconds vs hours)
    let averageTime = totalTime / window.profileData.sessions;
    if (isNaN(averageTime))
        averageTime = 0;

    const average = getLocalisedTimePostfix(averageTime);
    const total = getLocalisedTimePostfix(totalTime);
    renderStatWithUnit("average-session-length-field", formatDecimal(average.time), average.postfix);
    renderStatWithUnit("time-spent-in-sessions-field", formatDecimal(total.time), total.postfix);

    const lastDate = window.profileData.lastDate;
    if (lastDate !== 0)
    {
        const date = new Date(lastDate);
        // The tile is narrow, so this drops the weekday and the year the old row carried
        renderStatValue("last-session-date-field", date.toLocaleDateString(lc.locale,
        {
            month: "short",
            day: "numeric",
            hour: "numeric",
            minute: "numeric"
        }));
    }
    else
    {
        // GET /v1/game carries activityByDay rather than a raw timestamp; fall back to the most
        // recent active local day so signed-in users see when they last practised across devices
        const activity = window.profileData.activityByDay || {};
        let latestDay = 0;
        for (const key of Object.keys(activity))
        {
            const day = Number(key);
            if (activity[key] > 0 && day > latestDay)
                latestDay = day;
        }
        if (latestDay > 0)
        {
            renderStatValue("last-session-date-field", new Date(latestDay * 86400000).toLocaleDateString(lc.locale,
            {
                month: "short",
                day: "numeric",
                timeZone: "UTC",
            }));
        }
        else
            renderStatValue("last-session-date-field", lc.no_sessions_recorded);
    }

    let knowledge = 0;
    for (const card of window.profileData.cards)
        knowledge += card.knowledge;

    knowledge /= window.profileData.cards.length;
    if (isNaN(knowledge))
        knowledge = 0;

    renderStatValue("average-knowledge-level-field", `${formatDecimal(knowledge)}/${window.MAX_KNOWLEDGE_LEVEL}`);

    const knowledgeFill = $("average-knowledge-fill");
    if (knowledgeFill !== null)
        knowledgeFill.style.setProperty("width", (knowledge / window.MAX_KNOWLEDGE_LEVEL) * 100 + "%");

    renderTodayProgress();
    renderProfileSubline();
}
window.setProfileCardData = setProfileCardData;

/**
 * Fills the hero's "today" bar: how many rounds have been completed against the daily goal. Both
 * numbers are already in storage — activityByDay is written by recordSessionActivity after every
 * round, and streakGoal by the goal prompt — so this surfaces existing data rather than tracking
 * anything new. A goal of 0 means the user has not chosen one yet.
 */
function renderTodayProgress()
{
    const data = window.profileData;
    const goal = data.streakGoal > 0 ? data.streakGoal : 0;
    const done = (data.activityByDay && data.activityByDay[localDayIndex(new Date())]) || 0;

    renderStatValue("today-rounds-value", done);

    const goalEl = $("today-rounds-goal");
    if (goalEl !== null)
        goalEl.textContent = goal > 0 ? (goal === 1 ? lc.today_of_goal_one : lc.today_of_goal).replace("{goal}", goal) : lc.today_no_goal;

    const fill = $("today-progress-fill");
    if (fill !== null)
        fill.style.setProperty("width", goal > 0 ? Math.min(100, (done / goal) * 100) + "%" : "0%");

    const note = $("today-note");
    if (note === null)
        return;

    if (goal <= 0)
        note.textContent = "";
    else if (done >= goal)
        note.textContent = lc.today_goal_met;
    else
    {
        const left = goal - done;
        note.textContent = (left === 1 ? lc.today_goal_left_one : lc.today_goal_left).replace("{count}", left);
    }
}
window.renderTodayProgress = renderTodayProgress;

/**
 * The line under the user's name: current streak and how many freezes are banked.
 */
function renderProfileSubline()
{
    const el = $("profile-subline");
    if (el === null)
        return;

    const streak = window.profileData.streak;
    const streakText = (streak === 1 ? lc.streak_days_count_one : lc.streak_days_count).replace("{streak}", streak);

    const freezes = window.profileData.streakFreezes;
    const freezeText = (freezes === 1 ? lc.streak_freeze_held_one : lc.streak_freeze_held).replace("{count}", freezes);

    el.textContent = streakText + " · " + freezeText;
}

/**
 * Rewrites the gem total on the profile card, and the matching readout in the app bar
 */
function renderGemsField()
{
    // gems_amount is "{gems} 💎" - the same wording the shop price and the in-session float use, so
    // the tile is marked the way every other gem figure on the site is. The twemoji observer swaps
    // the glyph for an SVG here as it does everywhere else.
    renderStatValue("gems-field", lc.gems_amount.replace("{gems}", window.profileData.gems));

    if (window.renderHeaderStats)
        window.renderHeaderStats();
}
window.renderGemsField = renderGemsField;

/**
 * Draws the freeze wallet as MAX_STREAK_FREEZES pips, filled up to the number held. Cheaper to read
 * at a glance than the "1/3" count beside it, and it makes the ceiling obvious.
 * @param { number } held - How many freezes the user currently owns
 */
function renderFreezeSlots(held)
{
    const container = $("streak-freeze-slots");
    if (container === null)
        return;

    container.replaceChildren();
    for (let i = 0; i < window.MAX_STREAK_FREEZES; i++)
        addElement("span", "", "", i < held ? "shop-slot shop-slot-filled" : "shop-slot", "", container);
}

/**
 * Rewrites the streak-freeze shop: how many are held, what the next one costs, and whether the buy
 * button is currently usable. Exported on window because daily-streak.js calls it after spending
 * freezes on missed days — it is a no-op on every page but this one, since the elements are absent
 */
function renderShopFields()
{
    const goal = window.profileData.streakGoal;
    const cost = streakFreezePrice();
    const held = window.profileData.streakFreezes;

    renderStatValue("streak-freeze-field", `${held}/${window.MAX_STREAK_FREEZES}`);
    renderStatValue("streak-freeze-cost-field", lc.gems_amount.replace("{gems}", cost));
    renderFreezeSlots(held);
    renderProfileSubline();

    const button = $("buy-streak-freeze-button");
    if (button === null)
        return;

    // A goal of 0 means the user has not picked one yet (streak-goal.js is showing them the prompt
    // over this page right now), so the price above is only a placeholder — don't let them buy at it
    if (goal <= 0)
    {
        button.disabled = true;
        button.title = lc.streak_freeze_needs_goal;
    }
    else if (held >= window.MAX_STREAK_FREEZES)
    {
        button.disabled = true;
        button.title = lc.streak_freeze_full;
    }
    else if (window.profileData.gems < cost)
    {
        button.disabled = true;
        button.title = lc.streak_freeze_too_expensive.replace("{gems}", cost - window.profileData.gems);
    }
    else
    {
        button.disabled = false;
        button.title = "";
    }
}
window.renderShopFields = renderShopFields;

/**
 * Wires the streak-freeze purchase. The transaction itself lives in daily-streak.js — the app bar's
 * streak panel sells freezes from every page, so the price checks, the write and the repaint are
 * shared rather than duplicated here
 */
function setupShop()
{
    renderShopFields();

    const button = $("buy-streak-freeze-button");
    if (button === null)
        return;

    // runEventAfterAnimation, not a bare click listener, so the purchase lands with the button's
    // ripple like every other .card-button-edit on the site
    runEventAfterAnimation(button, "click", () => buyStreakFreeze());
}

/**
 * Main function for the account page
 */
function accountmain()
{
    setProfileCardData();
    setupShop();
    renderActivityCalendar("activity-calendar-container");
}

// The profile card and shop only need the profile data (sessions, cards, streak), not the
// character database — gate on profileReady just like the deck page does
window.profileReady.then(() => accountmain());
