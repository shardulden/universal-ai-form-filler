import React from "react";
import { Layers, ShieldCheck } from "lucide-react";
import "./style.css";
export function Brand() {
  return (
    <header>
      <span className="mark">
        <Layers size={23} />
      </span>
      Universal AI Form Filler
    </header>
  );
}
export function Privacy() {
  return (
    <small className="note">
      <ShieldCheck size={16} /> Review first · You submit
    </small>
  );
}
export async function request(action, payload = {}) {
  const r = await chrome.runtime.sendMessage({ action, ...payload });
  if (!r || r.error) throw Error(r?.error || "Refresh the form and try again.");
  return r;
}
export function theme(value) {
  document.documentElement.dataset.theme = value;
}
chrome.storage.local.get({ theme: "system" }).then((s) => theme(s.theme));
chrome.storage.local.onChanged.addListener((c) => {
  if (c.theme) theme(c.theme.newValue || "system");
});
chrome.storage.session.onChanged.addListener((c) => {
  if (c.boundary) location.reload();
  if (c.snapshot?.newValue) theme(c.snapshot.newValue.theme);
});
chrome.storage.session.get("snapshot").then(({ snapshot }) => {
  if (snapshot) theme(snapshot.theme);
});
