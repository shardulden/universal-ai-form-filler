import test from "node:test";
import assert from "node:assert/strict";
import { proposals, classify } from "../extension/src/background/match.js";
import { cleanProfile } from "../extension/src/background/profile.js";
import { sensitive } from "../extension/src/shared/privacy.js";
test("institution ambiguity and contact paraphrases", () => {
  const field = { label: "Name of institution" };
  assert.equal(proposals([field], { college: "Example" })[0].answer, "Example");
  assert(!proposals([field], { college: "C", school: "S" })[0].ready);
  for (const [label, key] of [
    ["Current qualification", "degree"],
    ["Contact email", "email"],
    ["Permanent residence", "address"],
  ])
    assert.equal(classify({ label }), key);
});
test("name concepts", () => {
  for (const label of [
    "What is your full name?",
    "Enter your legal name.",
    "Applicant's name.",
    "Name as per official records.",
  ])
    assert.equal(classify({ label }), "fullName");
});
test("semantic and unrelated questions", () => {
  assert.equal(classify({ label: "When were you born?" }), "birth");
  for (const label of [
    "Emergency contact name",
    "Father’s email",
    "Name your goals",
  ])
    assert.equal(classify({ label }), undefined);
});
test("review fallback and duplicate protection", () => {
  const a = proposals(
    ["Email", "City", "City", "Unknown"].map((label) => ({ label })),
    { city: "Rome", email: "a@example.org" },
  );
  assert.deepEqual(
    a.map((f) => f.ready),
    [true, false, false, false],
  );
  assert(a[3].canAsk);
});
test("private fields rejected", () => {
  for (const label of [
    "one-time-code",
    "password",
    "Card number",
    "cc-exp",
    "cvv",
    "login",
    "SSN",
    "payment",
    "passport",
    "bank account",
  ]) {
    assert(sensitive(label));
    assert.throws(() =>
      cleanProfile({ custom: [{ label, value: "example" }] }),
    );
  }
});
