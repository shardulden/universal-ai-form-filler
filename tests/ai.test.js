import test from "node:test";
import assert from "node:assert/strict";
import { suggest } from "../extension/src/ui/client.js";
test("AI proposals remain drafts and only selected facts leave the client", async () => {
  const ai = { origin: "https://example.test", token: "test" },
    context = { Skills: "Python" },
    question = "What interests you?";
  const fake = async (url, request) => {
    assert.equal(url, "https://example.test/suggest");
    assert.deepEqual(JSON.parse(request.body), { question, context });
    return Response.json({ draft: "I use Python.", key: "" });
  };
  assert.equal((await suggest(ai, question, context, fake)).source, "AI draft");
  assert.equal(
    (
      await suggest(ai, question, context, async () =>
        Response.json({ key: "Skills", draft: "" }),
      )
    ).answer,
    "Python",
  );
  await assert.rejects(suggest(ai, "Password", context, fake), /sensitive/);
});
