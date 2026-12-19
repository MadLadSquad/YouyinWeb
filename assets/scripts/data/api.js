'use strict';
// The client of the Youyin API (../YouyinBackend, whose README is the reference for every endpoint
// used here). A Hugo template: params.api_url is baked in at build time. While it is empty, accounts
// are switched off entirely: accountsEnabled() is false, nothing in account.js or sync.js runs, and the
// app is exactly the anonymous, local-only app it always was.
//
// Authentication is a short-lived access token (Authorization: Bearer) plus an HttpOnly refresh
// cookie (yy_refresh, path /v1/auth) that the API rotates on every refresh. The access token is kept
// in sessionStorage with its expiry, so moving between pages of one tab doesn't cost a refresh each
// time; a new tab refreshes once. Refreshes are serialised across tabs with the Web Locks API: two
// tabs refreshing at the same moment would otherwise both present the same cookie, and the API
// treats a rotated-away token presented later as stolen.

window.API_URL = {{ strings.TrimSuffix "/" (site.Params.api_url | default "") | jsonify }};
// Only a fallback for a subscription row without grace_ends_at; the API reports the real date
window.PAYMENT_GRACE_DAYS = {{ site.Params.payment_grace_days | default 7 }};
// The euro prices of Plus, for the account page's buttons: Checkout charges what Stripe has, and
// these come from the landing page's plans (data/landing/plans.yaml) so they are written once
{{- $plus := index (where hugo.Data.landing.plans.tiers "id" "plus") 0 }}
window.PLUS_PRICES = {{ dict "monthly" $plus.price.eur "yearly" $plus.yearly.eur | jsonify }};

/**
 * Whether this build talks to an account API at all
 * @returns { boolean }
 */
function accountsEnabled()
{
    return window.API_URL !== "";
}
window.accountsEnabled = accountsEnabled;

/**
 * An error answer of the API ({error, message, …}), or a request that never got one (status 0,
 * code "network")
 */
class ApiError extends Error
{
    constructor(status, code, message, data, retryAfter)
    {
        super(message || code);
        this.status = status;
        this.code = code;
        this.data = data || {};
        this.retryAfter = retryAfter || 0;
    }
}
window.ApiError = ApiError;

const ACCESS_TOKEN_KEY = "yyAccess";
// A token this close to its expiry is refreshed instead of used, so it can't expire mid-request
const ACCESS_TOKEN_MARGIN_MS = 30 * 1000;

let accessRefreshInFlight = null;

function storedAccessToken()
{
    try
    {
        const stored = JSON.parse(window.sessionStorage.getItem(ACCESS_TOKEN_KEY));
        if (stored && typeof stored.token === "string" && stored.expiresAt - ACCESS_TOKEN_MARGIN_MS > Date.now())
            return stored.token;
    }
    catch (e) {}
    return null;
}

function forgetAccessToken()
{
    try
    {
        window.sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    }
    catch (e) {}
}

/**
 * Turns a failed response into an ApiError
 * @param { Response } res
 * @returns { Promise<ApiError> }
 */
async function apiErrorFrom(res)
{
    let data = {};
    try
    {
        data = await res.json();
    }
    catch (e) {}
    const retryAfter = Number(res.headers.get("Retry-After")) || 0;
    return new ApiError(res.status, data.error || ("http_" + res.status), data.message || res.statusText, data, retryAfter);
}

/**
 * Gets a new access token with the refresh cookie. A 401 means the session has ended (signed out
 * elsewhere, removed as a device, revoked at Heapforge): window.onSessionEnded (account.js) is told,
 * and the error is rethrown. Concurrent calls in one tab share one request
 * @returns { Promise<string> } - The new access token
 */
function refreshAccessToken()
{
    if (accessRefreshInFlight !== null)
        return accessRefreshInFlight;

    const run = async () => {
        // Another tab may have refreshed while this one waited for the lock, but sessionStorage is
        // per tab, so there is nothing to reuse: refresh with the (already rotated) cookie
        let res;
        try
        {
            res = await fetch(window.API_URL + "/v1/auth/refresh", {
                method: "POST",
                credentials: "include",
                headers: { "X-Requested-With": "fetch" },
            });
        }
        catch (e)
        {
            throw new ApiError(0, "network", String(e));
        }

        if (!res.ok)
        {
            const err = await apiErrorFrom(res);
            if (res.status === 401)
            {
                forgetAccessToken();
                if (window.onSessionEnded)
                    window.onSessionEnded();
            }
            throw err;
        }

        const body = await res.json();
        try
        {
            window.sessionStorage.setItem(ACCESS_TOKEN_KEY, JSON.stringify({
                token: body.access_token,
                expiresAt: Date.now() + body.expires_in * 1000,
            }));
        }
        catch (e) {}
        return body.access_token;
    };

    const request = (navigator.locks && typeof navigator.locks.request === "function")
        ? navigator.locks.request("youyin-token-refresh", run)
        : run();
    accessRefreshInFlight = request.finally(() => { accessRefreshInFlight = null; });
    return accessRefreshInFlight;
}

/**
 * Calls the API. JSON in and out; a 204 resolves to null. Signs the request with the access token
 * (refreshing it first when needed, and once more if the API says it is no longer valid) unless
 * options.auth is false
 * @param { string } method - GET, POST, PUT, PATCH or DELETE
 * @param { string } path - Path on the API, e.g. "/v1/me"
 * @param { { body?: *, raw?: (Blob|ArrayBuffer), contentType?: string, auth?: boolean, keepalive?: boolean } } [options]
 *        body is sent as JSON; raw is sent as it is (an Anki package), with contentType
 * @returns { Promise<*> } - The parsed answer
 */
async function apiFetch(method, path, options = {})
{
    if (!accountsEnabled())
        throw new ApiError(0, "accounts_disabled", "No account API is configured");

    const send = async (token) => {
        const headers = {};
        if (token)
            headers.Authorization = "Bearer " + token;

        let body;
        if (options.raw !== undefined)
        {
            body = options.raw;
            headers["Content-Type"] = options.contentType || "application/octet-stream";
        }
        else if (options.body !== undefined)
        {
            body = JSON.stringify(options.body);
            headers["Content-Type"] = "application/json";
        }

        try
        {
            return await fetch(window.API_URL + path, {
                method: method,
                headers: headers,
                body: body,
                keepalive: options.keepalive === true,
            });
        }
        catch (e)
        {
            throw new ApiError(0, "network", String(e));
        }
    };

    const auth = options.auth !== false;
    let res = await send(auth ? (storedAccessToken() || await refreshAccessToken()) : null);
    if (res.status === 401 && auth)
    {
        forgetAccessToken();
        res = await send(await refreshAccessToken());
    }

    if (!res.ok)
        throw await apiErrorFrom(res);
    if (res.status === 204)
        return null;

    const type = res.headers.get("Content-Type") || "";
    return type.includes("json") ? res.json() : res.text();
}
window.apiFetch = apiFetch;

/**
 * Whether an error only means the API couldn't be reached (offline, a timeout, a 5xx), as opposed to
 * an answer about the request itself
 * @param { * } err
 * @returns { boolean }
 */
function isTransientApiError(err)
{
    return !(err instanceof ApiError) || err.status === 0 || err.status >= 500 || err.status === 429 || err.status === 408;
}
window.isTransientApiError = isTransientApiError;
