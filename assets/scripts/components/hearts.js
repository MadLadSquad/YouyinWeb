'use strict';
// Hearts: window.MAX_HEARTS a day, one spent per counted stroke error in a practice round, and a
// round ends when they run out. Day boundaries use localDayIndex from index.js, like the streak.
// Loads after daily-streak.js, whose panel plumbing (createAppBarPanel, refreshStreakReadouts) the
// app-bar panel below shares

/**
 * Tops the hearts back up to window.MAX_HEARTS once a new local day has begun. Run by runDailyChecks
 * in daily-streak.js, so it fires on load, at midnight and when the tab comes back into view. A day
 * index lower than the last refill means the clock or timezone moved backwards, which is never a new
 * day. Does NOT save; the caller does
 * @returns { boolean } - True when the profile changed and needs saving
 */
function refillDailyHearts()
{
    let data = window.profileData;
    const today = localDayIndex(new Date());
    if (today <= data.lastHeartsRefillDay)
        return false;

    data.hearts = window.MAX_HEARTS;
    data.lastHeartsRefillDay = today;
    refreshStreakReadouts();
    return true;
}

/**
 * Spends one heart for a counted stroke error. Mutates the profile in place without saving, like
 * awardItemGems - the round saves when it ends, when the tab is hidden, or when this empties the
 * wallet (see showOutOfHeartsModal in main-page.js)
 * @returns { boolean } - True when the user is now out of hearts
 */
function spendHeart()
{
    let data = window.profileData;
    data.hearts = Math.max(data.hearts - 1, 0);
    refreshStreakReadouts();

    // A short pulse on the chip, so the loss is noticed without looking away from the writer.
    // Restarted on every loss: removing the class and forcing a reflow replays the animation
    const chip = $("header-hearts");
    if (chip !== null)
    {
        chip.classList.remove("is-losing");
        void chip.offsetWidth;
        chip.classList.add("is-losing");
    }
    return data.hearts <= 0;
}

/**
 * Buys one heart. The checks are repeated here rather than trusted from a disabled button, the same
 * way buyStreakFreeze does: the app-bar panel, the practice page's idle screen and its out-of-hearts
 * popup all sell them
 * @returns { boolean } - True when a heart was actually bought
 */
function buyHeart()
{
    let data = window.profileData;
    const cost = heartCost();

    if (data.hearts >= window.MAX_HEARTS || data.gems < cost)
        return false;

    // A signed-in user buys from the API, which owns the gems and the hearts; its answer repaints
    // every readout, the out-of-hearts popup and the idle screen included
    if (window.serverMode)
    {
        serverGameAction("POST", "/v1/shop/hearts", {});
        return true;
    }

    data.gems -= cost;
    ++data.hearts;

    saveProfileData(data).catch(reportSaveFailure);
    refreshStreakReadouts();

    // The practice page's idle screen holds the start button back at zero hearts; let it go. The
    // out-of-hearts popup mid-round repaints through refreshStreakReadouts above
    if (window.renderSessionIdle)
        window.renderSessionIdle();
    return true;
}
window.buyHeart = buyHeart;

/**
 * The reason a heart cannot be bought right now, worded for a disabled button's title
 * @returns { string } - The localised reason, or "" when a heart can be bought
 */
function heartPurchaseBlocker()
{
    const data = window.profileData;
    const cost = heartCost();
    if (unlimitedLives())
        return lc.plus_unlimited_lives_on;
    if (data.hearts >= window.MAX_HEARTS)
        return lc.hearts_full;
    if (data.gems < cost)
        return lc.heart_too_expensive.replace("{gems}", cost - data.gems);
    return "";
}
window.heartPurchaseBlocker = heartPurchaseBlocker;

/**
 * Builds the panel behind the app-bar heart chip: how many hearts are left, how they work, and the
 * shop for more
 * @param { HTMLElement } button - The chip that opens it
 */
function createHeartsPanel(button)
{
    if (button === null || button.parentNode === null)
        return;

    // render is a function declaration below, so it is hoisted and can be handed over here
    const popup = createAppBarPanel(button, lc.hearts_label, render);

    const head = addElement("div", "", "", "streak-panel-head", "", popup);
    const count = addElement("span", "0", "", "t-num streak-panel-count", "", head);
    addElement("span", lc.hearts_label, "", "stat-label", "", head);

    addElement("p", lc.hearts_panel_hint.replace("{max}", window.MAX_HEARTS), "", "t-meta streak-panel-hint", "", popup);

    const slots = addElement("div", "", "", "streak-panel-slots", "", popup);
    slots.setAttribute("aria-hidden", "true");

    addElement("hr", "", "", "hairline", "", popup);

    const gemRow = addElement("div", "", "", "streak-panel-row", "", popup);
    addElement("span", lc.gems_label, "", "stat-label", "", gemRow);
    const gemCount = addElement("span", "", "", "chip chip-accent streak-panel-value", "", gemRow);

    const priceRow = addElement("div", "", "", "streak-panel-row", "", popup);
    addElement("span", lc.heart_cost_field, "", "stat-label", "", priceRow);
    const price = addElement("span", "", "", "streak-panel-value", "", priceRow);

    const buy = addElement("button", lc.buy_heart_button, "", "streak-panel-buy", "", popup);
    buy.type = "button";

    // A plain listener for the same reason as the streak panel's buy button (see createStreakPanel)
    buy.addEventListener("click", function(e) {
        e.stopPropagation();
        buyHeart();
    });

    function render()
    {
        if (window.profileData === null || window.profileData === undefined)
            return;

        const data = window.profileData;
        count.textContent = `${data.hearts}/${window.MAX_HEARTS}`;
        gemCount.textContent = data.gems;
        price.textContent = lc.gems_amount.replace("{gems}", heartCost());

        slots.replaceChildren();
        for (let i = 0; i < window.MAX_HEARTS; i++)
            addElement("span", "", "", i < data.hearts ? "streak-panel-slot heart-panel-slot-filled" : "streak-panel-slot", "", slots);

        const blocker = heartPurchaseBlocker();
        buy.disabled = blocker !== "";
        buy.title = blocker;
    }
}
