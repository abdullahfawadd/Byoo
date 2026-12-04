"use client";
import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";

export function Matrix({ quantity, target, own = 0, interactive = false }: { quantity: number; target: number; own?: number; interactive?: boolean }) {
  const [example, setExample] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const id=useId();
  const minimum=Math.max(target,1);
  const share=Math.min(Math.max(0,target-quantity), own+example);
  const filled=Math.min(40,Math.floor(40*quantity/minimum));
  const pledged=Math.min(40-filled,Math.ceil(40*share/minimum));
  const percent=Math.min(100,Math.round(100*quantity/minimum));
  return <div className="pool-instrument">
    <button className="orbit-toggle" type="button" aria-expanded={expanded} aria-controls={id} onClick={()=>setExpanded(!expanded)}>
      <svg role="img" aria-label={`${quantity} of ${target} units pledged`} viewBox="0 0 164 164">
        {Array.from({length:40},(_,i)=><path key={i} transform={`rotate(${i*9} 82 82)`} d="M82 7v13"
          className={i<filled?"segment ink":i<filled+pledged?"segment share":"segment"}/>)}
        <text x="82" y="84" className="orbit-percent" textAnchor="middle">{percent}%</text>
        <text x="82" y="102" className="orbit-caption" textAnchor="middle">PLEDGED</text>
      </svg>
      <span>Pool breakdown <ChevronDown size={16}/></span>
    </button>
    {expanded&&<dl id={id} className="orbit-details"><div><dt>Group pledge</dt><dd>{quantity}</dd></div><div><dt>Minimum order</dt><dd>{target}</dd></div>
      {share>0&&<div><dt>Your preview</dt><dd>+{share}</dd></div>}<div><dt>Still needed{share>0?" after preview":""}</dt><dd>{Math.max(0,target-quantity-share)}</dd></div></dl>}
    {interactive&&<button className="button small secondary" type="button" onClick={()=>setExample(value=>value?0:4)}>{example?"Reset example":"Add 4 example units"}</button>}
  </div>;
}
