// Endpoints are pinned to the installed package, never to a page or a message.
import { cleanProfile } from "./profile.js";
const config = fetch(chrome.runtime.getURL("cloud.json")).then((r) => r.json());
function origin(value) {
  if (!value) return "";
  const url = new URL(value);
  if (url.protocol !== "https:" || url.origin !== value)
    throw Error("Cloud configuration needs an HTTPS origin.");
  return url.origin;
}
export async function endpoints() {
  const c = await config;
  return {
    supabase: origin(c.supabase),
    aiOrigin: origin(c.aiOrigin),
    managed: c.managed === true,
  };
}
async function api(path, { token, body, method = body ? "POST" : "GET" } = {}) {
  const { publishableKey } = await config;
  const { supabase } = await endpoints();
  if (!supabase || !publishableKey?.startsWith("sb_publishable_"))
    throw Error("Configure extension/public/cloud.json and rebuild first.");
  let response;
  try {
    response = await fetch(supabase + path, {
      method,
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      signal: AbortSignal.timeout(12000),
      headers: {
        apikey: publishableKey,
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(path.startsWith("/rest/")
          ? { Prefer: "return=representation" }
          : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw Error(
      "Cloud unavailable. Check your connection and site permission, then retry.",
    );
  }
  if (!response.ok) {
    const auth = path.startsWith("/auth/");
    const reason =
      response.status === 429
        ? "Too many requests. Try later."
        : response.status === 409
          ? "Profile changed elsewhere. Reload before editing."
          : auth
            ? "Check credentials, email confirmation or code and try again."
            : response.status === 401
              ? "Session expired. Sign out and sign in again."
              : "Cloud rejected this change. Check the profile and database configuration.";
    const error = Error(reason);
    error.status = response.status;
    throw error;
  }
  const raw = await response.text();
  return raw ? JSON.parse(raw) : null;
}
export const auth = (path, body, token, method) =>
  api("/auth/v1/" + path, { token, body, method });
const table = "/rest/v1/filler_profiles";
function decode(row) {
  if (!row)
    return { profile: {}, revision: null, theme: "system", reviewOnly: false };
  return {
    profile: cleanProfile(row.profile),
    revision: row.revision,
    theme: row.theme,
    reviewOnly: row.review_only === true,
  };
}
export async function pull(token) {
  const extra = (await endpoints()).managed ? ",review_only" : "";
  const rows = await api(table + "?select=profile,theme,revision" + extra, {
    token,
  });
  return decode(rows[0]);
}
export async function push(token, revision, changes) {
  const path = revision
    ? table + "?revision=eq." + encodeURIComponent(revision)
    : table;
  const rows = await api(path, {
    method: revision ? "PATCH" : "POST",
    token,
    body: changes,
  });
  if (!rows?.length)
    throw Error("Profile changed elsewhere. Reload before editing.");
  return decode(rows[0]);
}
