"use client";
import Link from "next/link";
import { ArrowRight, ChevronDown, CircleCheck, MapPin, PackageCheck, ShieldCheck, UsersRound } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { estimateOrder, formatPkr, type Pool, type Product, type Category } from "@byoo/contracts";
import { api } from "../lib/api";
import { Brand } from "./brand";
import { Matrix } from "./matrix";
import { Nav } from "./nav";

const steps = [
  { icon: MapPin, title: "Find your pool", description: "Explore essentials your Islamabad neighborhood is already pooling." },
  { icon: UsersRound, title: "Pledge your units", description: "Choose how much you need and help the group reach the wholesale minimum." },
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

  return <><Nav /><main id="content">
    <section className="hero container">
      <div className="hero-copy">
        <span className="location-label"><MapPin size={15}/> Islamabad · Academic demo</span>
        <h1>Better buying,<br/><em>together.</em></h1>
        <p>Your neighborhood has buying power. Pool everyday essentials with households nearby and unlock wholesale prices together.</p>
        <div className="actions"><Link href="/discover" className="button">Discover nearby pools <ArrowRight size={18}/></Link><a href="#how" className="text-link">How it works <ChevronDown size={16}/></a></div>
      </div>
      <div className="poster">
        <div className="poster-top"><span>THE NEIGHBORHOOD POOL</span><span>ISLAMABAD <MapPin size={13}/></span></div>
        <div className="poster-body">
          <div className="poster-spot spot-a"/><div className="poster-spot spot-b"/>
          <div className="poster-title">Together counts.</div>
          <Matrix quantity={32} target={40} own={2}/>
          <div className="poster-label"><span><i/> Pledged by the group</span><span><i/> Your contribution</span></div>
        </div>
        <div className="poster-bottom"><div><span>GROUP PLEDGE</span><strong>32 / 40 units</strong></div><div><span>YOUR 2 × 5 KG BASMATI RICE</span><strong>Rs 680 saved</strong></div></div>
      </div>
    </section>
    <section id="how" className="container section">
      <p className="section-label">COLLECTIVE BUYING</p><h2>Small pledges. A bigger order.</h2>
      <div className="steps">{steps.map(({icon: Icon,title,description}) => <article key={title}><Icon size={28}/><h3>{title}</h3><p>{description}</p></article>)}</div>
      <Link className="text-link" href="/onboarding">Try the four-step walkthrough <ArrowRight size={17}/></Link>
    </section>
    <section className="container section nearby-section">
      <div className="heading-row"><div><p className="section-label">ISLAMABAD DEMO</p><h2>Near G-9 right now</h2></div><Link className="text-link" href="/discover">Open explorer <ArrowRight size={17}/></Link></div>
      {pools.isPending ? <p role="status">Loading neighborhood pools…</p> : pools.isError ? <p role="status">Nearby pools are temporarily unavailable.</p> : pools.data.length === 0 ? <p>No forming pools near G-9. Explore another supported sector.</p> :
        <div className="preview-rail">{pools.data.slice(0,3).map(pool => <Link key={pool.id} href={`/pool/${pool.id}`} className="preview-pool">
          <div className="preview-icon"><PackageCheck size={24}/></div><div><small>{pool.sector} · {pool.product.unit}</small><h3>{pool.product.name}</h3><progress value={pool.currentQuantity} max={pool.targetMoq} aria-label="Pool progress"/><p>{pool.currentQuantity} of {pool.targetMoq} units · {formatPkr(pool.wholesalePrice)}</p></div><ArrowRight size={18}/>
        </Link>)}</div>}
      {categories.data?.length ? <div className="category-row">{categories.data.map(category => <Link key={category.id} href={`/catalog?category=${category.slug}`}>{category.name}</Link>)}</div> : null}
    </section>
    <section className="container section calculator">
      <div><p className="section-label">SAVINGS CALCULATOR</p><h2>See exactly what you save.</h2><p>Compare the seeded retail benchmark with the wholesale subtotal and the flat Rs 40 order fee.</p>
        <label>Product<select value={sku} onChange={event => setSku(event.target.value)}>
          {products.data?.length ? products.data.map(product => <option key={product.sku} value={product.sku}>{product.name}</option>) : <option value="RICE-5KG">Super Kernel Basmati Rice · 5 kg</option>}
        </select></label>
        <label>Quantity <input min={1} max={10} type="range" value={quantity} onChange={event => setQuantity(event.target.valueAsNumber)}/><output>{quantity}</output></label>
      </div>
      <dl className="quote"><div><dt>Retail benchmark</dt><dd>{formatPkr(quote.retailTotal)}</dd></div><div><dt>Wholesale subtotal</dt><dd>{formatPkr(quote.wholesaleSubtotal)}</dd></div><div><dt>Platform fee</dt><dd>{formatPkr(quote.platformFee)}</dd></div><div><dt>Total payable</dt><dd>{formatPkr(quote.totalPayable)}</dd></div><div className="saving"><dt>Net savings</dt><dd>{formatPkr(quote.netSavings)}</dd></div></dl>
    </section>
    <section className="container section trust"><div><ShieldCheck size={30}/><h2>Payment protection</h2><p>After the pool reaches its minimum, authorize a simulated payment. The mock hold releases after inspection and verified collection when settlement is eligible.</p></div>
    <div><CircleCheck size={30}/><h2>Neighborhood pickup</h2><p>Follow the pool from approval to hub arrival. Your four-digit handover pass appears only after inspection succeeds.</p></div></section>
    <section className="container section faq"><h2>Frequently asked questions</h2>
      <details><summary>When do I check out?</summary><p>Your pool opens checkout after it reaches the wholesale minimum. Check the pool tracker for the authorization deadline.</p></details>
      <details><summary>Can I pay real money?</summary><p>Byoo currently demonstrates JazzCash and Easypaisa authorization using a simulated ledger. No real funds move.</p></details>
      <details><summary>Which neighborhoods can join?</summary><p>Discovery covers selected Islamabad sectors. Each pool has a geographic participation radius, capped at 10 km.</p></details>
    </section>
  </main><footer className="container footer"><Brand/><p>Better buying, together.</p><Link href="/discover">Explore Islamabad <ArrowRight size={15}/></Link></footer></>;
}
