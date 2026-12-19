'use strict';
// The signed-in account: signing in and out with a Heapforge ID account through the Youyin API, the
// account's state (who it is, its plan, its restrictions), billing actions, and the app bar's account
// controls. Concatenated into the core bundle after api.js and before index.js, which calls
// initAccount() from main() once the privacy policy has been accepted.
//
// What the API last said about the account (GET /v1/me) is kept in localStorage under "account", so
// every page knows synchronously, before any request, whether someone is signed in and what their plan
// allows: the app bar, the Plus locks and the banners paint at once. Without that snapshot the visitor
// is signed out and no request is ever made, so the anonymous app costs nothing extra. The snapshot is
// only a cache: initAccount() asks the API again on every page load of a signed-in visitor.

const ACCOUNT_KEY = "account";
// "local" while this device keeps the anonymous local profile despite being signed in (the Plus
// "cross-device sync" switch turned off, see sync.js)
const SYNC_MODE_KEY = "syncMode";

let accountState = null;
try
{
    accountState = JSON.parse(window.localStorage.getItem(ACCOUNT_KEY));
}
catch (e)
{
    accountState = null;
}

/**
 * The account as the API last described it, or null when signed out
 * @returns { Object|null }
 */
function accountSnapshot()
{
    return accountsEnabled() ? accountState : null;
}

/**
 * @returns { boolean } - Whether someone is signed in on this device
 */
function signedIn()
{
    return accountSnapshot() !== null;
}
window.signedIn = signedIn;

/**
 * Whether the signed-in account currently has a Plus entitlement
 * @param { string } name - unlimited_lives, sync, stats, anki_import, reminders, no_ads or plus
 * @returns { boolean }
 */
function hasEntitlement(name)
{
    const a = accountSnapshot();
    return a !== null && a.entitlements !== undefined && a.entitlements !== null && a.entitlements[name] === true;
}
window.hasEntitlement = hasEntitlement;

/**
 * Where the account stands with Plus, which decides every banner and lock:
 *   signedOut  - no account on this device
 *   free       - an account that never had a subscription (or an abandoned checkout)
 *   active     - Plus, renewing
 *   canceling  - Plus, cancelled at the end of the paid period
 *   grace      - Plus, but the last payment failed: it is lost at graceEndsAt() unless paid
 *   lapsed     - had Plus and lost it (ended, or past due beyond the grace period)
 * @returns { string }
 */
function accountPlan()
{
    const a = accountSnapshot();
    if (a === null)
        return "signedOut";

    const sub = a.subscription || null;
    if (hasEntitlement("plus"))
    {
        if (sub !== null && sub.status === "past_due")
            return "grace";
        if (sub !== null && sub.cancel_at_period_end)
            return "canceling";
        return "active";
    }
    // "incomplete" is a Checkout that never went through: nothing was ever granted, so nothing lapsed
    if (sub !== null && sub.status !== "incomplete" && sub.status !== "incomplete_expired")
        return "lapsed";
    return "free";
}
window.accountPlan = accountPlan;

/**
 * @returns { Date|null } - When a past-due subscription stops granting Plus
 */
function graceEndsAt()
{
    const a = accountSnapshot();
    const sub = a !== null ? a.subscription : null;
    if (!sub || sub.status !== "past_due")
        return null;
    if (sub.grace_ends_at)
        return new Date(sub.grace_ends_at);
    if (sub.past_due_since)
        return new Date(new Date(sub.past_due_since).getTime() + window.PAYMENT_GRACE_DAYS * 86400000);
    return null;
}
window.graceEndsAt = graceEndsAt;

/**
 * @returns { Date|null } - The end of the paid period of the current subscription
 */
function subscriptionPeriodEnd()
{
    const a = accountSnapshot();
    const sub = a !== null ? a.subscription : null;
    return sub && sub.current_period_end ? new Date(sub.current_period_end) : null;
}
window.subscriptionPeriodEnd = subscriptionPeriodEnd;

/**
 * A date in the user's language, for banners and status lines
 * @param { Date|null } date
 * @returns { string }
 */
function formatAccountDate(date)
{
    if (!date || isNaN(date.getTime()))
        return "";
    return date.toLocaleDateString(lc.locale, { year: "numeric", month: "long", day: "numeric" });
}
window.formatAccountDate = formatAccountDate;

/**
 * @returns { { type: string, until: (string|undefined), reason: (string|null) } | null } - A ban or
 *          suspension of the account by Youyin's operators
 */
function accountRestriction()
{
    const a = accountSnapshot();
    return a !== null && a.restriction ? a.restriction : null;
}
window.accountRestriction = accountRestriction;

function storeAccountSnapshot(me)
{
    accountState = me;
    try
    {
        window.localStorage.setItem(ACCOUNT_KEY, JSON.stringify(me));
    }
    catch (e) {}
}

/**
 * Forgets the account on this device: the snapshot, the access token, the sync switch and the server
 * profile cache (sync.js). The anonymous local profile is left alone
 * @returns { Promise<void> }
 */
function forgetAccount()
{
    accountState = null;
    try
    {
        window.localStorage.removeItem(ACCOUNT_KEY);
        window.localStorage.removeItem(SYNC_MODE_KEY);
    }
    catch (e) {}
    forgetAccessToken();
    return forgetServerProfile();
}

/**
 * Asks the API about the account again and repaints everything that depends on it
 * @returns { Promise<Object> } - GET /v1/me
 */
async function refreshAccount()
{
    const me = await apiFetch("GET", "/v1/me");
    storeAccountSnapshot(me);
    renderAccountChrome();
    return me;
}
window.refreshAccount = refreshAccount;

// --------------------------------------- Signing in and out ---------------------------------------

/**
 * Sends the browser to Heapforge to sign in, or with register, to create a Heapforge ID account.
 * The API comes back to this very page (see consumeAuthQuery). With a plan, a user without Plus goes
 * on to Stripe Checkout straight after signing in
 * @param { { register?: boolean, plan?: string, returnPath?: string } } [options]
 */
function startSignIn(options = {})
{
    if (!accountsEnabled())
        return;

    // The consent modal blocks the page until the policy is accepted, but a button can still be
    // reached on the exempt privacy and licenses pages
    if (!privacyConsentGiven())
    {
        showPrivacyConsentModal();
        return;
    }

    const query = new URLSearchParams();
    query.set("locale", currentLocaleDir());
    query.set("return", options.returnPath || location.pathname);
    if (options.register)
        query.set("screen_hint", "signup");
    if (options.plan)
        query.set("plan", options.plan);
    location.href = window.API_URL + "/auth/login?" + query.toString();
}
window.startSignIn = startSignIn;

/**
 * Signs out here: ends the session at the API (which also signs the Heapforge sign-in it holds
 * out), forgets the account and reloads into the anonymous local profile. Signing out still works
 * offline; the session then simply expires at the API
 */
async function signOut()
{
    try
    {
        await fetch(window.API_URL + "/v1/auth/logout", {
            method: "POST",
            credentials: "include",
            headers: { "X-Requested-With": "fetch" },
        });
    }
    catch (e) {}

    await forgetAccount();
    announceProfileChange();
    location.href = window.pageUrl("index");
}
window.signOut = signOut;

/**
 * Called by api.js when a refresh is refused: the session ended somewhere else (signed out on
 * another tab or at Heapforge, this device removed, the account closed). The page is reloaded into
 * the anonymous profile as soon as nothing would be lost by it
 */
window.onSessionEnded = function ()
{
    if (accountState === null)
        return;

    forgetAccount().finally(() => {
        showToast(lc.account_session_ended, "warning");
        announceProfileChange();
        requestReloadWhenIdle();
    });
};

/**
 * Reads, and takes out of the address bar, what the API appended to the page it sent the browser
 * back to: the outcome of a sign-in (?signin=), of Stripe Checkout (?checkout=) and of the Billing
 * Portal (?billing=done)
 * @returns { { signin: (string|null), checkout: (string|null), billing: (string|null) } }
 */
function consumeAuthQuery()
{
    const url = new URL(location.href);
    const result = {
        signin: url.searchParams.get("signin"),
        checkout: url.searchParams.get("checkout"),
        billing: url.searchParams.get("billing"),
    };
    if (result.signin !== null || result.checkout !== null || result.billing !== null)
    {
        url.searchParams.delete("signin");
        url.searchParams.delete("checkout");
        url.searchParams.delete("billing");
        history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }
    return result;
}

/**
 * Tells the API the time zone the user's days are counted in, and the language of their emails,
 * whenever either differs from what it has. The time zone may change once a day only
 * (409 timezone_change_too_soon), which is ignored: it is tried again on a later visit
 * @param { Object } me - GET /v1/me
 */
function syncAccountPreferences(me)
{
    const patch = {};
    let zone = "";
    try
    {
        zone = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    }
    catch (e) {}
    if (zone !== "" && zone !== me.timezone)
        patch.timezone = zone;

    const locale = currentLocaleDir();
    if (SUPPORTED_LOCALES.some((l) => l.value === locale) && locale !== me.locale)
        patch.locale = locale;

    if (Object.keys(patch).length === 0)
        return;

    apiFetch("PATCH", "/v1/me", { body: patch }).then(() => {
        if (accountState !== null)
            storeAccountSnapshot(Object.assign({}, accountState, patch));
    }).catch(() => {});
}

/**
 * Sets the account up for this page load. Runs from main() after the privacy consent and before the
 * profile is chosen (sync.js decides between the server profile and the local one from the result):
 *   - after a redirect back from sign-in or Checkout, asks the API who is signed in and says so;
 *   - otherwise, for a signed-in visitor, paints from the snapshot and asks the API again in the
 *     background (the plan can change at any time: a renewal fails, a subscription ends)
 * @returns { Promise<void> }
 */
async function initAccount()
{
    if (!accountsEnabled())
    {
        applyPlusLocks();
        return;
    }

    wireAccountChrome();
    const outcome = consumeAuthQuery();

    if (outcome.signin === "failed" || outcome.signin === "expired" || outcome.signin === "cancelled")
        showToast(lc["account_signin_" + outcome.signin], outcome.signin === "cancelled" ? "info" : "warning");

    const bReturned = outcome.signin === "ok" || outcome.checkout !== null || outcome.billing !== null;
    if (bReturned || signedIn())
    {
        const pending = refreshAccount().then((me) => {
            syncAccountPreferences(me);
            return me;
        });

        if (bReturned)
        {
            // Wait here: the profile this page shows depends on who just signed in
            try
            {
                const me = await pending;
                if (outcome.signin === "ok")
                    showToast(lc.account_signed_in.replace("{name}", me.username || me.email || ""), "success");
                if (outcome.checkout === "success")
                    showToast(lc.account_checkout_success, "success");
                else if (outcome.checkout === "cancelled")
                    showToast(lc.account_checkout_cancelled, "info");
                else if (outcome.checkout === "unavailable")
                    showToast(lc.account_checkout_unavailable, "warning");
                else if (outcome.billing === "done")
                    showToast(lc.account_billing_updated, "success");

                // Stripe tells the API about a new subscription by webhook, which can land a moment
                // after the browser does: look again shortly so the plan doesn't read "free"
                if (outcome.checkout === "success" && !hasEntitlement("plus"))
                    window.setTimeout(() => refreshAccount().catch(() => {}), 4000);
            }
            catch (err)
            {
                if (!(err instanceof ApiError && err.status === 401))
                    showToast(describeApiError(err), "warning");
            }
        }
        else
            pending.catch(() => {});
    }

    renderAccountChrome();
}
window.initAccount = initAccount;

// ---------------------------------------------- Billing ----------------------------------------------

/**
 * Starts Stripe Checkout for Plus. A signed-out visitor signs in first and goes straight on to
 * Checkout from there
 * @param { string } plan - "monthly" or "yearly"
 */
async function startCheckout(plan)
{
    if (!signedIn())
    {
        const returnPage = pageNameFromPath(location.pathname) === "settings" ? "settings" : "account";
        startSignIn({ plan: plan, returnPath: window.pageUrl(returnPage) });
        return;
    }

    try
    {
        const res = await apiFetch("POST", "/v1/billing/checkout", { body: { plan: plan, return: location.pathname } });
        location.href = res.url;
    }
    catch (err)
    {
        if (err instanceof ApiError && err.code === "already_subscribed")
        {
            refreshAccount().catch(() => {});
            showToast(lc.plus_already_subscribed, "info");
            return;
        }
        showToast(describeApiError(err), "warning");
    }
}
window.startCheckout = startCheckout;

/**
 * Opens the Stripe Billing Portal: payment methods, invoices, the plan
 */
async function openBillingPortal()
{
    try
    {
        const res = await apiFetch("POST", "/v1/billing/portal", { body: {} });
        location.href = res.url;
    }
    catch (err)
    {
        showToast(describeApiError(err), "warning");
    }
}
window.openBillingPortal = openBillingPortal;

/**
 * Cancels the subscription at the end of the paid period (cancel) or takes that back (resume)
 * @param { boolean } cancel
 * @returns { Promise<boolean> } - Whether it went through
 */
async function setSubscriptionCanceling(cancel)
{
    try
    {
        await apiFetch("POST", cancel ? "/v1/billing/cancel" : "/v1/billing/resume", { body: {} });
        await refreshAccount();
        showToast(cancel ? lc.plus_cancel_done.replace("{date}", formatAccountDate(subscriptionPeriodEnd())) : lc.plus_resume_done, "success");
        return true;
    }
    catch (err)
    {
        refreshAccount().catch(() => {});
        showToast(describeApiError(err), "warning");
        return false;
    }
}
window.setSubscriptionCanceling = setSubscriptionCanceling;

// --------------------------------------------- Messages ---------------------------------------------

/**
 * A sentence for the user about a failed request
 * @param { * } err
 * @returns { string }
 */
function describeApiError(err)
{
    if (!(err instanceof ApiError))
        return lc.account_error_generic;
    if (err.status === 0)
        return lc.account_error_network;
    if (err.status === 429)
        return lc.account_error_rate_limited;
    if (err.code === "account_banned")
        return lc.account_restricted_banned;
    if (err.code === "account_suspended")
        return lc.account_restricted_suspended.replace("{date}", formatAccountDate(new Date(err.data.until)));
    if (err.code === "subscription_required")
        return lc.plus_locked_free;
    if (err.status === 502 || err.code === "upstream_unavailable")
        return lc.account_error_upstream;
    return lc.account_error_generic;
}
window.describeApiError = describeApiError;

const TOAST_DURATION_MS = 5000;

/**
 * Shows a short message at the bottom of the screen, announced to screen readers
 * @param { string } text
 * @param { string } [kind] - "info", "success" or "warning"
 * @param { { label: string, onClick: Function } } [action] - A button in the message
 */
function showToast(text, kind = "info", action = null)
{
    if (!text || !document.body)
        return;

    let region = $("toast-region");
    if (region === null)
    {
        region = addElement("div", "", "toast-region", "toast-region", "", document.body);
        region.setAttribute("role", "status");
        region.setAttribute("aria-live", "polite");
    }

    const toast = addElement("div", "", "", "toast toast-" + kind, "", region);
    addElement("span", text, "", "toast-text", "", toast);
    if (action !== null)
    {
        const button = addElement("button", action.label, "", "toast-action", "", toast);
        button.type = "button";
        button.addEventListener("click", () => {
            toast.remove();
            action.onClick();
        });
    }
    window.setTimeout(() => {
        toast.classList.add("is-leaving");
        window.setTimeout(() => toast.remove(), 400);
    }, action !== null ? TOAST_DURATION_MS * 2 : TOAST_DURATION_MS);
}
window.showToast = showToast;

// ------------------------------------------- The app bar -------------------------------------------

let bAccountChromeWired = false;

/**
 * Hooks the app bar's account controls up (header.html renders them hidden; without an API they
 * stay that way)
 */
function wireAccountChrome()
{
    if (bAccountChromeWired)
        return;
    bAccountChromeWired = true;

    const login = $("header-login");
    if (login !== null)
        login.addEventListener("click", () => startSignIn());
    const register = $("header-register");
    if (register !== null)
        register.addEventListener("click", () => startSignIn({ register: true }));
}

/**
 * Repaints everything that shows the account: the app bar, the banner under it and the Plus locks
 * (plus-gate.js), and the account page's own cards when it is open
 */
function renderAccountChrome()
{
    applyPlusLocks();
    if (window.renderAccountPage)
        window.renderAccountPage();
    if (window.renderSettingsPage)
        window.renderSettingsPage();

    const box = $("app-bar-account");
    if (box === null || !accountsEnabled())
        return;
    box.hidden = false;

    const a = accountSnapshot();
    const login = $("header-login");
    const register = $("header-register");
    const user = $("header-user");
    if (login !== null)
        login.hidden = a !== null;
    if (register !== null)
        register.hidden = a !== null;
    if (user !== null)
    {
        user.hidden = a === null;
        if (a !== null)
        {
            const name = a.username || a.email || "";
            const nameEl = $("header-user-name");
            if (nameEl !== null)
                nameEl.textContent = name;
            const initial = $("header-user-initial");
            if (initial !== null)
                initial.textContent = name.charAt(0).toUpperCase();
            const badge = $("header-user-plus");
            if (badge !== null)
                badge.hidden = !hasEntitlement("plus");
            user.title = name;
        }
    }

    renderAccountBanner();
}
window.renderAccountChrome = renderAccountChrome;
