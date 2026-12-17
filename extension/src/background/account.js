import { auth, endpoints, pull, push } from "./cloud.js";
import { remember, forget, restore } from "./vault.js";
import { cloudSites } from "./sites.js";
import { cleanProfile } from "./profile.js";
import { suggest } from "../ui/client.js";
import { platform } from "./policy.js";

const local = chrome.storage.local,
  ram = chrome.storage.session;
const changed = "Account changed. Reload this tab.";
const fresh = () => crypto.randomUUID();
async function install(result, persistent, id = fresh()) {
  if (!result?.access_token || !result.refresh_token || !result.user?.id)
    throw Error("Sign in again.");
  const session = {
    id,
    uid: result.user.id,
    email: result.user.email,
    persistent,
    access: result.access_token,
    refresh: result.refresh_token,
    expires: Date.now() + result.expires_in * 1000,
  };
  if (persistent) await remember(session.refresh, (await endpoints()).supabase);
  await ram.set({ session });
  return session;
}
async function current() {
  const { session } = await ram.get("session");
  if (session?.expires > Date.now() + 60000) return session;
  const { sealed } = await local.get("sealed");
  if (!session && !sealed) return null;
  const refresh =
    session?.refresh || (await restore(sealed, (await endpoints()).supabase));
  let result;
  try {
    result = await auth("token?grant_type=refresh_token", {
      refresh_token: refresh,
    });
  } catch (error) {
    if ([400, 401, 403].includes(error.status)) await clear();
    throw error;
  }
  if (session && session.uid !== result.user?.id) throw Error(changed);
  return install(result, session?.persistent ?? true, session?.id);
}
async function clear(signal = true) {
  await ram.remove(["session", "snapshot", "ai", "allowedSites"]);
  await forget();
  await cloudSites([]).catch(() => {});
  if (signal) await ram.set({ boundary: fresh() });
}
async function cache(session, record) {
  await ram.set({
    snapshot: { ...record, id: session.id, updated: Date.now() },
  });
  return record;
}
async function record(session, force = false) {
  const { snapshot } = await ram.get("snapshot");
  if (
    !force &&
    snapshot?.id === session.id &&
    Date.now() - snapshot.updated < 15000
  )
    return snapshot;
  return cache(session, await pull(session.access));
}
async function policy(session) {
  try {
    return await platform(session);
  } catch (error) {
    if (error.denied) await clear();
    throw error;
  }
}
export async function reportFill() {
  const { session } = await ram.get("session");
  if (session) await platform(session, "events/fill").catch(() => {});
}
export async function workspace(force = false) {
  const session = await current();
  const { managed } = await endpoints();
  if (managed && !session)
    return { locked: true, managed, id: "locked", theme: "system" };
  const access = session ? await policy(session) : null;
  const {
    sites = [],
    profile = {},
    theme = "system",
  } = await local.get(["profile", "sites", "theme"]);
  if (!session) return { profile, sites, theme, id: "local" };
  const { allowedSites = [] } = await ram.get("allowedSites");
  const row = await record(session, force);
  return {
    ...row,
    managed,
    options: access?.options,
    usage: access?.usage,
    id: session.id,
    sites: allowedSites,
    email: session.email,
    temporary: !session.persistent,
    hasLocal: Object.keys(profile).length > 0,
  };
}
export async function account(m) {
  const { action: a, email, password } = m;
  if (a === "config") return endpoints();
  if (a === "workspace") return workspace(m.force);
  if (a === "logout") {
    const { session } = await ram.get("session");
    await clear();
    if (session)
      try {
        await auth("logout?scope=local", {}, session.access);
      } catch {
        return {
          warning: "Local data cleared. Could not revoke the remote session.",
        };
      }
    return { ok: true };
  }
  const session = await current();
  const { managed } = await endpoints();
  if (managed && a === "register")
    throw Error("Ask the platform owner for an invitation.");
  if (["register", "login", "recover", "reset", "invite"].includes(a)) {
    if (session) throw Error("Sign out first.");
    if (a === "recover") {
      await auth("recover", { email });
      return { notice: "Check your email for a recovery code." };
    }
    if (a === "reset" || a === "invite") {
      const verified = await auth("verify", {
        email,
        type: a === "invite" ? "invite" : "recovery",
        token: m.code,
      });
      if (!verified.access_token) throw Error("Recovery code rejected.");
      try {
        await auth("user", { password }, verified.access_token, "PUT");
      } finally {
        await auth("logout?scope=local", {}, verified.access_token).catch(
          () => {},
        );
      }
      return {
        notice:
          a === "invite"
            ? "Invitation accepted. Sign in."
            : "Password changed. Sign in again.",
      };
    }
    const result = await auth(
      a === "register" ? "signup" : "token?grant_type=password",
      { email, password },
    );
    if (!result.access_token)
      return {
        notice: "Check your inbox to confirm your address, then sign in.",
      };
    if (managed) {
      try {
        await platform({ uid: result.user.id, access: result.access_token });
      } catch (error) {
        await auth("logout?scope=local", {}, result.access_token).catch(
          () => {},
        );
        throw error;
      }
    }
    await clear(false);
    const active = await install(result, m.trusted === true);
    if (managed) await platform(active, "events/login").catch(() => {});
    await ram.set({ boundary: fresh() });
    return { ok: true };
  }
  if (managed && !session) throw Error("Sign in required.");
  if (m.id !== (session?.id || "local")) throw Error(changed);
  const access = managed ? await policy(session) : null;
  if (
    a === "save" ||
    a === "theme" ||
    a === "erase" ||
    (a === "preference" && managed)
  ) {
    const patch =
      a === "preference"
        ? { review_only: m.reviewOnly === true }
        : a === "theme"
          ? { theme: m.theme }
          : { profile: a === "erase" ? {} : cleanProfile(m.profile) };
    if (!session) {
      if (a === "erase") await local.remove("profile");
      else await local.set(patch);
    } else {
      const saved = await push(session.access, m.revision, patch);
      await cache(session, saved);
    }
    return workspace();
  }
  if (!session) throw Error("Sign in to use cloud features.");
  if (a === "password") {
    await auth("user", { password }, session.access, "PUT");
    return { ok: true };
  }
  if (a === "dropLocal") {
    await local.remove("profile");
    return workspace();
  }
  if (a === "importLocal") {
    const { profile, theme = "system" } = await local.get(["profile", "theme"]);
    if (!profile || m.revision)
      throw Error("Import requires an empty cloud account.");
    await cache(
      session,
      await push(session.access, null, {
        profile: cleanProfile(profile),
        theme,
      }),
    );
    return workspace();
  }
  if (a === "draft") {
    if (
      managed &&
      (!access.options.ai || m.provider !== access.options.provider)
    )
      throw Error(
        "AI settings changed. Reload to review the selected provider.",
      );
    const { aiOrigin } = await endpoints();
    if (!aiOrigin) throw Error("Configure the cloud AI server first.");
    return suggest(
      {
        origin: aiOrigin,
        token: session.access,
        provider: access?.options.provider,
      },
      m.question,
      m.context,
    );
  }
  throw Error("Unknown action.");
}
