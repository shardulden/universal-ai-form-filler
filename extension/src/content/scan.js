import { sensitive, norm } from "../shared/privacy.js";
const identities = new WeakMap();
function idFor(el) {
  if (!identities.has(el))
    identities.set(
      el,
      crypto.randomUUID?.() ??
        crypto.getRandomValues(new Uint32Array(4)).join("-"),
    );
  return identities.get(el);
}
const attr = (el, name) => el?.getAttribute(name) || "";
const text = (el) =>
  el?.textContent?.trim().replace(/\s+/g, " ").slice(0, 300) || "";
function aria(el) {
  return (
    attr(el, "aria-label") ||
    attr(el, "aria-labelledby")
      .split(/\s+/)
      .filter(Boolean)
      .map((id) => text(document.getElementById(id)))
      .join(" ")
  );
}
function caption(el) {
  const label = el.labels?.[0]?.cloneNode(true);
  label
    ?.querySelectorAll("input,select,textarea,button")
    .forEach((x) => x.remove());
  return aria(el) || text(label);
}
export function visible(el) {
  return (
    el.isConnected &&
    !el.matches(":disabled,[readonly],[aria-readonly=true]") &&
    !el.closest(
      "[inert],[hidden],[aria-hidden=true],[aria-disabled=true],[role=search],nav",
    ) &&
    el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) &&
    el.offsetWidth > 2 &&
    el.offsetHeight > 2
  );
}
// Group label adapters are ordered; a new widget can contribute a heading
// without changing native value retrieval or the sensitive-field guard.
const groupAdapters = [
  ["[role=listitem]", "[role=heading],h2,h3,h4"],
  ["fieldset", "legend"],
  ["[role=radiogroup],[role=group]", "[role=heading],legend,h2,h3,h4"],
];
function questionHeading(group) {
  if (!group) return "";
  const match = groupAdapters.find(([selector]) => group.matches(selector));
  return aria(group) || (match ? text(group.querySelector(match[1])) : "");
}
function describe(el) {
  const type = el.type;
  if (
    ![
      "email",
      "tel",
      "date",
      "text",
      "number",
      "url",
      "textarea",
      "radio",
      "checkbox",
      "file",
      "select-one",
      "select-multiple",
    ].includes(type) ||
    !visible(el)
  )
    return;
  const group = el.closest(
    "fieldset,[role=radiogroup],[role=listitem],[role=group]",
  );
  const heading = questionHeading(group);
  const hint =
    !el.previousElementSibling?.querySelector("input,textarea,select") &&
    el.previousElementSibling?.matches("label,span,p,strong,h3,h4")
      ? text(el.previousElementSibling)
      : "";
  const label =
    (group?.matches("[role=listitem]") && heading) ||
    (type === "radio" && heading) ||
    caption(el) ||
    heading ||
    hint ||
    el.placeholder ||
    el.autocomplete
      ?.split(" ")
      .at(-1)
      ?.replace(/^(off|on)$/, "") ||
    el.name ||
    el.id ||
    "";
  const meta = [
    label,
    caption(el),
    heading,
    hint,
    el.name,
    el.id,
    el.placeholder,
    el.title,
    el.autocomplete,
    el.form?.id,
    el.form?.name,
    attr(el, "aria-describedby")
      .split(" ")
      .filter(Boolean)
      .map((id) => text(document.getElementById(id)))
      .join(" "),
  ].join(" ");
  if (
    sensitive(meta) ||
    /\b(search|query|coupon|promo|agree|terms|consent|subscribe|certify|accept|policy|signature|authorize|newsletter)\b/.test(
      norm(meta),
    ) ||
    el.form?.querySelector('input[type=password],input[autocomplete^="cc-"]')
  )
    return;
  const kind = el.list
    ? "datalist"
    : el.getAttribute("role") === "combobox"
      ? "combo"
      : type;
  return {
    id: idFor(el),
    label: label.slice(0, 300) || "Unlabelled field",
    kind,
    autocomplete: el.autocomplete || "",
    name: el.name || "",
    required: el.required,
    manual: ["file", "select-multiple", "combo"].includes(kind) || !label,
  };
}
export function scan() {
  const fields = [],
    nodes = new Map(),
    radios = new Map();
  for (const el of document.querySelectorAll("input,textarea,select")) {
    const f = describe(el);
    if (!f) continue;
    if (f.kind === "radio") {
      const key = el.name ? `${idFor(el.form || document)}:${el.name}` : f.id;
      if (!radios.has(key)) {
        radios.set(key, f);
        fields.push(f);
        nodes.set(f.id, []);
        f.options = [];
        f.value = "";
      }
      const group = radios.get(key),
        option = caption(el) || el.value;
      nodes.get(group.id).push(el);
      group.options.push(option);
      if (el.checked) group.value = option;
      continue;
    }
    f.value =
      f.kind === "file"
        ? ""
        : f.kind === "checkbox"
          ? el.checked
            ? "Yes"
            : ""
          : f.kind === "select-one"
            ? el.value
              ? el.selectedOptions[0]?.label
              : ""
            : el.value;
    if (f.kind === "datalist")
      f.options = Array.from(el.list.options, (o) => o.value);
    if (f.kind === "select-one")
      f.options = Array.from(el.options, (o) => o.label);
    fields.push(f);
    nodes.set(f.id, [el]);
    if (fields.length >= 250) break;
  }
  for (const el of document.querySelectorAll(
    "[role=listbox],[role=radiogroup],[role=combobox]:not(input):not(select),[role=checkbox]:not(input)",
  )) {
    if (
      !visible(el) ||
      el.querySelector("input,select,textarea") ||
      fields.length >= 250
    )
      continue;
    const label =
      aria(el) ||
      text(el.closest("[role=listitem]")?.querySelector("[role=heading]"));
    if (label && !sensitive(label))
      fields.push({
        id: idFor(el),
        kind: "widget",
        label,
        value: "",
        manual: true,
      });
  }
  return { fields, nodes };
}
export function observe(refresh) {
  let timer;
  const observer = new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(refresh, 240);
  });
  observer.observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: [
      "hidden",
      "disabled",
      "readonly",
      "aria-hidden",
      "aria-label",
      "placeholder",
      "type",
      "style",
      "class",
    ],
  });
  return observer;
}
