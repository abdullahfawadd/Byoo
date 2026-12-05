/** Original isometric line drawing of returnable market crates. */
export function MarketCrate() {
  const x = 72, y = 36, h = 44;
  function crate(cx: number, cy: number, key: number) {
    return <g key={key} transform={`translate(${cx} ${cy})`} strokeLinejoin="round" strokeWidth="1.8">
      <path fill="#d9d1c5" d={`M0 0l${x} ${y}v${h}l-${x} -${y}z`}/>
      <path fill="#bcb0a3" d={`M${x} ${y}l${x} -${y}v${h}l-${x} ${y}z`}/>
      <path fill="#f1e9df" d={`M0 0l${x} -${y}l${x} ${y}l-${x} ${y}z`}/>
      <path fill="#cec2b2" d="M12 0 72-30 132 0 72 30z"/>
      <path fill="#e3d8cb" d="M25 5l47-24 47 24-47 24z"/>
      {[14,30,46,62].map(dx=><g key={dx} fill="none"><path d={`M${dx} ${dx/2+10}v20m5-17.5v20`}/><path d={`M${72+dx} ${36-dx/2+10}v20m5-22.5v20`}/></g>)}
      <path fill="none" d="M0 5l72 36 72-36M0 37l72 36 72-36"/>
    </g>;
  }
  return <svg className="market-crate" viewBox="0 0 470 300" aria-hidden="true" focusable="false">
    <defs><pattern id="packing-grid" width="26" height="13" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".95" fill="#968d81"/></pattern></defs>
    <rect width="470" height="300" fill="url(#packing-grid)" opacity=".6"/>
    <g stroke="#4a433b">{crate(212,80,0)}{crate(139,116,1)}{crate(212,150,2)}{crate(139,70,3)}</g>
    <g className="crate-top" stroke="#4a433b">{crate(139,24,4)}</g>
    <g stroke="#766c61" fill="none"><path d="m102 54-40 20v49m265 54 38-18h47M119 206 73 230m-4-6 7 13m35-39 8 12"/></g>
  </svg>;
}
