import { unsafeValue } from "../shared/privacy.js";
export async function suggest(ai, question, context, send = fetch) {
  if (!ai) throw Error("Connect your server in Settings first.");
  if ([question, ...Object.values(context)].some(unsafeValue))
    throw Error("Potentially sensitive content blocked.");
  const response = await send(ai.origin + "/suggest", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ai.token}`,
    },
    body: JSON.stringify({ question, context, expected_provider: ai.provider }),
    redirect: "error",
    credentials: "omit",
    signal: AbortSignal.timeout(22000),
  });
  if (!response.ok)
    throw Error(
      `Request declined (${response.status}). Check server settings and selected data.`,
    );
  const { key, draft } = await response.json();
  const answer = key && Object.hasOwn(context, key) ? context[key] : draft;
  if (
    typeof answer !== "string" ||
    !answer.trim() ||
    answer.length > 1500 ||
    unsafeValue(answer)
  )
    throw Error("No safe suggestion available.");
  return { answer, source: key ? "AI match · " + key : "AI draft" };
}
