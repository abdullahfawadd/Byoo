"use client";

import Image from "next/image";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useRef, useState } from "react";
import type { Product } from "@byoo/contracts";

const stocked = new Set(["RICE-5KG", "ATTA-10KG", "OIL-5L", "TEA-900G", "GHEE-5KG", "DAAL-5KG"]);
export function pantryImage(sku: string, view = 1) {
  return stocked.has(sku) ? `/pantry/${sku.toLowerCase()}-${view}.webp` : undefined;
}
export function ProductArt({ product, decorative = false }: { product: Product; decorative?: boolean }) {
  const [failed, setFailed] = useState<string>();
  const supplied = product.imageUrl && product.imageUrl !== failed ? product.imageUrl : undefined;
  const source = supplied || pantryImage(product.sku);
  return <div className="product-art" data-product={product.sku}>
    {source ? <Image src={source} width={640} height={640} alt={decorative ? "" : product.name}
      sizes="(max-width: 640px) 46vw, (max-width: 1000px) 40vw, 28vw"
      unoptimized={Boolean(supplied)} onError={supplied ? () => setFailed(supplied) : undefined}/>
      : <span className="product-monogram" aria-hidden={decorative || undefined}>{product.category.name}</span>}
  </div>;
}

export function ProductGallery({ product }: { product: Product }) {
  const rail = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  if (!stocked.has(product.sku)) return <ProductArt product={product}/>;
  const views = ["Front view", "Packaging with ingredients", "Close-up"];
  function show(next: number) {
    const item = rail.current?.children[next] as HTMLElement | undefined;
    if (item && rail.current) rail.current.scrollTo({left:item.offsetLeft, behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
  }
  return <figure className="product-gallery" aria-label={product.name + " gallery"}>
    <div ref={rail} className="gallery-rail" tabIndex={0} aria-label="Product views" onScroll={event=>{
      const target=event.currentTarget;
      setIndex(Math.min(views.length-1,Math.max(0,Math.round(target.scrollLeft / Math.max(1,target.clientWidth)))));
    }}>{views.map((view, position)=><Image key={view} src={pantryImage(product.sku,position + 1)!} alt={`${product.name}, ${view.toLowerCase()}`}
      width={880} height={880} sizes="(max-width:760px) 95vw, 44vw" loading={position===0 ? "eager":"lazy"}/>)}</div>
    <figcaption><div><strong>{product.unit}</strong><span aria-live="polite">{views[index]} · {index+1} / 3</span></div>
      <div><button type="button" className="icon-button" aria-label="Previous product image" disabled={index===0} onClick={()=>show(index-1)}><ArrowLeft size={17}/></button>
      <button type="button" className="icon-button" aria-label="Next product image" disabled={index===2} onClick={()=>show(index+1)}><ArrowRight size={17}/></button></div>
    </figcaption>
  </figure>;
}
