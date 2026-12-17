import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Layers,
  LayoutGrid,
  Users,
  Sparkles,
  SlidersHorizontal,
  ChartColumn,
  ShieldCheck,
  UserRound,
} from "lucide-react";
const pages = {
  Overview: LayoutGrid,
  Members: Users,
  "AI settings": Sparkles,
  Analytics: ChartColumn,
  Platform: SlidersHorizontal,
  Security: ShieldCheck,
  Account: UserRound,
};
async function api(path, body) {
  const response = await fetch(
    "/admin/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if ([401, 403].includes(response.status)) location.replace("/login");
  const result = await response.json();
  if (!response.ok) throw Error(result.detail || "Request failed");
  return result;
}
const when = (s) => (s ? new Date(s).toLocaleString() : "—");
function Table({ columns, rows }) {
  return (
    <section className="scroll">
      <table>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p>No activity yet.</p>}
    </section>
  );
}
function Options({ initial, ai, run }) {
  const [state, set] = useState(initial);
  const change = (key, val) => set({ ...state, [key]: val });
  const flags = ai
    ? {
        ai: "Enable external AI",
        drafts: "Allow verbatim drafts from selected facts",
      }
    : {
        automatic: "Allow trusted-device automatic filling",
        google: "Enable Google Forms",
        custom: "Enable custom answers",
      };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        run("settings", state);
      }}
    >
      {ai ? (
        <>
          <label>
            Provider
            <select
              value={state.provider}
              onChange={(e) =>
                set({
                  ...state,
                  provider: e.target.value,
                  model:
                    e.target.value === "openai"
                      ? "gpt-4.1-mini"
                      : "gemini-2.5-flash",
                })
              }
            >
              <option value="openai">OpenAI</option>
              <option value="gemini">Gemini</option>
            </select>
          </label>
          <label>
            Model
            <input
              required
              value={state.model}
              onChange={(e) => change("model", e.target.value)}
            />
          </label>
          <label>
            Requests per user / UTC day
            <input
              type="number"
              min="0"
              max="1000"
              required
              value={state.daily}
              onChange={(e) => change("daily", Number(e.target.value))}
            />
          </label>
        </>
      ) : (
        <label>
          Extension announcement
          <textarea
            maxLength={300}
            value={state.announcement}
            onChange={(e) => change("announcement", e.target.value)}
          />
        </label>
      )}
      {Object.entries(flags).map(([k, v]) => (
        <label className="toggle" key={k}>
          <input
            type="checkbox"
            checked={state[k]}
            onChange={(e) => change(k, e.target.checked)}
          />
          {v}
        </label>
      ))}
      <button>Save settings</button>
    </form>
  );
}
function App() {
  const [page, go] = useState("Overview"),
    [data, set] = useState(),
    [message, show] = useState(""),
    [busy, wait] = useState(false),
    [filter, search] = useState("");
  async function run(path, body = {}) {
    wait(true);
    show("");
    try {
      if (path) {
        await api(path, body);
        if (path.startsWith("logout")) {
          location.replace("/login");
          return;
        }
        show("Change saved.");
      }
      set(await api("data"));
    } catch (e) {
      show(e.message);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    run();
  }, []);
  const users = data?.users || [],
    suspended = users.filter((u) => u.suspended).length;
  const cards = {
    "Registered members": users.length,
    Active: users.filter((u) => u.confirmed && !u.suspended).length,
    Suspended: suspended,
    "Reported fills": data?.totals.fill || 0,
    "AI requests": data?.totals.ai || 0,
    "AI errors": data?.totals.ai_error || 0,
  };
  return (
    <div className="shell">
      <aside>
        <h3>
          <Layers /> Universal
        </h3>
        <small>OWNER CONSOLE</small>
        <nav>
          {Object.entries(pages).map(([key, Icon]) => (
            <button
              className={key === page ? "selected" : ""}
              key={key}
              onClick={() => {
                go(key);
                show("");
              }}
            >
              <Icon />
              {key}
            </button>
          ))}
        </nav>
        <button onClick={() => run("logout/local")}>Sign out</button>
      </aside>
      <main>
        <header>
          <div>
            <small>{data ? "● ONLINE · API CONNECTED" : "CONNECTING"}</small>
            <h1>{page}</h1>
          </div>
          <button disabled={busy} onClick={() => run()}>
            Refresh
          </button>
        </header>
        <p role="status">{message}</p>
        {data && (
          <fieldset disabled={busy}>
            {page === "Overview" && (
              <>
                <div className="cards">
                  {Object.entries(cards).map(([k, v]) => (
                    <section key={k}>
                      {k}
                      <strong>{v}</strong>
                    </section>
                  ))}
                </div>
                <h2>Recent activity</h2>
              </>
            )}
            {["Overview", "Security"].includes(page) && (
              <Table
                columns={["Time", "Event", "Actor", "Target"]}
                rows={data.events
                  .slice(0, page === "Overview" ? 8 : 100)
                  .map((e) => [
                    when(e.happened),
                    e.event,
                    e.actor || "System",
                    e.target || "—",
                  ])}
              />
            )}
            {page === "Analytics" && (
              <Table
                columns={[
                  "UTC date",
                  "Reported fills",
                  "AI requests",
                  "AI errors",
                ]}
                rows={data.days.map((d) => [d.day, d.fills, d.ai, d.errors])}
              />
            )}
            {page === "Members" && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    run("invite", { email: e.target.elements.email.value });
                    e.target.reset();
                  }}
                >
                  <label>
                    Invite a member
                    <input name="email" type="email" required />
                  </label>
                  <button>Send invitation</button>
                </form>
                <input
                  placeholder="Filter by email"
                  value={filter}
                  onChange={(e) => search(e.target.value)}
                />
                <Table
                  columns={[
                    "Member",
                    "State",
                    "Created",
                    "Last activity",
                    "Actions",
                  ]}
                  rows={users
                    .filter((u) =>
                      u.email.toLowerCase().includes(filter.toLowerCase()),
                    )
                    .map((u) => [
                      u.email,
                      u.suspended
                        ? "Suspended"
                        : u.confirmed
                          ? "Active"
                          : "Invited",
                      when(u.created),
                      when(u.last),
                      <div className="actions">
                        {[
                          u.suspended ? "activate" : "suspend",
                          "revoke",
                          "reset",
                        ].map((op) => (
                          <button
                            key={op}
                            onClick={() => {
                              if (confirm(`${op} · ${u.email}?`))
                                run(`users/${u.id}/${op}`);
                            }}
                          >
                            {op}
                          </button>
                        ))}
                      </div>,
                    ])}
                />
              </>
            )}
            {["AI settings", "Platform"].includes(page) && (
              <Options
                key={page + JSON.stringify(data.options)}
                initial={data.options}
                ai={page === "AI settings"}
                run={run}
              />
            )}
            {page === "Account" && (
              <>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    run("password", {
                      password: e.target.elements.password.value,
                    });
                    e.target.reset();
                  }}
                >
                  <label>
                    New password
                    <input
                      required
                      minLength={12}
                      type="password"
                      name="password"
                      autoComplete="new-password"
                    />
                  </label>
                  <button>Change password</button>
                </form>
                <label className="toggle">
                  <input
                    type="checkbox"
                    defaultChecked={localStorage.compact === "yes"}
                    onChange={(e) => {
                      localStorage.compact = e.target.checked ? "yes" : "no";
                      document.body.dataset.compact = localStorage.compact;
                    }}
                  />
                  Compact tables
                </label>
                <button onClick={() => run("logout/global")}>
                  Sign out all owner sessions
                </button>
              </>
            )}
          </fieldset>
        )}
      </main>
    </div>
  );
}
document.body.dataset.compact = localStorage.compact;
createRoot(document.querySelector("#root")).render(<App />);
