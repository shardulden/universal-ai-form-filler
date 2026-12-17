import { Assistant } from "./Assistant";
import React, { useEffect, useState } from "react";
import { request } from "./common";
const tab = Number(new URLSearchParams(location.search).get("tab"));
function Answer({ field: f, apply, profile, id, config }) {
  const [value, set] = useState(f.value || f.answer || "");
  const options = f.kind === "checkbox" ? ["Yes", "No"] : f.options;
  return (
    <section>
      <small>
        {f.manual
          ? "MANUAL ONLY"
          : f.value
            ? "ON PAGE"
            : f.answer
              ? "PROFILE · " + f.source
              : "MISSING"}
        {f.duplicate ? " · DUPLICATE" : ""}
      </small>
      <h2>{f.label}</h2>
      {f.source && (
        <p>
          Saved {f.source}: {f.answer}
        </p>
      )}
      {f.manual ? (
        <p>Complete this field directly on the site.</p>
      ) : (
        <>
          {f.canAsk && config?.ai !== false && !options && (
            <Assistant
              provider={config?.provider || "openai"}
              id={id}
              profile={profile}
              question={f.label}
              accept={set}
            />
          )}
          <label>
            Answer
            {options ? (
              <select value={value} onChange={(e) => set(e.target.value)}>
                <option value="">Choose</option>
                {options.map((o, i) => (
                  <option key={i}>{o}</option>
                ))}
              </select>
            ) : (
              <textarea
                maxLength={1800}
                value={value}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </label>
          <div className="row">
            <button
              className="primary"
              disabled={!value.trim() || value === f.value}
              onClick={() => {
                if (
                  !f.value ||
                  confirm("Replace the existing answer on this site?")
                )
                  apply({ ...f, answer: value });
              }}
            >
              Apply answer
            </button>
          </div>
        </>
      )}
    </section>
  );
}
export default function Review({ data }) {
  const [state, set] = useState(null),
    [status, show] = useState("");
  async function load(entry) {
    try {
      const r = await request(entry ? "apply" : "scan", {
        id: data.id,
        tab,
        entry,
        instance: state?.instance,
        origin: state?.origin,
      });
      set(r);
      show(r.message || `${r.fields.length} questions`);
    } catch (e) {
      show(e.message);
    }
  }
  useEffect(() => {
    if (tab) load();
  }, []);
  if (!tab)
    return (
      <section>
        Open Review answers from a form’s popup to inspect that page.
      </section>
    );
  return (
    <>
      <div className="row">
        <strong>{state?.origin}</strong>
        <button onClick={() => load()}>Rescan</button>
      </div>
      <p role="status">{status}</p>
      {state?.fields.map((f) => (
        <Answer
          config={data.options}
          id={data.id}
          profile={data.profile}
          key={f.id + f.value}
          field={f}
          apply={load}
        />
      ))}
    </>
  );
}
