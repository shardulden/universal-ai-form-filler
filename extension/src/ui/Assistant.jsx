import React, { useState } from "react";
import { labels } from "../shared/schema";
import { suggest } from "./client";
import { request } from "./common";
export function Connection({ notify }) {
  const [url, setUrl] = useState(""),
    [token, setToken] = useState("");
  async function connect() {
    try {
      const endpoint = new URL(url);
      if (
        endpoint.protocol !== "https:" ||
        endpoint.username ||
        endpoint.password ||
        token.trim().length < 32
      )
        throw Error(
          "Enter a trusted HTTPS server and a 32+ character app token.",
        );
      const allowed = await chrome.permissions.request({
        origins: [`https://${endpoint.hostname}/*`],
      });
      if (!allowed) throw Error("Permission declined.");
      await chrome.storage.session.set({
        ai: { origin: endpoint.origin, token: token.trim() },
      });
      setToken("");
      notify("Configured for this browser session");
    } catch (e) {
      notify(e.message);
    }
  }
  return (
    <section>
      <h2>Optional AI</h2>
      <p>
        Only connect your trusted server. Never enter a provider key. This
        configuration expires on browser restart.
      </p>
      <label>
        Server origin
        <input
          type="url"
          placeholder="https://localhost:8443"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
      </label>
      <label>
        Application token
        <input
          type="password"
          autoComplete="off"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
      </label>
      <div className="row">
        <button onClick={connect}>Connect</button>
        <button
          onClick={async () => {
            await chrome.storage.session.remove("ai");
            notify("Session cleared");
          }}
        >
          Disconnect
        </button>
      </div>
    </section>
  );
}
export function Assistant({ profile, question, accept, id, provider }) {
  const [context, set] = useState({}),
    [status, show] = useState(""),
    [busy, wait] = useState(false);
  async function ask() {
    wait(true);
    try {
      const { ai } = await chrome.storage.session.get("ai");
      const result =
        id === "local"
          ? await suggest(ai, question, context)
          : await request("draft", { id, question, context, provider });
      accept(result.answer);
      show(result.source + " · Verify facts and edit before applying.");
    } catch (e) {
      show(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <details>
      <summary>Ask AI · optional</summary>
      <p>
        Send this question and only the checked facts to your server and{" "}
        {provider === "gemini" ? "Google Gemini" : "OpenAI"}. Select 1–5. Never
        include secrets.
      </p>
      <p>{question}</p>
      {[
        "skills",
        "certifications",
        "projects",
        "experience",
        "position",
        "academic",
        "course",
        "degree",
        "university",
        "school",
        "college",
      ]
        .filter((k) => profile[k])
        .map((k) => (
          <label key={k}>
            <input
              type="checkbox"
              onChange={(e) => {
                const next = { ...context };
                if (e.target.checked) next[labels[k]] = profile[k];
                else delete next[labels[k]];
                set(next);
              }}
            />
            {labels[k]}: {profile[k]}
          </label>
        ))}
      <button
        disabled={
          busy ||
          !Object.keys(context).length ||
          Object.keys(context).length > 5
        }
        onClick={ask}
      >
        {busy ? "Working…" : "Send selected facts"}
      </button>
      <strong role="status">{status}</strong>
    </details>
  );
}
