'use strict';
// The settings page's account, billing and Plus parts: account identity & sign-in/out, links to
// Heapforge ID, bringing the device's anonymous deck in, cross-device sync & devices, the account's
// activity log, unlimited lives, reminder notifications, subscription management (subscribe, manage
// billing, cancel, resume, update payment) and invoices. Loaded after scripts/pages/settings.js.
//
// renderSettingsPage() repaints from the account snapshot and is called by renderAccountChrome
// (account.js) whenever the account changes; what needs the API (invoices, notification settings,
// devices, activity) is loaded once the profile is ready.

// ---------------------------------------------- Helpers ----------------------------------------------

/**
 * An in-page confirmation, in place of confirm(): says what happens and waits for an answer
 * @param { string } title
 * @param { string } body
 * @param { string } confirmLabel
 * @param { boolean } [bDanger]
 * @returns { Promise<boolean> }
 */
function confirmDialog(title, body, confirmLabel, bDanger = false)
{
    return new Promise((resolve) => {
        const opener = document.activeElement;
        const overlay = document.createElement("div");
        overlay.className = "char-load-overlay";
        overlay.setAttribute("role", "alertdialog");
        overlay.setAttribute("aria-modal", "true");
        overlay.setAttribute("aria-labelledby", "confirm-dialog-title");

        const box = addElement("div", "", "", "char-load-box account-modal-box", "", overlay);
        addElement("h2", title, "confirm-dialog-title", "char-load-title", "", box);
        addElement("p", body, "", "char-load-subtitle", "", box);
        const actions = addElement("div", "", "", "account-modal-actions", "", box);
        const cancel = addElement("button", lc.dialog_cancel, "", "card-button-edit card-button-secondary", "", actions);
        cancel.type = "button";
        const ok = addElement("button", confirmLabel, "", "card-button-edit" + (bDanger ? " card-button-danger" : ""), "", actions);
        ok.type = "button";

        const close = (answer) => {
            overlay.remove();
            document.removeEventListener("keydown", onKey);
            if (opener && opener.focus)
                opener.focus();
            resolve(answer);
        };
        const onKey = (e) => {
            if (e.key === "Escape")
                close(false);
        };
        cancel.addEventListener("click", () => close(false));
        ok.addEventListener("click", () => close(true));
        document.addEventListener("keydown", onKey);

        document.body.appendChild(overlay);
        trapModalFocus(overlay);
        cancel.focus();
    });
}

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

/**
 * An invoice amount, which Stripe gives in the currency's smallest unit
 * @param { number } minor
 * @param { string } currency
 * @returns { string }
 */
function formatMinorMoney(minor, currency)
{
    let digits = 2;
    try
    {
        digits = new Intl.NumberFormat("en", { style: "currency", currency: currency.toUpperCase() }).resolvedOptions().maximumFractionDigits;
    }
    catch (e) {}
    return formatMoney(minor / Math.pow(10, digits), currency);
}

function formatHour(hour)
{
    const date = new Date(2000, 0, 1, hour, 0);
    return date.toLocaleTimeString(lc.locale, { hour: "numeric", minute: "2-digit" });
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

// ----------------------------------------- Account view -----------------------------------------

let bDeviceDeckImportable = false;

function renderAccountSettingsIdentity()
{
    const signedOutRow = $("settings-account-signed-out");
    const signedInRow = $("settings-account-signed-in");
    if (signedOutRow === null || signedInRow === null)
        return;

    const a = signedIn() ? accountSnapshot() : null;
    signedOutRow.hidden = a !== null;
    signedInRow.hidden = a === null;

    if (a !== null)
    {
        const name = a.username || a.email || "";
        $("settings-account-name").textContent = name;
        $("settings-account-avatar").textContent = name.charAt(0).toUpperCase();

        const badge = $("settings-account-plus-badge");
        if (badge !== null)
            badge.hidden = !hasEntitlement("plus");

        const email = $("settings-account-email");
        email.hidden = !a.email || a.email === name;
        email.textContent = a.email || "";
    }

    const importRow = $("settings-import-row");
    if (importRow !== null)
        importRow.hidden = !(window.serverMode && bDeviceDeckImportable);

    // Only in a build with params.heapforge_url; see layouts/settings.html
    const heapforgeRow = $("settings-heapforge-row");
    if (heapforgeRow !== null)
        heapforgeRow.hidden = a === null;
    const activityCard = $("settings-activity-card");
    if (activityCard !== null)
        activityCard.hidden = a === null;
}

// ----------------------------------------- Billing view -----------------------------------------

let billingOverview = null;
let lastBillingPlan = null;

function loadBilling(bForce = false)
{
    if (!signedIn())
        return;
    const plan = accountPlan();
    if (!bForce && lastBillingPlan === plan)
        return;
    lastBillingPlan = plan;
    apiFetch("GET", "/v1/billing").then((res) => {
        billingOverview = res;
        renderBillingView();
    }).catch(() => {});
}

function renderBillingView()
{
    const card = $("settings-plus-card");
    if (card === null)
        return;

    const plan = accountPlan();
    const status = $("settings-plus-status");
    const actions = $("settings-plus-actions");
    actions.replaceChildren();
    card.dataset.plan = plan;

    const monthly = lc.plus_buy_monthly.replace("{price}", formatMoney(window.PLUS_PRICES.monthly, "eur"));
    const yearly = lc.plus_buy_yearly.replace("{price}", formatMoney(window.PLUS_PRICES.yearly, "eur"));
    // A banned or suspended account can't start Checkout (the API refuses it), though the rest of
    // billing stays open to it
    const bRestricted = accountRestriction() !== null;
    let bOffered = false;
    const offerPlans = () => {
        if (bRestricted)
            return;
        bOffered = true;
        addButton(actions, yearly, "card-button-edit", () => startCheckout("yearly"));
        addButton(actions, monthly, "card-button-edit card-button-secondary", () => startCheckout("monthly"));
    };
    const hasCustomer = billingOverview !== null && billingOverview.has_customer;

    switch (plan)
    {
        case "signedOut":
            status.textContent = lc.plus_status_signed_out;
            offerPlans();
            break;
        case "free":
            status.textContent = lc.plus_status_free;
            offerPlans();
            break;
        case "one":
            // Heapforge sells and bills it: there is nothing to cancel or renew here
            status.textContent = lc.plus_status_one.replace("{plan}", heapforgeOneName())
                + (subscriptionRunning() ? " " + lc.plus_status_one_replacing : "");
            if (hasCustomer)
                addButton(actions, lc.plus_manage_billing, "card-button-edit card-button-secondary", openBillingPortal);
            break;
        case "active":
            status.textContent = lc.plus_status_active.replace("{date}", formatAccountDate(subscriptionPeriodEnd()));
            addButton(actions, lc.plus_manage_billing, "card-button-edit card-button-secondary", openBillingPortal);
            addButton(actions, lc.plus_cancel, "card-button-edit card-button-danger", confirmCancel);
            break;
        case "canceling":
            status.textContent = lc.plus_status_canceling.replace("{date}", formatAccountDate(subscriptionPeriodEnd()));
            addButton(actions, lc.plus_resume, "card-button-edit", () => setSubscriptionCanceling(false));
            addButton(actions, lc.plus_manage_billing, "card-button-edit card-button-secondary", openBillingPortal);
            break;
        case "grace":
        {
            const a = accountSnapshot();
            const sub = a !== null ? a.subscription : null;
            status.textContent = lc.plus_status_grace.replace("{date}", formatAccountDate(graceEndsAt()));
            addButton(actions, lc.plus_update_payment, "card-button-edit", openBillingPortal);
            if (sub && sub.cancel_at_period_end)
                addButton(actions, lc.plus_resume, "card-button-edit card-button-secondary", () => setSubscriptionCanceling(false));
            else
                addButton(actions, lc.plus_cancel, "card-button-edit card-button-danger", confirmCancel);
            break;
        }
        case "lapsed":
            status.textContent = lc.plus_status_lapsed;
            offerPlans();
            if (hasCustomer)
                addButton(actions, lc.plus_manage_billing, "card-button-edit card-button-secondary", openBillingPortal);
            break;
    }
    if (bRestricted && (plan === "free" || plan === "lapsed"))
        status.textContent = accountRestrictionText();
    status.classList.toggle("plus-status-warning", plan === "grace" || (bRestricted && (plan === "free" || plan === "lapsed")));

    // Both only in a build with the matching URL; see layouts/settings.html
    const oneManage = $("settings-one-manage");
    if (oneManage !== null)
        oneManage.hidden = plan !== "one";
    const oneOffer = $("settings-one-offer");
    if (oneOffer !== null)
        oneOffer.hidden = !bOffered;

    const detailsCard = $("settings-billing-details-card");
    if (detailsCard !== null)
        detailsCard.hidden = !signedIn();

    // What Plus brings, for whoever doesn't have it yet
    $("settings-plus-perks").hidden = hasEntitlement("plus");

    const invoices = billingOverview !== null ? billingOverview.invoices || [] : [];
    const invoiceCard = $("settings-invoices-card");
    if (invoiceCard !== null)
        invoiceCard.hidden = !signedIn() || invoices.length === 0;

    const list = $("plus-invoice-list");
    if (list === null)
        return;
    list.replaceChildren();
    for (const invoice of invoices.slice(0, 12))
    {
        const li = addElement("li", "", "", "plus-invoice", "", list);
        addElement("span", formatAccountDate(new Date(invoice.invoice_date)), "", "plus-invoice-date", "", li);
        addElement("span", formatMinorMoney(invoice.amount, invoice.currency), "", "plus-invoice-amount", "", li);
        const state = lc["plus_invoice_" + invoice.status] || invoice.status;
        addElement("span", state, "", "chip plus-invoice-status", "", li);
        if (invoice.hosted_url && /^https:\/\//.test(invoice.hosted_url))
        {
            const link = addElement("a", lc.plus_invoice_view, "", "plus-invoice-link", "", li);
            link.href = invoice.hosted_url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
        }
    }
}

async function confirmCancel()
{
    const end = (plan) => formatAccountDate(plan === "grace" ? graceEndsAt() : subscriptionPeriodEnd());
    const bOk = await confirmDialog(lc.plus_cancel_confirm_title,
        lc.plus_cancel_confirm_body.replace("{date}", end(accountPlan())), lc.plus_cancel_confirm_button, true);
    if (bOk)
    {
        await setSubscriptionCanceling(true);
        loadBilling(true);
    }
}

// ----------------------------------------- Activity log -----------------------------------------

const ACTIVITY_PAGE_SIZE = 20;
// The before cursor of the next page (GET /v1/me/activity's next_before), or null after the last one
let activityNextBefore = null;
let bActivityRequested = false;
// The last row shown, so that a run of syncs across a page boundary still folds into one row
let activityLastRow = null;

/**
 * An audit action ("auth.login") in the user's language. Actions the API adds later read as a
 * generic account change rather than as their code
 * @param { string } action
 * @returns { string }
 */
function activityActionLabel(action)
{
    const label = lc["activity_" + String(action).replace(/\./g, "_")];
    return typeof label === "string" ? label : lc.activity_other;
}

/**
 * What a superseded subscription's refund came to. Nothing is refunded for one that had no paid time
 * left (a failed renewal), which then reads as a plain cancellation
 * @param { { action: string, details: (Object|undefined) } } event
 * @returns { { label: string, amount: string } | null } - null for any other event
 */
function activityRefund(event)
{
    if (event.action !== "billing.subscription_refunded")
        return null;
    const details = event.details || {};
    if (!(details.refund_amount > 0) || !details.currency)
        return { label: lc.activity_billing_subscription_not_refunded, amount: "" };
    return { label: activityActionLabel(event.action), amount: formatMinorMoney(details.refund_amount, details.currency) };
}

/**
 * Who did it, when it wasn't the user: Youyin itself (a job, an operator), Stripe or Heapforge
 * @param { string } actorType
 * @returns { string }
 */
function activityActorNote(actorType)
{
    switch (actorType)
    {
        case "system":
            return lc.activity_by_system;
        case "stripe":
            return lc.activity_by_stripe;
        case "heapforge":
            return lc.activity_by_heapforge;
        default:
            return "";
    }
}

/**
 * Adds a page of events (newest first) to the list
 * @param { Array<{ id: number, occurred_at: string, action: string, outcome: string, actor_type: string, details: Object }> } events
 */
function appendActivityEvents(events)
{
    const list = $("settings-activity-list");
    for (const event of events)
    {
        // Every sync push is recorded, so a run of them is one row with a count, dated by its newest
        const bSync = event.action === "sync.changes_applied" && event.outcome !== "failure";
        if (bSync && activityLastRow !== null && activityLastRow.bSync)
        {
            activityLastRow.count++;
            if (activityLastRow.countEl === null)
            {
                // Right after the action's name, before the time
                const chip = addElement("span", "", "", "chip activity-count", "", activityLastRow.li);
                activityLastRow.li.insertBefore(chip, activityLastRow.li.children[1]);
                activityLastRow.countEl = chip;
            }
            activityLastRow.countEl.textContent = lc.activity_sync_count.replace("{count}", activityLastRow.count);
            continue;
        }

        const li = addElement("li", "", "", "activity-entry", "", list);
        const refund = activityRefund(event);
        addElement("span", refund !== null ? refund.label : activityActionLabel(event.action), "", "activity-action", "", li);
        if (refund !== null && refund.amount !== "")
            addElement("span", refund.amount, "", "chip", "", li);
        if (event.outcome === "failure")
            addElement("span", lc.activity_failed, "", "chip activity-failed", "", li);
        const note = activityActorNote(event.actor_type);
        if (note !== "")
            addElement("span", note, "", "t-meta activity-meta", "", li);
        const time = addElement("time", formatAccountDateTime(new Date(event.occurred_at)), "", "t-meta activity-meta", "", li);
        time.dateTime = event.occurred_at;

        activityLastRow = { li: li, bSync: bSync, count: 1, countEl: null };
    }
}

/**
 * Loads the account's activity: the first page once, then the next one each time "Show more" is pressed
 * @param { boolean } [bMore]
 */
async function loadActivity(bMore = false)
{
    const list = $("settings-activity-list");
    const status = $("settings-activity-status");
    const more = $("settings-activity-more");
    if (list === null || status === null || more === null || !signedIn())
        return;
    if (!bMore)
    {
        if (bActivityRequested)
            return;
        bActivityRequested = true;
    }
    else if (activityNextBefore === null)
        return;

    more.disabled = true;
    try
    {
        const query = new URLSearchParams({ limit: String(ACTIVITY_PAGE_SIZE) });
        if (bMore)
            query.set("before", String(activityNextBefore));
        const res = await apiFetch("GET", "/v1/me/activity?" + query.toString());
        appendActivityEvents(Array.isArray(res.events) ? res.events : []);
        activityNextBefore = typeof res.next_before === "number" ? res.next_before : null;
        status.textContent = lc.activity_empty;
        status.hidden = list.childElementCount > 0;
        more.hidden = activityNextBefore === null;
    }
    catch (err)
    {
        status.textContent = describeApiError(err);
        status.hidden = false;
    }
    finally
    {
        more.disabled = false;
    }
}

// ----------------------------------------- Plus settings -----------------------------------------

let notificationPrefs = null;
let devices = null;
let pushPublicKey = null;
let bPlusDataRequested = false;

function fillHourSelect(select)
{
    if (select === null || select.options.length > 0)
        return;
    for (let h = 0; h < 24; h++)
    {
        const option = document.createElement("option");
        option.value = String(h);
        option.textContent = formatHour(h);
        select.appendChild(option);
    }
}

function pushSupported()
{
    return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

function currentDevice()
{
    return devices !== null ? devices.find((d) => d.current) || null : null;
}

/**
 * Asks the API for the notification settings and devices, once, when the account has Plus
 */
function loadPlusSettings()
{
    if (bPlusDataRequested || !(hasEntitlement("plus") || hasEntitlement("sync") || hasEntitlement("reminders")))
        return;
    bPlusDataRequested = true;

    Promise.all([
        hasEntitlement("reminders") ? apiFetch("GET", "/v1/notifications").catch(() => null) : Promise.resolve(null),
        (hasEntitlement("sync") || hasEntitlement("reminders")) ? apiFetch("GET", "/v1/devices").catch(() => null) : Promise.resolve(null),
        hasEntitlement("reminders") ? apiFetch("GET", "/v1/push/key").catch(() => null) : Promise.resolve(null),
    ]).then(([prefs, deviceList, key]) => {
        notificationPrefs = prefs;
        devices = deviceList !== null ? deviceList.devices : null;
        pushPublicKey = key !== null ? key.public_key : null;
        renderPlusSettings();
    });
}

function renderPlusSettings()
{
    const sync = $("plus-sync-checkbox");
    if (sync !== null)
    {
        sync.checked = signedIn() && !localOnlyMode();
        const note = $("plus-sync-note");
        if (note !== null)
            note.textContent = localOnlyMode() ? lc.plus_sync_local_note : lc.plus_sync_description;
    }

    const hearts = $("plus-hearts-checkbox");
    if (hearts !== null)
        hearts.checked = window.profileData !== null && window.profileData.heartsOn === true;

    const bReminders = hasEntitlement("reminders");
    const bPrefs = notificationPrefs !== null;
    const email = $("plus-email-checkbox");
    const hour = $("plus-reminder-hour");
    const quietStart = $("plus-quiet-start");
    const quietEnd = $("plus-quiet-end");
    fillHourSelect(hour);
    fillHourSelect(quietStart);
    fillHourSelect(quietEnd);
    if (bPrefs && email !== null)
    {
        email.checked = notificationPrefs.email_reminders;
        hour.value = String(notificationPrefs.reminder_hour);
        quietStart.value = String(notificationPrefs.quiet_start);
        quietEnd.value = String(notificationPrefs.quiet_end);
    }

    // Browser notifications need the browser's support, the API's push key and this device's consent
    const push = $("plus-push-checkbox");
    const pushNote = $("plus-push-note");
    const pushRow = $("plus-push-row");
    if (push !== null && pushNote !== null && pushRow !== null)
    {
        const device = currentDevice();
        const bPushPossible = pushSupported() && (pushPublicKey !== null || !bReminders);
        pushRow.hidden = bReminders && pushPublicKey === null && bPrefs;
        push.checked = bPrefs && notificationPrefs.push_reminders && device !== null && device.push
            && Notification.permission === "granted";
        if (!pushSupported())
            pushNote.textContent = lc.plus_push_unsupported;
        else if (Notification.permission === "denied")
            pushNote.textContent = lc.plus_push_blocked;
        else
            pushNote.textContent = lc.plus_push_description;

        // Unlocked controls still wait for their data, and can't change what the browser refuses
        if (bReminders)
        {
            for (const control of [email, hour, quietStart, quietEnd])
                if (control !== null)
                    control.disabled = !bPrefs;
            push.disabled = !bPrefs || !bPushPossible || Notification.permission === "denied";
        }
    }

    renderDeviceList();
}

function renderDeviceList()
{
    const list = $("plus-device-list");
    if (list === null)
        return;
    list.replaceChildren();

    // A locked group shows an example of what it holds
    const shown = devices !== null ? devices : [{ id: "", name: lc.plus_devices_example, current: true, last_seen_at: new Date().toISOString() }];
    for (const device of shown)
    {
        const li = addElement("li", "", "", "device", "", list);
        const name = addElement("input", "", "", "device-name", "", li);
        name.type = "text";
        name.value = device.name;
        name.maxLength = 64;
        name.setAttribute("aria-label", lc.plus_device_rename);
        name.disabled = devices === null;
        name.addEventListener("change", async () => {
            const value = name.value.trim();
            if (value === "" || value === device.name)
            {
                name.value = device.name;
                return;
            }
            try
            {
                await apiFetch("PATCH", `/v1/devices/${device.id}`, { body: { name: value } });
                device.name = value;
                showToast(lc.plus_device_renamed, "success");
            }
            catch (err)
            {
                name.value = device.name;
                showToast(describeApiError(err), "warning");
            }
        });

        const meta = addElement("span", "", "", "t-meta device-meta", "", li);
        meta.textContent = device.current
            ? lc.plus_device_this
            : lc.plus_device_last_seen.replace("{date}", formatAccountDate(new Date(device.last_seen_at)));

        if (!device.current && devices !== null)
        {
            addButton(li, lc.plus_device_remove, "card-button-edit card-button-ghost device-remove", async () => {
                const bOk = await confirmDialog(lc.plus_device_remove_title,
                    lc.plus_device_remove_body.replace("{name}", device.name), lc.plus_device_remove, true);
                if (!bOk)
                    return;
                try
                {
                    await apiFetch("DELETE", `/v1/devices/${device.id}`);
                    devices = devices.filter((d) => d.id !== device.id);
                    renderDeviceList();
                }
                catch (err)
                {
                    showToast(describeApiError(err), "warning");
                }
            });
        }
    }
}

async function saveNotificationPrefs(patch)
{
    if (notificationPrefs === null)
        return false;
    const next = Object.assign({}, notificationPrefs, patch);
    try
    {
        notificationPrefs = await apiFetch("PUT", "/v1/notifications", { body: next });
        return true;
    }
    catch (err)
    {
        showToast(describeApiError(err), "warning");
        return false;
    }
    finally
    {
        renderPlusSettings();
    }
}

/**
 * The VAPID key as PushManager takes it
 * @param { string } base64url
 * @returns { Uint8Array }
 */
function vapidKeyBytes(base64url)
{
    const base64 = base64url.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((base64url.length + 3) % 4);
    const raw = atob(base64);
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/**
 * Turns browser notifications on or off for this device: the browser's permission and push
 * subscription, the API's record of it, and the account-wide push_reminders setting
 * @param { boolean } bOn
 */
async function setPushOnThisDevice(bOn)
{
    if (bOn && accountRestriction() !== null)
    {
        showToast(accountRestrictionText(), "warning");
        renderPlusSettings();
        return;
    }
    try
    {
        const registration = await navigator.serviceWorker.ready;
        if (bOn)
        {
            const permission = await Notification.requestPermission();
            if (permission !== "granted")
            {
                showToast(lc.plus_push_blocked, "warning");
                return;
            }
            let subscription = await registration.pushManager.getSubscription();
            if (subscription === null)
            {
                subscription = await registration.pushManager.subscribe({
                    userVisibleOnly: true,
                    applicationServerKey: vapidKeyBytes(pushPublicKey),
                });
            }
            await apiFetch("PUT", "/v1/devices/current/push", { body: subscription.toJSON() });
            const device = currentDevice();
            if (device !== null)
                device.push = true;
            if (!notificationPrefs.push_reminders)
                await saveNotificationPrefs({ push_reminders: true });
        }
        else
        {
            const subscription = await registration.pushManager.getSubscription();
            if (subscription !== null)
                await subscription.unsubscribe();
            await apiFetch("DELETE", "/v1/devices/current/push");
            const device = currentDevice();
            if (device !== null)
                device.push = false;
        }
    }
    catch (err)
    {
        showToast(err instanceof ApiError ? describeApiError(err) : lc.plus_push_failed, "warning");
    }
    renderPlusSettings();
}

/**
 * Switches this device between the account's synced profile and its own local one, and reloads
 * @param { boolean } bSync
 */
async function setSyncOnThisDevice(bSync)
{
    if (!bSync)
    {
        const bOk = await confirmDialog(lc.plus_sync_off_title, lc.plus_sync_off_body, lc.plus_sync_off_button);
        if (!bOk)
        {
            renderPlusSettings();
            return;
        }
        // Whatever is still unsynced goes out first: the account profile is left as it is
        await syncNow().catch(() => {});
        window.localStorage.setItem(SYNC_MODE_KEY, "local");
    }
    else
        window.localStorage.removeItem(SYNC_MODE_KEY);

    announceProfileChange();
    location.reload();
}

let bPlusSettingsWired = false;

function setupPlusSettings()
{
    if (bPlusSettingsWired)
        return;
    bPlusSettingsWired = true;

    const sync = $("plus-sync-checkbox");
    if (sync !== null)
        sync.addEventListener("change", (e) => setSyncOnThisDevice(e.target.checked));

    const hearts = $("plus-hearts-checkbox");
    if (hearts !== null)
    {
        hearts.addEventListener("change", async (e) => {
            window.profileData.heartsOn = e.target.checked;
            try
            {
                await saveProfileData(window.profileData);
                // The API decides whether lives are unlimited from the synced setting
                if (window.serverMode)
                {
                    await syncNow();
                    await refreshServerGame();
                }
                else
                    renderUnlimitedLives();
            }
            catch (err)
            {
                reportSaveFailure();
            }
        });
    }

    const email = $("plus-email-checkbox");
    if (email !== null)
        email.addEventListener("change", (e) => saveNotificationPrefs({ email_reminders: e.target.checked }));
    const push = $("plus-push-checkbox");
    if (push !== null)
        push.addEventListener("change", (e) => setPushOnThisDevice(e.target.checked));
    const hour = $("plus-reminder-hour");
    if (hour !== null)
        hour.addEventListener("change", (e) => saveNotificationPrefs({ reminder_hour: Number(e.target.value) }));
    const quietStart = $("plus-quiet-start");
    if (quietStart !== null)
        quietStart.addEventListener("change", (e) => saveNotificationPrefs({ quiet_start: Number(e.target.value) }));
    const quietEnd = $("plus-quiet-end");
    if (quietEnd !== null)
        quietEnd.addEventListener("change", (e) => saveNotificationPrefs({ quiet_end: Number(e.target.value) }));
}

// ---------------------------------------------- Entry ----------------------------------------------

let bSettingsPageReady = false;

/**
 * Repaints the settings page's account, billing and Plus sections from the account snapshot
 */
window.renderSettingsPage = function ()
{
    if (!accountsEnabled())
        return;
    renderAccountSettingsIdentity();
    renderBillingView();
    if (!bSettingsPageReady)
        return;
    renderPlusSettings();
    loadBilling();
    loadPlusSettings();
    loadActivity();
};

if (accountsEnabled())
    window.renderSettingsPage();

window.profileReady.then(() => {
    if (!accountsEnabled())
        return;

    const login = $("settings-login");
    if (login !== null)
        login.addEventListener("click", () => startSignIn());
    const register = $("settings-register");
    if (register !== null)
        register.addEventListener("click", () => startSignIn({ register: true }));
    const signOutBtn = $("settings-sign-out");
    if (signOutBtn !== null)
        signOutBtn.addEventListener("click", signOut);
    const importBtn = $("settings-import-local");
    if (importBtn !== null)
    {
        importBtn.addEventListener("click", async () => {
            importBtn.disabled = true;
            try
            {
                await offerDeviceDeckImport();
                bDeviceDeckImportable = await offerDeviceDeckImport(true);
                renderAccountSettingsIdentity();
            }
            finally
            {
                importBtn.disabled = false;
            }
        });
    }

    const moreActivity = $("settings-activity-more");
    if (moreActivity !== null)
        moreActivity.addEventListener("click", () => loadActivity(true));

    setupPlusSettings();

    bSettingsPageReady = true;
    window.renderSettingsPage();

    if (window.serverMode)
    {
        offerDeviceDeckImport(true).then((bImportable) => {
            bDeviceDeckImportable = bImportable;
            renderAccountSettingsIdentity();
        });
    }
});
