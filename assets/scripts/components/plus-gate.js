'use strict';
// Plus locks and account banners. Concatenated into the core bundle after account.js.
//
// A Plus feature is marked up as an element with data-plus="<entitlement>" (sync, unlimited_lives,
// reminders, stats, anki_import). Without the entitlement it is greyed out, its controls are
// disabled, and a line says how to get it, worded for where the account stands (accountPlan()):
// signed out ("log in and get Plus"), free ("subscribe to unlock"), or lapsed ("your Plus ended,
// resubscribe to get it back"). The lock is presentation only: the API enforces every entitlement
// itself (402 subscription_required).
//
// The banner under the app bar warns about the account on every page: a failed payment still inside
// its grace period, a subscription that has ended, or a ban or suspension. An account with Plus
// through Heapforge One (accountPlan() "one") has nothing to warn about, even while a subscription of
// its own is failing: the API is cancelling that one.

const PLUS_BANNER_DISMISSED_KEY = "plusBannerDismissed";

/**
 * Where a Plus button leads: the account page's Plus prompt while not subscribed, or the settings
 * page's billing view once subscribed
 * @returns { string }
 */
function plusCardUrl()
{
    return hasEntitlement("plus")
        ? window.pageUrl("settings") + "#billing"
        : window.pageUrl("account") + "#plus-card";
}

function goToPlusCard()
{
    const page = pageNameFromPath(location.pathname);
    if (page === "settings" && window.selectSettingsView && $("settings-panel-billing") !== null)
    {
        window.selectSettingsView("billing", { updateHash: true });
        $("settings-panel-billing").scrollIntoView({ behavior: "smooth", block: "start" });
        return;
    }
    if (page === "account")
    {
        const card = $("plus-card");
        if (card !== null && !card.hidden)
        {
            card.scrollIntoView({ behavior: "smooth", block: "start" });
            return;
        }
    }
    location.href = plusCardUrl();
}
window.goToPlusCard = goToPlusCard;

/**
 * The lock line and button for the account's situation
 * @returns { { text: string, action: string, onClick: Function } }
 */
function plusLockCopy()
{
    const plan = accountPlan();
    if (plan === "signedOut")
        return { text: lc.plus_locked_signed_out, action: lc.account_log_in, onClick: () => startSignIn() };
    if (plan === "lapsed")
        return { text: lc.plus_locked_lapsed, action: lc.plus_resubscribe, onClick: goToPlusCard };
    return { text: lc.plus_locked_free, action: lc.plus_get, onClick: goToPlusCard };
}

window.plusLockCopy = plusLockCopy;

/**
 * For a Plus action that is a single button (where a lock line doesn't fit): says what it needs,
 * with the way to get it
 */
function explainPlusLock()
{
    const copy = plusLockCopy();
    showToast(copy.text, "info", { label: copy.action, onClick: copy.onClick });
}
window.explainPlusLock = explainPlusLock;

const LOCKABLE_CONTROLS = "input, button, select, textarea";

/**
 * Locks or unlocks one Plus feature
 * @param { HTMLElement } el - The feature's element, carrying data-plus
 * @param { boolean } bLocked
 */
function setPlusLocked(el, bLocked)
{
    el.classList.toggle("plus-locked", bLocked);

    let cta = el.querySelector(":scope > .plus-lock");
    if (!bLocked)
    {
        if (cta !== null)
            cta.remove();
        for (const control of el.querySelectorAll("[data-plus-disabled]"))
        {
            control.disabled = false;
            control.removeAttribute("data-plus-disabled");
        }
        return;
    }

    for (const control of el.querySelectorAll(LOCKABLE_CONTROLS))
    {
        if (control.closest(".plus-lock") !== null || control.disabled)
            continue;
        control.disabled = true;
        control.setAttribute("data-plus-disabled", "");
    }

    const copy = plusLockCopy();
    if (cta === null)
    {
        // Right under the feature's heading, so it is read before what it locks
        cta = document.createElement("div");
        cta.className = "plus-lock";
        const head = el.querySelector(":scope > .settings-head, :scope > h2");
        if (head !== null)
            head.after(cta);
        else
            el.appendChild(cta);
        addElement("span", lc.plus_badge, "", "plus-badge", "", cta);
        addElement("span", "", "", "plus-lock-text", "", cta);
        const button = addElement("button", "", "", "plus-lock-button", "", cta);
        button.type = "button";
    }
    cta.querySelector(".plus-lock-text").textContent = copy.text;
    const button = cta.querySelector(".plus-lock-button");
    button.textContent = copy.action;
    button.onclick = copy.onClick;
}

/**
 * Locks every Plus feature on the page the account doesn't have, and unlocks the rest. Without an
 * account API the features are hidden altogether: there is no way to get them
 */
function applyPlusLocks()
{
    for (const el of document.querySelectorAll("[data-plus]"))
    {
        if (!accountsEnabled())
        {
            el.hidden = true;
            continue;
        }
        setPlusLocked(el, !hasEntitlement(el.dataset.plus));
    }
}
window.applyPlusLocks = applyPlusLocks;

/**
 * Fills the banner under the app bar, or hides it
 */
function renderAccountBanner()
{
    const banner = $("account-banner");
    if (banner === null)
        return;

    banner.replaceChildren();
    banner.className = "account-banner";

    const restriction = accountRestriction();
    const plan = accountPlan();
    let text = "";
    let action = null;
    let kind = "warning";
    let bDismissible = false;

    if (restriction !== null)
    {
        text = accountRestrictionText(true);
        kind = "danger";
    }
    else if (plan === "grace")
    {
        text = lc.plus_banner_grace.replace("{date}", formatAccountDate(graceEndsAt()));
        action = { label: lc.plus_update_payment, onClick: openBillingPortal };
    }
    else if (plan === "lapsed")
    {
        // Once a day is enough to be told; the locks keep saying it where it matters
        if (window.localStorage.getItem(PLUS_BANNER_DISMISSED_KEY) === String(localDayIndex(new Date())))
        {
            banner.hidden = true;
            return;
        }
        text = lc.plus_banner_lapsed;
        action = { label: lc.plus_resubscribe, onClick: goToPlusCard };
        kind = "info";
        bDismissible = true;
    }

    if (text === "")
    {
        banner.hidden = true;
        return;
    }

    banner.classList.add("account-banner-" + kind);
    const inner = addElement("div", "", "", "account-banner-inner", "", banner);
    addElement("p", text, "", "account-banner-text", "", inner);
    if (action !== null)
    {
        const button = addElement("button", action.label, "", "account-banner-action", "", inner);
        button.type = "button";
        button.addEventListener("click", action.onClick);
    }
    if (bDismissible)
    {
        const close = addElement("button", "×", "", "account-banner-close", "", inner);
        close.type = "button";
        close.setAttribute("aria-label", lc.account_banner_dismiss);
        close.addEventListener("click", () => {
            window.localStorage.setItem(PLUS_BANNER_DISMISSED_KEY, String(localDayIndex(new Date())));
            banner.hidden = true;
        });
    }
    banner.hidden = false;
}
window.renderAccountBanner = renderAccountBanner;
