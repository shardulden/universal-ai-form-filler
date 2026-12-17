import { norm } from "../shared/privacy.js";
import { visible } from "./scan.js";
function set(el, key, value) {
  // Use the platform setter rather than an instance setter tracked by React.
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : el instanceof HTMLSelectElement
        ? HTMLSelectElement.prototype
        : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, key).set.call(el, value);
  for (const name of ["input", "change"])
    el.dispatchEvent(new Event(name, { bubbles: true, composed: true }));
}
export function apply(field, nodes, answer) {
  if (!answer?.trim() || field.manual || !nodes?.every(visible)) return false;
  let [el] = nodes;
  if (field.kind === "checkbox") {
    if (!/^(yes|no)$/i.test(answer) || el.indeterminate) return false;
    const checked = /yes/i.test(answer);
    set(el, "checked", checked);
    return el.checked === checked;
  }
  if (field.options) {
    const idx = field.options.findIndex((o) => norm(o) === norm(answer));
    if (
      idx < 0 ||
      field.options.filter((o) => norm(o) === norm(answer)).length !== 1
    )
      return false;
    if (field.kind === "radio") {
      el = nodes[idx];
      set(el, "checked", true);
      return el.checked;
    }
    const option = (el.list || el).options[idx];
    if (!option?.value || option.matches(":disabled")) return false;
    answer = option.value;
  }
  const probe = el.cloneNode(true);
  probe.value = answer;
  if (
    probe.value !== answer ||
    !probe.validity.valid ||
    (el.maxLength >= 0 && answer.length > el.maxLength) ||
    (el.minLength > 0 && answer.length < el.minLength)
  )
    return false;
  if (el.validity.customError) return false;
  set(el, "value", answer);
  return el.value === answer && el.validity.valid;
}
