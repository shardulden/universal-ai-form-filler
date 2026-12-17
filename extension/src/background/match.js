import { labels } from "../shared/schema.js";
import { norm, sensitive } from "../shared/privacy.js";
const concepts = {
  fullName:
    "name|legal name|applicant name|applicant s name|name as per official records|name as on official records|full legal name|fullname",
  firstName: "given name|forename|firstname",
  lastName: "family name|surname|lastname",
  birth: "dob|birth date|birthday|bday",
  email: "contact email|email address|e mail|e mail address",
  phone:
    "phone|mobile|mobile number|contact number|telephone|tel|cell phone|tel national",
  address:
    "permanent residence|permanent address|address|home address|address line1|address line 1",
  postal: "zip|zip code|pin code|pincode|postcode",
  city: "town|address level2",
  state: "province|address level1",
  country: "country name|country of residence",
  position: "job title|current job title|organization title",
  linkedin: "linkedin|linkedin profile",
  github: "github|github profile",
  portfolio: "portfolio|personal website",
  year: "year of graduation|passing year",
  university: "university name|name of university",
  degree: "current qualification|qualification|highest degree",
  skills: "technical skills",
  experience: "work experience",
};
const dictionary = new Map();
for (const [key, title] of Object.entries(labels))
  for (const term of [norm(title), ...(concepts[key] || "").split("|")])
    if (term) dictionary.set(term, key);
export function classify(f) {
  const s = norm(f.label);
  if (!s || sensitive(s)) return;
  if (dictionary.has(s)) return dictionary.get(s);
  const phrase = s
    .replace(
      /^(please )?(what is |what s |enter |provide |type |tell us |select )?(your |the )?/,
      "",
    )
    .replace(/ (required|optional)$/, "");
  if (dictionary.has(phrase)) return dictionary.get(phrase);
  if (
    /^(how can we reach you by email|where should we send email updates)$/.test(
      phrase,
    )
  )
    return "email";
  if (
    /^(where do you live city|which city do you live in|city of residence)$/.test(
      phrase,
    )
  )
    return "city";
  if (/^(when were you born|on what date were you born)$/.test(phrase))
    return "birth";
  if (/^(field\d+|input\d+|unlabelled field)$/.test(s))
    return dictionary.get(norm(f.autocomplete));
}
export function proposals(fields, profile) {
  const keys = fields.map((f) => {
      if (["name of institution", "institution name"].includes(norm(f.label))) {
        const institutions = ["school", "college", "university"].filter(
          (k) => profile[k],
        );
        return institutions.length === 1 ? institutions[0] : undefined;
      }
      return classify(f);
    }),
    counts = new Map();
  const buckets = fields.map((f, i) => keys[i] || norm(f.label));
  for (const bucket of buckets)
    counts.set(bucket, (counts.get(bucket) || 0) + 1);
  return fields.map((f, i) => {
    const key = keys[i],
      custom = profile.custom?.find((c) => norm(c.label) === norm(f.label));
    const answer = custom?.value || profile[key] || "";
    const duplicate = counts.get(buckets[i]) > 1;
    const ok =
      !f.manual &&
      !duplicate &&
      !!answer &&
      !f.value &&
      !["birth", "gender"].includes(key) &&
      (f.kind !== "checkbox" || (custom && /^yes$/i.test(answer))) &&
      (!f.options || f.options.some((o) => norm(o) === norm(answer)));
    return {
      ...f,
      answer,
      source: custom ? "Custom" : labels[key],
      ready: !!ok,
      duplicate,
      canAsk: !answer && !f.manual && !f.value && !sensitive(f.label),
    };
  });
}
