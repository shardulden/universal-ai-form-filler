import React, { useState } from "react";
import { sections, types } from "../shared/schema";
import { Plus, Trash2, Check } from "lucide-react";
export default function Profile({ initial, save, erase }) {
  const [p, set] = useState(initial),
    custom = p.custom || [];
  const update = (key, value) => set({ ...p, [key]: value });
  function change(i, k, v) {
    update(
      "custom",
      custom.map((c, j) => (j === i ? { ...c, [k]: v } : c)),
    );
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save(p);
      }}
      autoComplete="off"
    >
      {Object.entries(sections).map(([name, group]) => (
        <section key={name}>
          <h2>{name}</h2>
          <div className="grid">
            {Object.entries(group).map(([k, title]) => {
              const Input = [
                "skills",
                "certifications",
                "projects",
                "academic",
                "experience",
              ].includes(k)
                ? "textarea"
                : "input";
              return (
                <label key={k}>
                  {title}
                  <Input
                    type={types[k] || "text"}
                    maxLength={1500}
                    value={p[k] || ""}
                    onChange={(e) => update(k, e.target.value)}
                  />
                </label>
              );
            })}
          </div>
        </section>
      ))}
      <section>
        <h2>Custom answers</h2>
        <p>
          Use an exact question or label. Never store secrets or financial
          details.
        </p>
        {custom.map(({ label, value }, i) => (
          <div key={i} className="row">
            <input
              aria-label="Question"
              placeholder="Question"
              required
              maxLength={160}
              value={label}
              onChange={(e) => change(i, "label", e.target.value)}
            />
            <textarea
              required
              aria-label="Answer"
              placeholder="Answer"
              maxLength={1500}
              value={value}
              onChange={(e) => change(i, "value", e.target.value)}
            />
            <button
              type="button"
              aria-label="Remove"
              onClick={() =>
                update(
                  "custom",
                  custom.filter((_, j) => i !== j),
                )
              }
            >
              <Trash2 />
            </button>
          </div>
        ))}
        <button
          type="button"
          disabled={custom.length >= 40}
          onClick={() =>
            update("custom", [...custom, { label: "", value: "" }])
          }
        >
          <Plus />
          Add answer
        </button>
      </section>
      <section className="row bar">
        <button type="button" className="danger" onClick={erase}>
          <Trash2 />
          Delete profile
        </button>
        <button className="primary">
          <Check />
          Save profile
        </button>
      </section>
    </form>
  );
}
