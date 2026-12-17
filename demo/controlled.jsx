import React, { useState } from "react";
import { createRoot } from "react-dom/client";
function Controlled() {
  const [value, set] = useState("");
  return (
    <>
      <label>
        University
        <input value={value} onChange={(e) => set(e.target.value)} />
      </label>
      <output>React state: {value}</output>
    </>
  );
}
createRoot(document.getElementById("app")).render(<Controlled />);
