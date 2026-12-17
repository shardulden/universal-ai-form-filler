import { endpoints } from "./cloud.js";

// The backend receives a bearer token and fixed event names only. It never
// receives a site's URL, DOM labels, or answers as part of these operations.
export async function platform(session, route = "access") {
  const { managed, aiOrigin } = await endpoints();
  if (!managed) return null;
  if (!session || !aiOrigin)
    throw Error("Sign in to your managed account first.");
  let response;
  try {
    response = await fetch(`${aiOrigin}/${route}`, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(9000),
      headers: {
        Authorization: `Bearer ${session.access}`,
        "Content-Type": "application/json",
      },
      body: "{}",
    });
  } catch {
    throw Error("Account service unavailable. Reconnect and try again.");
  }
  if (!response.ok) {
    const error = Error(
      response.status === 429
        ? "Too many requests. Please wait."
        : response.status >= 500
          ? "Account service unavailable. Try again."
          : "Account inactive or session revoked. Sign in again or contact the owner.",
    );
    error.denied = [401, 403].includes(response.status);
    throw error;
  }
  const data = await response.json();
  if (
    route === "access" &&
    (data.uid !== session.uid || !data.options || data.owner !== false)
  ) {
    const error = Error("Use an active member account in this extension.");
    error.denied = true;
    throw error;
  }
  return data;
}
