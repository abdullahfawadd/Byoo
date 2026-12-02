"use client";

import Image from "next/image";
import { useState } from "react";
import type { Product } from "@byoo/contracts";

const photographs: Record<string, string> = {
  "RICE-5KG": "rice",
  "ATTA-10KG": "atta",
  "OIL-5L": "oil",
  "TEA-900G": "tea",
  "GHEE-5KG": "ghee",
  "DAAL-5KG": "daal",
};

export function ProductArt({ product, decorative = false }: { product: Product; decorative?: boolean }) {
  const [failedImage, setFailedImage] = useState<string>();
  const photograph = photographs[product.sku];
  const supplied = product.imageUrl && product.imageUrl !== failedImage ? product.imageUrl : undefined;
  const source = supplied || (photograph && `/market/${photograph}.webp`);
  return <div className="product-art" data-product={product.sku}>
    {source ? <Image src={source} width={508} height={508} alt={decorative ? "" : product.name}
      sizes="(max-width: 640px) 90vw, (max-width: 1000px) 45vw, 32vw"
      unoptimized={Boolean(supplied)} onError={supplied ? () => setFailedImage(supplied) : undefined} />
      : <span className="product-monogram" aria-hidden={decorative || undefined}>{product.category.name}</span>}
  </div>;
}
