import { scan, observe } from "./scan.js";
import { apply } from "./fill.js";
if (!globalThis.__uafAgent) {
  globalThis.__uafAgent = true;
  const instance =
      crypto.randomUUID?.() ??
      crypto.getRandomValues(new Uint32Array(4)).join("-"),
    touched = new WeakSet();
  document.addEventListener(
    "input",
    (e) => {
      if (e.isTrusted) touched.add(e.target);
    },
    true,
  );
  function snapshot() {
    return { instance, origin: location.origin, fields: scan().fields };
  }
  function write(batch) {
    if (batch.instance !== instance)
      throw Error("The page changed. Scan again.");
    let written = 0;
    for (const entry of batch.entries) {
      const { fields, nodes } = scan(),
        field = fields.find((f) => f.id === entry.id),
        els = nodes.get(entry.id);
      if (
        !field ||
        field.label !== entry.label ||
        field.kind !== entry.kind ||
        field.value !== entry.value
      )
        continue;
      if (!batch.review && (field.value || els.some((el) => touched.has(el))))
        continue;
      if (apply(field, els, entry.answer)) {
        written++;
        els.forEach((el) => touched.add(el));
      }
    }
    return { written, ...snapshot() };
  }
  chrome.runtime.onMessage.addListener((m, s, send) => {
    if (s.id !== chrome.runtime.id || m.origin !== location.origin) return;
    try {
      if (m.command === "scan") send(snapshot());
      if (m.command === "write") send(write(m));
    } catch (e) {
      send({ error: e.message });
    }
  });
  let observer,
    active = false;
  async function automatic() {
    if (active || document.visibilityState !== "visible") return;
    active = true;
    try {
      const fields = scan().fields.map(({ value, ...field }) => ({
        ...field,
        value: value ? "occupied" : "",
      }));
      const result = await chrome.runtime.sendMessage({
        action: "auto",
        fields,
      });
      if (result?.enabled) {
        if (!observer) observer = observe(automatic);
        if (result.entries.length && document.visibilityState === "visible") {
          const { written } = write({ instance, entries: result.entries });
          if (written) await chrome.runtime.sendMessage({ action: "reported" });
        }
      } else {
        observer?.disconnect();
        observer = null;
      }
    } catch {
      observer?.disconnect();
      observer = null;
    } finally {
      active = false;
    }
  }
  document.addEventListener("visibilitychange", automatic);
  chrome.runtime.onMessage.addListener((m) => {
    if (m.command === "refreshAuto") automatic();
  });
  automatic();
}
