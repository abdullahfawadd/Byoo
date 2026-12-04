"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";

const blocks = Array.from({ length: 81 }, (_, index) => {
  const column = index % 9 - 4;
  const row = Math.floor(index / 9) - 4;
  return { column, row, x: (column - row) * 32, y: (column + row) * 16,
    distance: Math.hypot(column, row), height: 8 + (index * 11 % 16) };
}).sort((a,b) => a.y - b.y);

const chapterNames=["One household pledges", "Neighbors join the pool", "Collect at the hub"];

export function NeighborhoodModel({ scrollDriven = false }: { scrollDriven?: boolean }) {
  const figure=useRef<HTMLElement>(null);
  const [chapter,setChapter]=useState(scrollDriven ? 0 : 2);
  useEffect(()=>{
    if (!scrollDriven) return;
    const cover=figure.current?.closest<HTMLElement>(".atlas-cover");
    if (!cover) return;
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame=0;
    function update() {
      frame=0;
      if (!cover) return;
      const bounds=cover.getBoundingClientRect();
      const travel=cover.offsetHeight-(cover.firstElementChild?.getBoundingClientRect().height ?? 0);
      const fraction=Math.min(1,Math.max(0,-bounds.top/Math.max(1,travel)));
      setChapter(motion.matches ? 2 : fraction<.34 ? 0 : fraction<.7 ? 1 : 2);
    }
    const queue=()=>{if(!frame) frame=requestAnimationFrame(update)};
    update();
    window.addEventListener("scroll",queue,{passive:true});
    window.addEventListener("resize",queue);
    motion.addEventListener("change",queue);
    return ()=>{window.removeEventListener("scroll",queue);window.removeEventListener("resize",queue);motion.removeEventListener("change",queue);cancelAnimationFrame(frame)};
  },[scrollDriven]);
  const [radius, setRadius] = useState(2.5);
  const id = useId().replaceAll(":", "");
  return <figure className="neighborhood-model" ref={figure} data-chapter={chapter} data-story={scrollDriven || undefined}>
    {scrollDriven && <div className="pantry-plate" aria-hidden="true">
      <div className="plate-seal"/><Image className="plate-pulse" src="/pantry/daal-5kg-cutout.webp" alt="" width={480} height={650} sizes="22vw"/>
      <Image className="plate-rice" src="/pantry/rice-5kg-cutout.webp" alt="" width={480} height={650} sizes="(max-width:760px) 48vw, 27vw" priority/>
    </div>}
    <svg viewBox="0 0 640 430" role="img" aria-label={`Illustrated neighborhood with a ${radius} km radius around the collection hub`}>
      <defs>
        <pattern id={id+"grid"} width="64" height="32" patternUnits="userSpaceOnUse"><path d="M0 16 32 0 64 16 32 32Z" fill="none" stroke="#61626f" strokeOpacity=".35" strokeWidth=".6"/></pattern>
        <g id={id+"tree"}><path d="M0 1v6" stroke="#777786"/><circle r="3.4" cy="-1" fill="#8e8fa1"/></g>
      </defs>
      <path d="M0 210 320 50 640 210 320 372Z" fill={`url(#${id}grid)`}/>
      <g transform="translate(320 210)">
        {blocks.map(({column,row,x,y,height,distance})=>{
          const inside = distance <= radius * .61;
          const hub = column === 0 && row === 0;
          const park = (column * 7 + row * 5) % 8 === 0 && !hub;
          return <g key={column+","+row} transform={`translate(${x} ${y})`} className="district-block" data-inside={(chapter>0 ? inside : column===-1 && row===0) || undefined}>
            <path d="m0 -13 26 13 -26 13 -26 -13Z" fill={park ? "#50515e" : "#3a3b43"} stroke="#71717f" strokeWidth=".55"/>
            {park ? <>{[-9,1,10].map((offset,i)=><use key={offset} href={"#"+id+"tree"} x={offset} y={i%2 ? -3 : 1}/>)}</> :
              <g transform={hub ? "scale(1.28)" : undefined}>
                <path d={`M-16 0 -2 7V${7-height}L-16 ${-height}Z`} className="block-wall"/>
                <path d={`m-2 7 18 -9v${-height}l-18 9Z`} className="block-side"/>
                <path d={`M-16 ${-height} 2 ${-height-9} 16 ${-height-2} -2 ${-height+7}Z`} className="block-roof"/>
                <path d={`m-12 ${2-height} 11 5.5 M3 ${1-height}l8 -4`} fill="none" stroke="#404049" strokeWidth=".8"/>
              </g>}
          </g>;
        })}
        <g className="pledge-routes" fill="none" stroke="#d3d4e3" strokeWidth="1.6" strokeLinejoin="round">
          <path d="m-87 -42 28 14 26 -13 45 22 -12 7"/><path d="m109 -13 -42 21 -32 -16 -20 10"/><path d="m-63 43 28 -14 -16 -8 34 -17"/>
        </g>
        <ellipse className="model-orbit" rx={radius*26.5} ry={radius*13.25} transform="translate(0 8)" strokeDasharray="4 3"/>
        <g className="hub-label"><path d="M0 -27v-50l41 -21h83" fill="none" stroke="#dbdbe8" strokeWidth=".85"/>
        <circle r="4" cy="-27" fill="#c4c5da" stroke="#303138" strokeWidth="2"/>
        <text x="48" y="-107" fill="#e2e2ec" fontSize="12" fontFamily="monospace">Collection hub</text></g>
      </g>
    </svg>
    <figcaption><div><span>{scrollDriven ? chapterNames[chapter] : "Radius preview"}</span><small>{scrollDriven ? "How pooling works · Illustrated" : "Illustrated neighborhood"}</small></div>
      <div className="model-options" role="group" aria-label="Preview discovery radius">{[2.5,5,10].map(value=>
        <button key={value} type="button" aria-pressed={radius===value} onClick={()=>{setRadius(value);if(scrollDriven)setChapter(1)}}>{value} km</button>)}</div>
    </figcaption>
  </figure>;
}
