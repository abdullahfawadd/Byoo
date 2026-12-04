"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowDownRight, ArrowRight, ArrowUpRight, MapPin, Minus, Plus } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { estimateOrder, formatPkr, type Pool, type Product } from "@byoo/contracts";
import { api } from "../lib/api";
import { useSector } from "../lib/preferences";
import { ProductArt, pantryImage } from "./product-art";
import { NeighborhoodModel } from "./neighborhood-model";
import { Nav, SiteFooter } from "./nav";

const shelves = [
  { title: "Staples", slug: "staples", photo: "ATTA-10KG", caption: "Rice & wheat flour" },
  { title: "Oils & ghee", slug: "oils", photo: "OIL-5L", caption: "For everyday cooking" },
  { title: "Beverages", slug: "beverages", photo: "TEA-900G", caption: "Tea for the pantry" },
  { title: "Pulses", slug: "pulses", photo: "DAAL-5KG", caption: "Chickpeas & daal" },
];

// The published seed catalog gives the price example its offline baseline.
const riceExample = { sku: "RICE-5KG", name: "Super Kernel Basmati Rice", unit: "5 kg pack", retailPrice: 245000, wholesalePrice: 209000 };

export function Landing() {
  const sector = useSector();
  const [quantity, setQuantity] = useState(2);
  const [sku, setSku] = useState(riceExample.sku);
  const pools = useQuery({ queryKey: ["landing-pools", sector], queryFn: () => api<Pool[]>(`/pools/nearby?sector=${sector}`) });
  const products = useQuery({ queryKey: ["products"], queryFn: () => api<Product[]>("/catalog/products") });
  const rice = products.data?.find(product => product.sku === riceExample.sku) ?? riceExample;
  const choices = products.data?.length ? products.data : [riceExample];
  const item = choices.find(product => product.sku === sku) ?? choices[0]!;
  const quote = estimateOrder(quantity, item.retailPrice, item.wholesalePrice);

  return <>
    <Nav />
    <main id="content" className="storefront">
      <section className="atlas-cover" aria-labelledby="front-title">
        <div className="container atlas-cover-inner">
          <div className="atlas-intro"><p className="place-line"><MapPin size={15} aria-hidden="true"/> Islamabad, Pakistan</p>
            <h1 id="front-title">The shared<br/><em>pantry.</em></h1>
            <p>Pool your grocery order with nearby households. Reach the wholesale price, then collect your share at a neighborhood hub.</p>
            <div className="actions"><Link href="/discover" className="button">Discover nearby pools <ArrowUpRight size={18}/></Link>
              <a href="#how" className="text-link">How it works <ArrowDownRight size={15}/></a></div>
          </div>
          <NeighborhoodModel scrollDriven/>
        </div>
      </section>
      <section className="container spotlight" aria-labelledby="feature-title">
        <div><span className="market-kicker">Featured staple</span><h2 id="feature-title">Basmati, <em>by the bag.</em></h2></div>
        <div className="spotlight-price"><p>Super Kernel Basmati · 5 kg</p><strong>{formatPkr(rice.wholesalePrice)}</strong><span>wholesale{!products.data && " · sample"}</span></div>
        <Link href={products.data?.find(product=>product.sku==="RICE-5KG") ? "/product/"+products.data.find(product=>product.sku==="RICE-5KG")!.id : "/catalog"} className="text-link">View product <ArrowRight size={17}/></Link>
      </section>
      <section className="container pantry-shelves">
        <div className="spread-heading">
          <div><p className="market-kicker"><span /> Shop by category</p><h2>Pantry essentials</h2></div>
          <Link href="/catalog" className="text-link">Browse catalog <ArrowRight size={17} aria-hidden="true" /></Link>
        </div>
        <div className="shelf-grid">{shelves.map(shelf =>
          <Link key={shelf.slug} href={`/catalog?category=${shelf.slug}`} className="shelf">
            <div className="shelf-photo"><Image src={pantryImage(shelf.photo,2)!} alt="" width={508} height={508} sizes="(max-width: 620px) 47vw, 24vw" /></div>
            <div className="shelf-label"><div><h3>{shelf.title}</h3><p>{shelf.caption}</p></div><ArrowUpRight size={18} aria-hidden="true" /></div>
          </Link>
        )}</div>
      </section>

      <section className="board-section">
        <div className="container board-layout">
          <div className="board-intro"><p className="market-kicker"><span /> Pool board</p><h2>Around <em>{sector.replace("_", " ")}.</em></h2>
            <Link href="/discover" className="text-link">Open explorer <ArrowRight size={17} aria-hidden="true" /></Link></div>
          <div className="board-offers">
            {pools.isPending ? <p className="surface-message" role="status">Loading neighborhood pools…</p> :
              pools.isError ? <div className="surface-message"><p role="status">Nearby pools are temporarily unavailable.</p><button type="button" className="text-link" onClick={() => void pools.refetch()}>Try again <ArrowRight size={15} /></button></div> :
              pools.data.length === 0 ? <div className="surface-message"><p>No forming pools near {sector.replace("_", " ")}.</p><Link href="/create" className="text-link">Start a pool <ArrowRight size={16} /></Link></div> :
              <ul className="offer-list">{pools.data.slice(0, 4).map(pool =>
                <li key={pool.id}><Link href={`/pool/${pool.id}`} className="offer"><ProductArt product={pool.product} decorative />
                  <div className="offer-product"><span>{pool.sector} · {pool.product.unit}</span><h3>{pool.product.name}</h3><p>{pool.currentQuantity} of {pool.targetMoq} units pledged</p></div>
                  <div className="offer-price"><strong>{formatPkr(pool.wholesalePrice)}</strong><span>Wholesale</span></div><ArrowUpRight size={19} aria-hidden="true" />
                </Link></li>)}</ul>}
          </div>
        </div>
      </section>

      <section id="compare" className="container price-counter">
        <div className="counter-form"><p className="market-kicker"><span /> The price counter</p><h2>What will <em>you save?</em></h2>
          <p>Compare a household order at retail and wholesale, including Byoo’s flat {formatPkr(quote.platformFee)} fee.</p>
          <label>Choose a product<select value={item.sku} onChange={event => setSku(event.target.value)}>
            {choices.map(product => <option key={product.sku} value={product.sku}>{product.name} · {product.unit}</option>)}
          </select></label>
          <div className="counter-quantity"><span id="packs-label">Packs</span><div className="stepper" role="group" aria-labelledby="packs-label">
            <button type="button" aria-label="Remove one pack" disabled={quantity === 1} onClick={() => setQuantity(value => value - 1)}><Minus size={16}/></button>
            <output aria-label="Pack quantity" aria-live="polite">{quantity}</output>
            <button type="button" aria-label="Add one pack" disabled={quantity === 10} onClick={() => setQuantity(value => value + 1)}><Plus size={16}/></button>
          </div></div>
        </div>
        <div className="counter-receipt"><header><span>Byoo market</span><span>{products.data?.length ? "Demo estimate" : "Sample estimate"}</span></header>
          <h3>{item.name}</h3><p>{quantity} × {item.unit}</p>
          <dl><div><dt>Retail benchmark</dt><dd>{formatPkr(quote.retailTotal)}</dd></div>
            <div><dt>Wholesale subtotal</dt><dd>{formatPkr(quote.wholesaleSubtotal)}</dd></div>
            <div><dt>Platform fee</dt><dd>{formatPkr(quote.platformFee)}</dd></div>
            <div className="receipt-total"><dt>Total payable</dt><dd>{formatPkr(quote.totalPayable)}</dd></div></dl>
          <output className="receipt-saving" aria-live="polite">{formatPkr(quote.netSavings)} saved</output>
        </div>
      </section>

      <section id="how" className="how-market"><div className="container board-layout">
        <div><p className="market-kicker"><span /> How it works</p><h2>Pledge to <em>pickup.</em></h2>
          <Link href="/onboarding" className="text-link">Try the walkthrough <ArrowRight size={16}/></Link></div>
        <ol className="how-list">
          <li><h3>Find a neighborhood pool</h3><p>Choose a product and check the sector, pickup hub and closing time.</p></li>
          <li><h3>Pledge your packs</h3><p>Choose the quantity your household needs. Simulated checkout opens when the group reaches the wholesale minimum.</p></li>
          <li><h3>Collect at your hub</h3><p>Follow the tracker to inspection. Once your order is ready, open My pools for your four-digit collection code.</p></li>
        </ol>
      </div></section>
      <section className="container market-faq"><h2>Common questions</h2><div>
        <details><summary>When do I check out?</summary><p>Your pool opens checkout after it reaches the wholesale minimum. The pool tracker shows the authorization deadline.</p></details>
        <details><summary>How are payments handled?</summary><p>Byoo demonstrates JazzCash and Easypaisa authorization with a simulated ledger. No real funds move.</p></details>
        <details><summary>Which neighborhoods can join?</summary><p>The explorer lists supported Islamabad sectors. A pool’s participation radius can extend up to 10 km.</p></details>
      </div></section>
    </main>
    <SiteFooter />
  </>;
}
