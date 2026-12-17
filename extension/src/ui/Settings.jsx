import { request } from "./common";
import { Connection } from "./Assistant";
import React from "react";
export default function Settings({ data, refresh, notify, commit }) {
  async function change(theme) {
    try {
      commit(
        await request("theme", { theme, id: data.id, revision: data.revision }),
      );
    } catch (e) {
      notify(e.message);
    }
  }
  return (
    <>
      {data.managed && (
        <section>
          <h2>Autofill preference</h2>
          <label className="row">
            <input
              type="checkbox"
              className="choice"
              checked={!!data.reviewOnly}
              onChange={async (e) => {
                try {
                  commit(
                    await request("preference", {
                      id: data.id,
                      reviewOnly: e.target.checked,
                      revision: data.revision,
                    }),
                  );
                } catch (error) {
                  notify(error.message);
                }
              }}
            />
            Require individual review on every device
          </label>
        </section>
      )}
      <section>
        <h2>Appearance</h2>
        <label>
          Theme
          <select value={data.theme} onChange={(e) => change(e.target.value)}>
            {["system", "light", "dark"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </section>
      <section>
        <h2>Automatic filling</h2>
        <p>
          {data.temporary ||
          data.options?.automatic === false ||
          data.reviewOnly
            ? "Manual fill only for this session."
            : "Enable a site from the popup. Sites can read answers immediately, before you submit."}
        </p>
        {data.sites.map((origin) => (
          <div className="row" key={origin}>
            <strong>{origin}</strong>
            <button
              onClick={async () => {
                try {
                  await request("site", {
                    origin,
                    enabled: false,
                    id: data.id,
                  });
                  refresh();
                } catch (e) {
                  notify(e.message);
                }
              }}
            >
              Remove
            </button>
          </div>
        ))}
        {data.sites.length === 0 && <strong>No sites enabled</strong>}
      </section>
      {data.managed && (
        <section>
          <h2>Recent usage</h2>
          {data.usage?.map(({ event, happened }, i) => (
            <p key={i}>
              {event} · {new Date(happened).toLocaleString()}
            </p>
          ))}
          {!data.usage?.length && <p>No operations yet.</p>}
        </section>
      )}
      {data.email ? (
        <section>
          <h2>AI assistance</h2>
          <p>
            Use Ask AI in Review. The configured backend authenticates your
            account. No provider key is needed here.
          </p>
        </section>
      ) : (
        <Connection notify={notify} />
      )}
    </>
  );
}
