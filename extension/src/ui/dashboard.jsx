import Account from "./Account";
import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import { UserRound, Settings2, ListChecks, Cloud } from "lucide-react";
import { Brand, Privacy, request, theme } from "./common";
import Profile from "./Profile";
import Settings from "./Settings";
import Review from "./Review";
const pages = {
  account: ["Account", Cloud, "Manage your sign-in and device."],
  profile: [
    "My profile",
    UserRound,
    "Add only the details you want to reuse. All fields are optional.",
  ],
  review: [
    "Review answers",
    ListChecks,
    "Check each answer before applying it to your page.",
  ],
  settings: [
    "Settings",
    Settings2,
    "Manage access, appearance and AI assistance.",
  ],
};
function Dashboard() {
  const [view, go] = useState(location.hash.slice(1) || "profile"),
    [data, set] = useState(null),
    [msg, notify] = useState("");
  const dirty = useRef(false),
    [error, fail] = useState("");
  function commit(next) {
    dirty.current = false;
    theme(next.theme);
    set(next);
    fail("");
  }
  async function refresh(quiet = false) {
    try {
      const next = await request("workspace", { force: true });
      if (!quiet || !dirty.current) commit(next);
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    if (!data?.email) return;
    const tick = () => {
      if (!document.hidden && !dirty.current) refresh(true);
    };
    const timer = setInterval(tick, 30000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, [data?.id]);
  useEffect(() => {
    refresh();
    window.onhashchange = () => {
      dirty.current = false;
      if (location.hash === "#profile") refresh(true);
      notify("");
      go(location.hash.slice(1));
    };
  }, []);
  useEffect(() => {
    if (msg) {
      const id = setTimeout(() => notify(""), 4200);
      return () => clearTimeout(id);
    }
  }, [msg]);
  async function save(p) {
    try {
      commit(
        await request("save", {
          id: data.id,
          revision: data.revision,
          profile: p,
        }),
      );
      notify(
        data.email ? "Profile saved to cloud" : "Profile saved on this device",
      );
    } catch (e) {
      fail(e.message);
    }
  }
  async function erase() {
    if (
      confirm(
        data.email
          ? "Delete all profile answers on every synced device?"
          : "Delete this profile and all custom answers?",
      )
    ) {
      try {
        await request("erase", { id: data.id, revision: data.revision });
        location.reload();
      } catch (e) {
        fail(e.message);
      }
    }
  }
  const [title, , intro] = pages[view] || pages.profile;
  if (data?.locked)
    return (
      <main>
        <Brand />
        <Account {...{ data, commit, notify }} />
      </main>
    );
  return (
    <div className="layout">
      <aside>
        <Brand />
        <nav>
          {Object.entries(pages).map(([id, [label, Icon]]) => (
            <a href={"#" + id} key={id} className={view === id ? "active" : ""}>
              <Icon />
              {label}
            </a>
          ))}
        </nav>
        <Privacy />
      </aside>
      <main>
        <small>
          {data?.email
            ? data.temporary
              ? "CLOUD · TEMPORARY"
              : "CLOUD · PRIVATE DEVICE"
            : "LOCAL WORKSPACE"}
        </small>
        <h1>{title}</h1>
        <p>{intro}</p>
        {error && (
          <section>
            <p role="alert">{error}</p>
            <button onClick={() => location.reload()}>
              Reload and discard edits
            </button>
            <button onClick={() => request("logout")}>
              Sign out & clear cache
            </button>
          </section>
        )}
        {data &&
          (view === "account" ? (
            <Account {...{ data, commit, notify }} />
          ) : view === "settings" ? (
            <Settings {...{ refresh, data, notify, commit }} />
          ) : view === "review" ? (
            <Review key={data.revision} data={data} />
          ) : (
            <div onChange={() => (dirty.current = true)}>
              <Profile
                key={data.revision}
                initial={data.profile}
                save={save}
                erase={erase}
              />
            </div>
          ))}
        {msg && <output>{msg}</output>}
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<Dashboard />);
