export function pattern(origin) {
  const u = new URL(origin);
  return `${u.protocol}//${u.hostname}/*`;
}
async function sync(sites) {
  const matches = [...new Set(sites.map(pattern))];
  const current = await chrome.scripting.getRegisteredContentScripts({
    ids: ["site-auto"],
  });
  if (!matches.length) {
    if (current.length)
      await chrome.scripting.unregisterContentScripts({ ids: ["site-auto"] });
    return;
  }
  const scripts = [
    {
      id: "site-auto",
      matches,
      js: ["content.js"],
      runAt: "document_idle",
      persistAcrossSessions: true,
    },
  ];
  if (current.length) await chrome.scripting.updateContentScripts(scripts);
  else await chrome.scripting.registerContentScripts(scripts);
}
export async function siteChange(origin, enabled) {
  const { sites = [] } = await chrome.storage.local.get("sites");
  const next = sites.filter((site) => site !== origin);
  const origins = [pattern(origin)];
  if (enabled) {
    if (!(await chrome.permissions.contains({ origins })))
      throw Error("Grant site permission first.");
    next.push(origin);
  }
  await sync(next);
  await chrome.storage.local.set({ sites: next });
  if (
    !enabled &&
    !chrome.runtime.getManifest().host_permissions?.includes(origins[0]) &&
    !next.some((site) => pattern(site) === origins[0])
  )
    await chrome.permissions.remove({ origins });
  return { auto: enabled };
}
chrome.permissions.onRemoved.addListener(async () => {
  const { sites = [] } = await chrome.storage.local.get("sites"),
    next = [];
  for (const site of sites)
    if (await chrome.permissions.contains({ origins: [pattern(site)] }))
      next.push(site);
  await chrome.storage.local.set({ sites: next });
  await sync(next);
});

// Cloud opt-ins are scoped to one sign-in. Never change local-profile grants.
export async function cloudSites(sites) {
  const id = "cloud-session";
  const registered = await chrome.scripting.getRegisteredContentScripts({
    ids: [id],
  });
  if (!sites.length) {
    if (registered.length)
      await chrome.scripting.unregisterContentScripts({ ids: [id] });
    await chrome.storage.session.remove("allowedSites");
    return;
  }
  const matches = [...new Set(sites.map(pattern))];
  if (!(await chrome.permissions.contains({ origins: matches })))
    throw Error("Grant site permission first.");
  const scripts = [
    {
      id,
      matches,
      js: ["content.js"],
      runAt: "document_idle",
      persistAcrossSessions: false,
    },
  ];
  if (registered.length) await chrome.scripting.updateContentScripts(scripts);
  else await chrome.scripting.registerContentScripts(scripts);
  await chrome.storage.session.set({ allowedSites: sites });
}
