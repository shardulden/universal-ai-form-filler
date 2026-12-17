import { siteChange, cloudSites } from "./sites.js";
import { proposals } from "./match.js";
import { account, workspace, reportFill } from "./account.js";
function available(active, origin) {
  if (active.locked) throw Error("Sign in to use autofill.");
  if (
    active.options?.google === false &&
    ["https://docs.google.com", "https://forms.google.com"].includes(origin)
  )
    throw Error("The owner has disabled the Google Forms integration.");
  return active.options?.custom === false
    ? { ...active.profile, custom: [] }
    : active.profile;
}
chrome.storage.local.setAccessLevel({ accessLevel: "TRUSTED_CONTEXTS" });
async function handle(m, sender) {
  if (
    m.action === "reported" &&
    sender.id === chrome.runtime.id &&
    sender.frameId === 0 &&
    sender.tab
  ) {
    const { allowedSites = [] } =
      await chrome.storage.session.get("allowedSites");
    if (allowedSites.includes(sender.origin)) await reportFill();
    return { ok: true };
  }
  if (
    m.action === "auto" &&
    sender.id === chrome.runtime.id &&
    sender.frameId === 0 &&
    sender.tab
  ) {
    const { sites = [] } = await chrome.storage.local.get("sites");
    if (
      !(
        sites.includes(sender.origin) ||
        (
          await chrome.storage.session.get("allowedSites")
        ).allowedSites?.includes(sender.origin)
      ) ||
      !(await chrome.permissions.contains({
        origins: [
          new URL(sender.origin).protocol +
            "//" +
            new URL(sender.origin).hostname +
            "/*",
        ],
      }))
    )
      return { enabled: false };
    const active = await workspace();
    if (
      active.locked ||
      active.reviewOnly ||
      active.options?.automatic === false ||
      !active.sites.includes(sender.origin)
    )
      return { enabled: false };
    const entries = proposals(m.fields, available(active, sender.origin))
      .filter((f) => f.ready && f.source !== "Custom" && f.kind !== "checkbox")
      .slice(0, 30);
    return { enabled: true, entries };
  }
  if (
    sender.id !== chrome.runtime.id ||
    !sender.url?.startsWith(chrome.runtime.getURL(""))
  )
    throw Error("Extension UI required.");
  if (!["scan", "apply", "fill", "site"].includes(m.action)) return account(m);
  const active = await workspace();
  if (active.locked) throw Error("Sign in to use autofill.");
  if (m.id && m.id !== active.id)
    throw Error("Account changed. Reopen the form.");
  if (m.action === "site") {
    if (
      (active.temporary ||
        active.reviewOnly ||
        active.options?.automatic === false) &&
      m.enabled
    )
      throw Error("Use manual fill on a shared device.");
    if (!active.email) return siteChange(m.origin, m.enabled);
    await cloudSites([
      ...active.sites.filter((s) => s !== m.origin),
      ...(m.enabled ? [m.origin] : []),
    ]);
    return { auto: m.enabled };
  }
  const tab = await chrome.tabs.get(m.tab);
  if (!/^https?:/.test(tab.url || ""))
    throw Error("Open the popup again on a supported site.");
  const origin = new URL(tab.url).origin;
  const profile = available(active, origin);
  if (active.reviewOnly && m.action === "fill")
    throw Error("Review-only preference is on. Apply answers individually.");
  if (m.origin && m.origin !== origin)
    throw Error("The tab changed. Open the popup again.");
  const [target] = await chrome.scripting.executeScript({
    target: { tabId: m.tab },
    files: ["content.js"],
  });
  async function send(command, params = {}) {
    const result = await chrome.tabs.sendMessage(
      m.tab,
      { origin, command, ...params },
      { documentId: target.documentId },
    );
    if (!result || result.error)
      throw Error(result?.error || "Page unavailable. Refresh and retry.");
    return result;
  }
  const { sites } = active;
  let state = await send("scan"),
    fields = proposals(state.fields, profile),
    message = "";
  if (m.action === "fill" || m.action === "apply") {
    const review = m.action === "apply";
    const entries = review ? [m.entry] : fields.filter((f) => f.ready);
    state = await send("write", {
      entries,
      review,
      instance: review ? m.instance : state.instance,
    });
    fields = proposals(state.fields, profile);
    if (state.written && active.managed) await reportFill();
    message = `${state.written} updated · ${entries.length - state.written} skipped. Review before submitting.`;
    if (review && !state.written)
      throw Error(
        "Field changed or rejected the answer. Check constraints and rescan.",
      );
  }
  return {
    fields,
    origin,
    instance: state.instance,
    message:
      message ||
      (!fields.length
        ? "No supported fields here. Open a visible form or complete protected controls manually."
        : ""),
    reviewOnly: active.reviewOnly,
    options: active.options,
    auto: sites.includes(origin),
    id: active.id,
    temporary: active.temporary,
  };
}
// A single writer orders token rotation, account boundaries and fill requests.
let pending = Promise.resolve();
chrome.runtime.onMessage.addListener((m, s, respond) => {
  pending = pending
    .then(() => handle(m, s))
    .then(respond, (e) => respond({ error: e.message }));
  return true;
});
