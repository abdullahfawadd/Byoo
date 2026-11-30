"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowRight, ArrowUpRight, CircleCheck, MapPin, PackageCheck, ShieldCheck, UsersRound } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { estimateOrder, formatPkr, type Category, type Pool, type Product } from "@byoo/contracts";
import { api } from "../lib/api";
import { ProductArt } from "./product-art";
import { Matrix } from "./matrix";
import { Nav, SiteFooter } from "./nav";

const steps = [
  { icon: MapPin, title: "Find your pool", description: "Explore essentials your Islamabad neighborhood is already pooling." },
  { icon: UsersRound, title: "Pledge your units", description: "Choose what you need and help the group reach the wholesale minimum." },
  { icon: PackageCheck, title: "Collect nearby", description: "Use your four-digit pass at the neighborhood hub after inspection." },
];

export function Landing() {
  const [quantity, setQuantity] = useState(2);
  const [sku, setSku] = useState("RICE-5KG");
  const pools = useQuery({ queryKey: ["landing-pools"], queryFn: () => api<Pool[]>("/pools/nearby?sector=G-9") });
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/catalog/categories") });
  const products = useQuery({ queryKey: ["products"], queryFn: () => api<Product[]>("/catalog/products") });
  const item = products.data?.find(product => product.sku === sku);
  const quote = estimateOrder(quantity, item?.retailPrice ?? 245000, item?.wholesalePrice ?? 209000);
  const sampleQuote = estimateOrder(2, 245000, 209000);

  return <>
    <Nav />
    <main id="content">
      <section className="hero container">
        <div className="hero-copy">
          <span className="location-label"><MapPin size={15} aria-hidden="true" /> Islamabad <span aria-hidden="true">/</span> Academic demo</span>
          <h1>Better buying,<br /><em>together.</em></h1>
          <p>Bring your neighborhood together to buy everyday essentials at wholesale prices.</p>
          <div className="actions">
            <Link href="/discover" className="button">Discover nearby pools <ArrowRight size={18} aria-hidden="true" /></Link>
            <a href="#how" className="text-link">How it works <ArrowDown size={16} aria-hidden="true" /></a>
          </div>
        </div>
        <figure className="hero-visual">
          <Image src="/market/basmati-market.webp" alt="" fill loading="eager" fetchPriority="high" sizes="(max-width: 740px) 100vw, 52vw" />
          <figcaption className="hero-example">
            <div className="hero-example-top"><span className="eyebrow">Example rice pool</span><span className="example-location"><MapPin size={13} aria-hidden="true" /> G-9</span></div>
            <div className="hero-example-content">
              <div><strong>32 / 40</strong><span>units pledged</span></div>
              <Matrix quantity={32} target={40} own={2} />
            </div>
            <div className="hero-example-bottom"><span>Two 5 kg packs</span><strong>{formatPkr(sampleQuote.netSavings)} saved</strong></div>
          </figcaption>
        </figure>
      </section>

      <section className="container section nearby-section">
        <div className="heading-row">
          <div><p className="section-label"><span className="status-dot" /> Islamabad demo</p><h2>Near G-9 right now</h2></div>
          <Link className="text-link" href="/discover">Open explorer <ArrowUpRight size={18} aria-hidden="true" /></Link>
        </div>
        {pools.isPending ? <p className="surface-message" role="status">Loading neighborhood pools…</p> :
          pools.isError ? <p className="surface-message" role="status">Nearby pools are temporarily unavailable.</p> :
          pools.data.length === 0 ? <p className="surface-message">No forming pools near G-9. Explore another supported sector.</p> :
          <div className="preview-rail">{pools.data.slice(0, 3).map(pool => (
            <Link key={pool.id} href={`/pool/${pool.id}`} className="preview-pool">
              <ProductArt product={pool.product} decorative />
              <div className="preview-copy">
                <div className="preview-meta"><span><MapPin size={13} aria-hidden="true" /> {pool.sector} · {pool.product.unit}</span><ArrowUpRight size={19} aria-hidden="true" /></div>
                <h3>{pool.product.name}</h3>
                <progress value={pool.currentQuantity} max={pool.targetMoq} aria-label="Pool progress" />
                <div className="preview-price"><p>{pool.currentQuantity} of {pool.targetMoq} units pledged</p><strong>{formatPkr(pool.wholesalePrice)}</strong></div>
              </div>
            </Link>
          ))}</div>}
        {categories.data?.length ? <div className="category-row">{categories.data.map(category =>
          <Link key={category.id} href={`/catalog?category=${category.slug}`}>{category.name} <ArrowUpRight size={13} aria-hidden="true" /></Link>
        )}</div> : null}
      </section>

      <section id="how" className="how-section">
        <div className="container section">
          <div className="heading-row">
            <div><p className="section-label">How it works</p><h2>Small pledges. A bigger order.</h2></div>
            <Link className="text-link" href="/onboarding">Try the walkthrough <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
          <ol className="steps">{steps.map(({ icon: Icon, title, description }) => (
            <li key={title}><div className="step-icon"><Icon size={25} aria-hidden="true" /></div><h3>{title}</h3><p>{description}</p></li>
          ))}</ol>
        </div>
      </section>

      <section className="container section calculator">
        <div>
          <p className="section-label">Savings calculator</p>
          <h2>See exactly what you save.</h2>
          <p>Compare the demo retail benchmark with the wholesale subtotal and the flat {formatPkr(quote.platformFee)} order fee.</p>
          <label>Product<select value={sku} onChange={event => setSku(event.target.value)}>
            {products.data?.some(product => product.sku === sku) ? null : <option value={sku}>Super Kernel Basmati Rice · 5 kg</option>}
            {products.data?.map(product => <option key={product.sku} value={product.sku}>{product.name} · {product.unit}</option>)}
          </select></label>
          <label className="range-control"><span>Quantity <output>{quantity}</output></span><input aria-label="Quantity" min={1} max={10} type="range" value={quantity} onChange={event => setQuantity(event.target.valueAsNumber)} /></label>
        </div>
        <dl className="quote calculator-quote">
          <div><dt>Retail benchmark</dt><dd>{formatPkr(quote.retailTotal)}</dd></div>
          <div><dt>Wholesale subtotal</dt><dd>{formatPkr(quote.wholesaleSubtotal)}</dd></div>
          <div><dt>Platform fee</dt><dd>{formatPkr(quote.platformFee)}</dd></div>
          <div><dt>Total payable</dt><dd>{formatPkr(quote.totalPayable)}</dd></div>
          <div className="saving" aria-live="polite"><dt>Net savings</dt><dd>{formatPkr(quote.netSavings)}</dd></div>
        </dl>
      </section>

      <section className="container section trust">
        <article><ShieldCheck size={30} aria-hidden="true" /><div><h3>Payment protection</h3><p>Authorize a simulated payment after the minimum is reached. The mock hold releases after inspection and verified collection when settlement is eligible.</p></div></article>
        <article><CircleCheck size={30} aria-hidden="true" /><div><h3>Neighborhood pickup</h3><p>Follow the pool from approval to hub arrival. Your four-digit handover pass appears after inspection succeeds.</p></div></article>
      </section>
      <section className="container section faq">
        <h2>Frequently asked questions</h2>
        <div>
          <details><summary>When do I check out?</summary><p>Your pool opens checkout after it reaches the wholesale minimum. Check the pool tracker for the authorization deadline.</p></details>
          <details><summary>Can I pay real money?</summary><p>Byoo demonstrates JazzCash and Easypaisa authorization using a simulated ledger. No real funds move.</p></details>
          <details><summary>Which neighborhoods can join?</summary><p>Discovery covers selected Islamabad sectors. Each pool has a geographic participation radius of up to 10 km.</p></details>
        </div>
      </section>
    </main>
    <SiteFooter />
  </>;
}
