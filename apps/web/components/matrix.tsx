"use client";
import { useState } from "react";

export function Matrix({ quantity, target, own = 0, interactive = false }: { quantity: number; target: number; own?: number; interactive?: boolean }) {
  const [example, setExample] = useState(0);
  const filled = Math.min(40, Math.floor(40 * quantity / Math.max(target, 1)));
  const pledge = Math.min(40 - filled, Math.ceil(40 * (own + example) / Math.max(target, 1)));
  return <div className="matrix-wrap">
    <div className="matrix" role="img" aria-label={`${quantity} of ${target} units pledged${own + example ? ` plus your ${own + example} units` : ""}`}>
      {Array.from({length: 40}, (_, i) => <span key={i} className={i < filled ? "filled" : i < filled + pledge ? "pledge" : ""} style={{ animationDelay: `${i * 9}ms` }}/>)}
    </div>
    {interactive && <button className="button small secondary" type="button" onClick={() => setExample((value) => value ? 0 : 4)}>{example ? "Reset example" : "Add 4 example units"}</button>}
  </div>;
}
