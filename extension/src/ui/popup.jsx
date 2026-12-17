import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Globe,
  Settings,
  UserRound,
  ScanLine,
  WandSparkles,
  ListChecks,
} from "lucide-react";
import { Brand, Privacy, request } from "./common";
import Account from "./Account";
function Popup() {
  const [user, identify] = useState(null);
  const [state, set] = useState({ fields: [] }),
    [error, fail] = useState(""),
    [busy, wait] = useState(true);
  async function run(action) {
    wait(true);
    fail("");
    try {
      const [tab] = await chrome.tabs.query({
        active: true,
        currentWindow: true,
      });
      if (!/^https?:/.test(tab?.url || ""))
        throw Error("Open a regular web page to scan a form.");
      const origin = new URL(tab.url).origin;
      const result = await request(action, {
        tab: tab.id,
        origin,
        id: state.id,
      });
      set({ ...result, origin, tab: tab.id });
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    request("workspace").then(
      (data) => {
        identify(data);
        if (!data.locked) run("scan");
      },
      (e) => {
        fail(e.message);
        wait(false);
      },
    );
  }, []);
  async function toggle() {
    try {
      const { origin, tab, auto } = state,
        u = new URL(origin);
      if (
        !auto &&
        !(await chrome.permissions.request({
          origins: [`${u.protocol}//${u.hostname}/*`],
        }))
      )
        throw Error("Site permission declined.");
      await request("site", { origin, enabled: !auto, id: state.id });
      await chrome.tabs.sendMessage(
        tab,
        { command: "refreshAuto" },
        { frameId: 0 },
      );
      await run("scan");
    } catch (e) {
      fail(e.message);
    }
  }
  function open(view) {
    chrome.tabs.create({
      url: `dashboard.html?tab=${state.tab || ""}#${view}`,
    });
  }
  const fields = state.fields,
    total = fields.length,
    filled = fields.filter((f) => f.value).length,
    missing = fields.filter((f) => !f.value && !f.ready).length;
  if (user?.locked)
    return (
      <main className="popup">
        <Brand />
        <Account data={user} commit={identify} notify={fail} />
      </main>
    );
  return (
    <main className="popup">
      <Brand />
      {user?.options?.announcement && (
        <p className="notice">{user.options.announcement}</p>
      )}
      {user?.reviewOnly && <p>Review-only mode · Apply individual answers.</p>}
      <section>
        <small className="note">
          <Globe size={15} />
          {state.origin || "Current site"}
        </small>
        <h2>
          {busy ? "Scanning…" : total ? "Form detected" : "No form detected"}
        </h2>
        <div className="stats">
          {[
            ["Detected", total],
            ["Filled", filled],
            ["Missing", missing],
          ].map(([label, n]) => (
            <div key={label}>
              <b>{n}</b>
              {label}
            </div>
          ))}
        </div>
        <progress
          aria-label="Form progress"
          max={total || 1}
          value={busy ? undefined : filled}
        />
        {state.message && <p role="status">{state.message}</p>}
        {error && <p role="alert">{error}</p>}
        <button
          className="primary"
          disabled={busy || !total || user?.reviewOnly}
          onClick={() => run("fill")}
        >
          <WandSparkles />
          {busy ? "Working…" : "Autofill"}{" "}
          {!busy && (total - filled - missing || "")}
        </button>
        <div className="row">
          <button disabled={!total || busy} onClick={() => open("review")}>
            <ListChecks />
            Review answers
          </button>
          <button disabled={busy} onClick={() => run("scan")}>
            <ScanLine />
            Scan
          </button>
        </div>
        {state.origin &&
          !user?.reviewOnly &&
          user?.options?.automatic !== false &&
          !state.temporary &&
          (state.origin.startsWith("https:") ||
            ["localhost", "127.0.0.1"].includes(
              new URL(state.origin).hostname,
            )) && (
            <div>
              <p style={{ marginTop: 14 }}>
                Enable only on trusted sites. Pages can read answers
                immediately.
              </p>
              <button onClick={toggle}>
                {state.auto
                  ? "Disable automatic filling"
                  : "Always fill on this site"}
              </button>
            </div>
          )}
      </section>
      <div className="row">
        <button onClick={() => open("profile")}>
          <UserRound />
          My profile
        </button>
        <button onClick={() => open("settings")}>
          <Settings />
          Settings
        </button>
      </div>
      <div className="row">
        <button onClick={() => open("account")}>Account & sync</button>
        {(user?.email || (!user && error)) && (
          <button
            onClick={() => request("logout").catch((e) => fail(e.message))}
          >
            Sign out
          </button>
        )}
      </div>
      <Privacy />
    </main>
  );
}
createRoot(document.getElementById("root")).render(<Popup />);
