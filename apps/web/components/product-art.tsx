"use client";

import Image from "next/image";
import { useId, useState } from "react";
import type { Product } from "@byoo/contracts";

const productColors: Record<string,string> = { "RICE-5KG":"#5444e8","ATTA-10KG":"#9c6539","OIL-5L":"#edb53e","TEA-900G":"#37434b","GHEE-5KG":"#6e7935","DAAL-5KG":"#bc644d" };

export function ProductArt({ product, decorative = false }: { product: Product; decorative?: boolean }) {
  const grainId = useId();
  const [failedImage,setFailedImage] = useState<string>();
  if (product.imageUrl && product.imageUrl !== failedImage) {
    return <div className="product-art"><Image src={product.imageUrl} width={440} height={265} alt={decorative ? "" : product.name} unoptimized onError={()=>setFailedImage(product.imageUrl!)}/></div>;
  }
  const oil = product.sku === "OIL-5L" || product.sku === "GHEE-5KG";
  return <div className="product-art" data-product={product.sku}><svg viewBox="0 0 280 164" width="100%" height="164" role={decorative ? undefined : "img"} aria-hidden={decorative || undefined} aria-label={decorative ? undefined : `${product.name} demonstration packaging illustration`}>
    <defs><pattern id={grainId} width="13" height="13" patternUnits="userSpaceOnUse"><ellipse cx="5" cy="6" rx="4" ry="1.6" transform="rotate(-30 5 6)" fill="#fff" opacity=".45"/></pattern></defs>
    <circle cx="141" cy="77" r="67" fill="none" stroke="currentColor" strokeOpacity=".18"/>
    <circle cx="141" cy="77" r="81" fill="none" stroke="currentColor" strokeOpacity=".12"/>
    <ellipse cx="141" cy="145" rx="56" ry="7" fill="#171821" opacity=".14"/>
    <path d={oil ? "M108 39h67l8 14v76l-6 8h-70l-7-8V53z" : "M104 29h75l-3 12 9 85-6 11h-76l-7-11 10-84z"} fill={productColors[product.sku] ?? "#5144e8"}/>
    {oil && <path d="M121 37v-9h39v9" fill="none" stroke="currentColor" strokeWidth="4"/>}
    <path d="M103 94h77l4 31-6 10h-75l-6-10z" fill={`url(#${grainId})`}/>
    <rect x="104" y="60" width="76" height="37" rx="2" fill="#f7f7f4"/>
    <text x="142" y="75" textAnchor="middle" fill="#171821" fontSize="8" fontFamily="monospace" letterSpacing="1.2">BYOO MARKET</text>
    <text x="142" y="88" textAnchor="middle" fill="#171821" fontSize="10" fontWeight="700" fontFamily="sans-serif">{product.sku.split("-")[0]}</text>
  </svg></div>;
}
