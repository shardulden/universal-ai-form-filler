import React, { useState, useEffect } from "react";
import { request } from "./common";

const names = {
  login: "Sign in",
  register: "Register",
  recover: "Send recovery code",
  reset: "Reset password",
  invite: "Accept invitation",
};
export default function Account({ data, commit, notify }) {
  const [mode, change] = useState("login"),
    [busy, wait] = useState(false),
    [message, show] = useState(""),
    [server, set] = useState(null);
  useEffect(() => {
    request("config").then(set, (e) => show(e.message));
  }, []);
  async function run(action, params = {}) {
    wait(true);
    show("");
    try {
      if (!data.email) {
        if (!server?.supabase)
          throw Error("Cloud is not configured. See docs/cloud.md for setup.");
        const origins = [server.supabase, server.aiOrigin]
          .filter(Boolean)
          .map((x) => `https://${new URL(x).hostname}/*`);
        if (!(await chrome.permissions.request({ origins })))
          throw Error("Cloud permission declined.");
      }
      const result = await request(action, {
        ...params,
        id: data.id,
        revision: data.revision,
      });
      if (result.id) commit(result);
      if (action === "recover") change("reset");
      if (action === "reset" || action === "register" || action === "invite")
        change("login");
      if (action === "password") notify("Password updated");
      show(result.notice || "");
    } catch (e) {
      show(e.message);
    } finally {
      wait(false);
    }
  }
  function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const params = Object.fromEntries(new FormData(form));
    params.trusted = params.trusted === "on";
    for (const name of ["password", "code"])
      if (form.elements[name]) form.elements[name].value = "";
    run(data.email ? "password" : mode, params);
  }
  return (
    <section className="account">
      <small>
        {data.email
          ? data.temporary
            ? "SHARED DEVICE"
            : "TRUSTED DEVICE"
          : data.managed
            ? "MEMBER ACCESS"
            : "SUPABASE ACCOUNT"}
      </small>
      <h2>{data.email || names[mode]}</h2>
      {data.email ? (
        <>
          <p>
            Profile and theme sync across devices. Site access stays on this
            computer.
          </p>
          <button disabled={busy} onClick={() => run("logout")}>
            Sign out & clear cache
          </button>
          {data.hasLocal && (
            <section>
              <h2>Separate local profile</h2>
              <p>
                Only import your own data. Import copies this computer’s profile
                and theme to an empty account.
              </p>
              {!data.revision && !data.temporary && (
                <button
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        "Upload this device’s local profile to this account?",
                      )
                    )
                      run("importLocal");
                  }}
                >
                  Import local profile
                </button>
              )}
              {!data.temporary && (
                <button
                  className="danger"
                  onClick={() => {
                    if (
                      confirm(
                        "Delete the original local profile from this computer?",
                      )
                    )
                      run("dropLocal");
                  }}
                >
                  Remove local copy
                </button>
              )}
            </section>
          )}
          <form autoComplete="off" onSubmit={submit}>
            <label>
              New password
              <input
                required
                name="password"
                type="password"
                minLength={10}
                autoComplete="new-password"
              />
            </label>
            <button disabled={busy}>Change password</button>
          </form>
        </>
      ) : (
        <>
          <p>
            {data.managed
              ? "Use your invitation to set a password, then sign in."
              : "Sync your answers and appearance. Your existing local profile stays separate."}
          </p>
          <form onSubmit={submit} autoComplete="off">
            <label>
              Account email
              <input required type="email" name="email" maxLength={254} />
            </label>
            {["reset", "invite"].includes(mode) && (
              <label>
                {mode === "invite" ? "Invitation code" : "Recovery code"}
                <input required name="code" inputMode="numeric" />
              </label>
            )}
            {mode !== "recover" && (
              <label>
                {["reset", "invite"].includes(mode)
                  ? "New password"
                  : "Password"}
                <input
                  required
                  name="password"
                  type="password"
                  minLength={mode === "login" ? 1 : 10}
                  autoComplete="off"
                />
              </label>
            )}
            {["login", "register"].includes(mode) && (
              <label className="trust">
                <input name="trusted" type="checkbox" /> Remember me on this
                private computer
              </label>
            )}
            <p>
              Leave unchecked for a temporary session. Sign out before leaving a
              shared device.
            </p>
            <button className="primary" disabled={busy || !server}>
              {names[mode]}
            </button>
          </form>
          <div className="row">
            {mode !== "login" && (
              <button onClick={() => change("login")}>Sign in</button>
            )}
            {mode === "login" && data.managed && (
              <button onClick={() => change("invite")}>
                Accept invitation
              </button>
            )}
            {mode === "login" && !data.managed && (
              <button onClick={() => change("register")}>Register</button>
            )}
            <button
              onClick={() => change(mode === "recover" ? "reset" : "recover")}
            >
              {mode === "recover" ? "Enter code" : "Forgot password?"}
            </button>
          </div>
        </>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
