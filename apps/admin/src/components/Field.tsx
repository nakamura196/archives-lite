import type { ReactNode } from "react";

/** Label above its control (design-guidelines: label above input). */
export function Field({ label, wide, children }: { label: ReactNode; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`ds-field${wide ? " wide" : ""}`}>
      <span className="ds-label">{label}</span>
      {children}
    </label>
  );
}
