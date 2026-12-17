import { labels } from "../shared/schema.js";
import { norm, sensitive, unsafeValue } from "../shared/privacy.js";
export function cleanProfile(p) {
  const profile = {};
  for (const key of Object.keys(labels)) {
    const value = p[key]?.trim();
    if (!value) continue;
    if (
      value.length > 1500 ||
      (key === "phone" && !/^\+?[\d() .-]{6,24}$/.test(value)) ||
      (key !== "phone" && unsafeValue(value))
    )
      throw Error(
        "Check " + labels[key] + ": invalid or potentially sensitive data.",
      );
    if (
      ["linkedin", "portfolio", "github"].includes(key) &&
      !/^https?:\/\//i.test(value)
    )
      throw Error("Use an HTTP or HTTPS profile link.");
    profile[key] = value;
  }
  const used = new Set(Object.values(labels).map(norm));
  profile.custom = (p.custom || []).map((c) => {
    const label = c.label.trim(),
      value = c.value.trim();
    if (
      !norm(label) ||
      !value ||
      sensitive(label) ||
      unsafeValue(value) ||
      used.has(norm(label)) ||
      label.length > 160 ||
      value.length > 1500
    )
      throw Error(
        "Check custom answers for duplicates, sensitive data or blanks.",
      );
    used.add(norm(label));
    return { label, value };
  });
  return profile;
}
