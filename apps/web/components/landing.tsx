"use client";

import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Layers,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { estimateOrder, formatPkr, sectors, type Pool, type Product } from "@byoo/contracts";
import { api } from "../lib/api";
import { saveSector, useSector } from "../lib/preferences";
import { useSharedPosition } from "../app/providers";
import { ProductArt, pantryImage } from "./product-art";
import { NeighborhoodModel } from "./neighborhood-model";
import { Nav, SiteFooter } from "./nav";

const shelves = [
  { title: "Staples", slug: "staples", photo: "ATTA-10KG", caption: "Basmati rice & chakki atta", tag: "Pantry staples" },
  { title: "Oils & ghee", slug: "oils", photo: "OIL-5L", caption: "Cooking oil & desi ghee", tag: "5L wholesale" },
  { title: "Beverages", slug: "beverages", photo: "TEA-900G", caption: "Pantry black tea blends", tag: "900g packs" },
  { title: "Pulses", slug: "pulses", photo: "DAAL-5KG", caption: "Chana daal & lentils", tag: "5kg sacks" },
];

const featuredSectors = sectors.slice(0, 6);

// Offline baseline from the published seed catalog so the savings counter renders immediately.
const riceExample = {
  sku: "RICE-5KG",
  name: "Super Kernel Basmati Rice",
  unit: "5 kg pack",
  retailPrice: 245000,
  wholesalePrice: 209000,
};

const easeOutExpo = [0.22, 1, 0.36, 1] as const;

const revealProps = {
  initial: { y: 12 },
  whileInView: { y: 0 },
  viewport: { once: true, amount: 0.16 },
  transition: { duration: 0.55, ease: easeOutExpo },
};

export function Landing() {
  const sector = useSector();
  const { setPosition } = useSharedPosition();
  const [quantity, setQuantity] = useState(2);
  const [sku, setSku] = useState(riceExample.sku);

  const pools = useQuery({
    queryKey: ["landing-pools", sector],
    queryFn: () => api<Pool[]>(`/pools/nearby?sector=${sector}`),
  });
  const products = useQuery({
    queryKey: ["products"],
    queryFn: () => api<Product[]>("/catalog/products"),
  });

  const choices = products.data?.length ? products.data : [riceExample];
  const item = choices.find((product) => product.sku === sku) ?? choices[0]!;
  const quote = estimateOrder(quantity, item.retailPrice, item.wholesalePrice);

  return (
    <>
      <Nav />
      <main id="content" className="storefront">
        <section className="street" aria-labelledby="front-title">
          <div className="street-copy">
            <h1 id="front-title">One street.<br/><em>One basket.</em></h1>
            <p>Join your Islamabad neighbours to buy rice, flour and everyday staples at wholesale prices.</p>
            <Link className="button" href="/discover">Find a pool <ArrowRight size={19} aria-hidden="true"/></Link>
          </div>
          <Image className="street-art" src="/neighbours.webp" width={1240} height={1240} sizes="(max-width: 760px) 100vw, 55vw" priority alt="Two neighbours sharing a basket of rice and oil below the Margalla Hills"/>
        </section>
        <ol className="street-path" aria-label="How group buying works">
          <li><b>Pick your share</b>Choose the packs your household needs.</li>
          <li><b>Meet the minimum</b>When the pool fills, Stripe test checkout opens.</li>
          <li><b>Collect nearby</b>After inspection, show your four-digit pickup code.</li>
        </ol>
        {/* 3. SCROLL-DRIVEN NEIGHBORHOOD POOLING MODEL */}
        <section className="atlas-cover" aria-labelledby="neighborhood-title">
          <div className="container atlas-cover-inner">
            <div className="atlas-intro">
              <p className="market-kicker"><span /> Your neighbourhood</p>
              <h2 id="neighborhood-title">See a pool <em>grow across your sector.</em></h2>
              <p className="section-deck">
                Pools start within a 2.5 km neighborhood radius and expand dynamically up to 10 km when needed to reach wholesale minimums before expiry.
              </p>
            </div>
            <NeighborhoodModel scrollDriven />
          </div>
        </section>

        {/* 4. LIVE POOLS NEAR YOUR SECTOR */}
        <section className="board-section" aria-labelledby="live-pools-title">
          <div className="container">
            <motion.div className="board-header" {...revealProps}>
              <div>
                <h2 id="live-pools-title">Pools near <em>{sector.replace("_", " ")}.</em></h2>
              </div>
              <div className="sector-pills" role="group" aria-label="Switch preview sector">
                {featuredSectors.map((itemSector) => (
                  <button
                    key={itemSector.id}
                    type="button"
                    className="sector-pill"
                    aria-pressed={sector === itemSector.id}
                    onClick={() => {
                      saveSector(itemSector.id);
                      setPosition(undefined);
                    }}
                  >
                    {itemSector.label}
                  </button>
                ))}
                <Link href="/discover" className="text-link">
                  Open full map <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </div>
            </motion.div>

            <div className="board-offers">
              {pools.isPending ? (
                <div className="pool-skeleton-grid" role="status">
                  <span className="sr-only">Loading neighborhood pools…</span>
                  {[0, 1, 2, 3].map((idx) => (
                    <div key={idx} className="pool-skeleton-card" aria-hidden="true" />
                  ))}
                </div>
              ) : pools.isError ? (
                <div className="surface-message">
                  <p role="status">Nearby pools are temporarily unavailable.</p>
                  <button type="button" className="text-link" onClick={() => void pools.refetch()}>
                    Try again <ArrowRight size={15} />
                  </button>
                </div>
              ) : pools.data.length === 0 ? (
                <div className="surface-message">
                  <p>No forming pools near {sector.replace("_", " ")} right now.</p>
                  <Link href="/create" className="button small">
                    Start a pool <Plus size={15} aria-hidden="true" />
                  </Link>
                </div>
              ) : (
                <ul className="live-pool-grid">
                  {pools.data.slice(0, 4).map((pool) => {
                    const pct = Math.min(100, Math.round((pool.currentQuantity / Math.max(1, pool.targetMoq)) * 100));
                    const packSavings = estimateOrder(1, pool.retailPrice, pool.wholesalePrice).netSavings;
                    return (
                      <li key={pool.id}>
                        <Link href={`/pool/${pool.id}`} className="live-pool-card">
                          <div className="live-pool-media">
                            <ProductArt product={pool.product} decorative />
                            <span className="live-pool-sector">{pool.sector}{pool.synthetic && " · Demo pool"}</span>
                            {packSavings > 0 && (
                              <span className="live-pool-save">Save {formatPkr(packSavings)}</span>
                            )}
                          </div>
                          <div className="live-pool-body">
                            <span className="live-pool-unit">{pool.product.unit}</span>
                            <h3>{pool.product.name}</h3>
                            <div className="live-pool-price-row">
                              <strong>{formatPkr(pool.wholesalePrice)}</strong>
                              <s>{formatPkr(pool.retailPrice)}</s>
                            </div>
                            <div className="progress-track" aria-hidden="true">
                              <div className="progress-fill" style={{ width: `${pct}%` }} />
                            </div>
                            <div className="live-pool-foot">
                              <span>{pool.currentQuantity} of {pool.targetMoq} units pledged</span>
                              <ArrowUpRight size={16} aria-hidden="true" />
                            </div>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>

        {/* 5. INTERACTIVE WHOLESALE SAVINGS CALCULATOR */}
        <section id="compare" className="container price-counter" aria-labelledby="compare-title">
          <motion.div className="counter-form" {...revealProps}>
            <p className="market-kicker"><span /> Transparent pricing</p>
            <h2 id="compare-title">Compare <em>real savings.</em></h2>
            <p className="section-deck">
              Select any pantry staple and pack quantity to inspect the exact integer-paisa wholesale breakdown and flat platform fee.
            </p>

            <div className="counter-controls">
              <label>
                Choose a product
                <select value={item.sku} onChange={(event) => setSku(event.target.value)}>
                  {choices.map((product) => (
                    <option key={product.sku} value={product.sku}>
                      {product.name} · {product.unit}
                    </option>
                  ))}
                </select>
              </label>

              <div className="counter-quantity">
                <span id="packs-label">Pack quantity</span>
                <div className="stepper" role="group" aria-labelledby="packs-label">
                  <button
                    type="button"
                    aria-label="Remove one pack"
                    disabled={quantity === 1}
                    onClick={() => setQuantity((value) => value - 1)}
                  >
                    <Minus size={16} />
                  </button>
                  <output aria-label="Pack quantity" aria-live="polite">{quantity}</output>
                  <button
                    type="button"
                    aria-label="Add one pack"
                    disabled={quantity === 10}
                    onClick={() => setQuantity((value) => value + 1)}
                  >
                    <Plus size={16} />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>

          <motion.div className="counter-receipt" {...revealProps}>
            <header>
              <span>Byoo wholesale estimate</span>
              <span>{products.data?.length ? "Live catalog" : "Sample baseline"}</span>
            </header>
            <h3>{item.name}</h3>
            <p>{quantity} × {item.unit}</p>
            <dl>
              <div>
                <dt>Retail benchmark</dt>
                <dd>{formatPkr(quote.retailTotal)}</dd>
              </div>
              <div>
                <dt>Wholesale subtotal</dt>
                <dd>{formatPkr(quote.wholesaleSubtotal)}</dd>
              </div>
              <div>
                <dt>Platform fee</dt>
                <dd>{formatPkr(quote.platformFee)}</dd>
              </div>
              <div className="receipt-total">
                <dt>Total payable</dt>
                <dd>{formatPkr(quote.totalPayable)}</dd>
              </div>
            </dl>
            <div className="receipt-saving-box">
              <span>Net household savings</span>
              <output className="receipt-saving" aria-live="polite">
                {formatPkr(quote.netSavings)} saved
              </output>
            </div>
          </motion.div>
        </section>

        {/* 6. PANTRY ESSENTIALS SHOWCASE */}
        <section className="container pantry-shelves" aria-labelledby="shelves-title">
          <motion.div className="spread-heading" {...revealProps}>
            <div>
              <p className="market-kicker"><span /> Curated staples</p>
              <h2 id="shelves-title">Pantry <em>essentials.</em></h2>
            </div>
            <Link href="/catalog" className="text-link">
              Browse full catalog <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </motion.div>

          <div className="shelf-grid">
            {shelves.map((shelf) => (
              <Link key={shelf.slug} href={`/catalog?category=${shelf.slug}`} className="shelf">
                <div className="shelf-photo">
                  <Image
                    src={pantryImage(shelf.photo, 2)!}
                    alt=""
                    width={508}
                    height={508}
                    sizes="(max-width: 620px) 47vw, 24vw"
                  />
                  <span className="shelf-tag">{shelf.tag}</span>
                </div>
                <div className="shelf-label">
                  <div>
                    <h3>{shelf.title}</h3>
                    <p>{shelf.caption}</p>
                  </div>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 7. HOW IT WORKS */}
        <section id="how" className="how-market" aria-labelledby="how-title">
          <div className="container">
            <motion.div className="spread-heading" {...revealProps}>
              <div>
                <p className="market-kicker"><span /> End-to-end journey</p>
                <h2 id="how-title">How Byoo <em>works.</em></h2>
              </div>
              <Link href="/onboarding" className="button secondary small">
                Try interactive walkthrough <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </motion.div>

            <ol className="how-cards">
              <motion.li className="how-card" {...revealProps}>
                <span className="how-step">01</span>
                <h3>Find or start a neighborhood pool</h3>
                <p>
                  Browse forming pools in your Islamabad sector, compare wholesale savings, and check the local collection hub and deadline.
                </p>
              </motion.li>
              <motion.li className="how-card" {...revealProps}>
                <span className="how-step">02</span>
                <h3>Choose your quantity</h3>
                <p>
                  Reserve the quantity your household needs. Once the group hits the wholesale MOQ, Stripe sandbox checkout opens.
                </p>
              </motion.li>
              <motion.li className="how-card" {...revealProps}>
                <span className="how-step">03</span>
                <h3>Inspect &amp; collect with 4 digits</h3>
                <p>
                  Track LBI approval and hub inspection live. When your batch arrives, reveal your private four-digit handover code in My pools.
                </p>
              </motion.li>
            </ol>
          </div>
        </section>

        {/* 8. TRUST & TECHNICAL ARCHITECTURE */}
        <section id="architecture" className="container trust-section" aria-labelledby="trust-title">
          <motion.div className="section-header" {...revealProps}>
            <h2 id="trust-title">Know what to expect.</h2>
          </motion.div>

          <div className="trust-grid">
            <motion.article className="trust-card" {...revealProps}>
              <div className="trust-icon"><Layers size={20} aria-hidden="true" /></div>
              <h3>A minimum for each pool</h3>
              <p>
                See how many packs the group still needs and when pledges close.
              </p>
            </motion.article>

            <motion.article className="trust-card" {...revealProps}>
              <div className="trust-icon"><ShieldCheck size={20} aria-hidden="true" /></div>
              <h3>Sandbox checkout</h3>
              <p>
                Checkout shows the full price, including the Rs 40 fee. Only test cards are accepted.
              </p>
            </motion.article>

            <motion.article className="trust-card" {...revealProps}>
              <div className="trust-icon"><Sparkles size={20} aria-hidden="true" /></div>
              <h3>Local collection</h3>
              <p>
                Find the hub, check its instructions and open your private pass when your order is ready.
              </p>
            </motion.article>
          </div>
        </section>

        {/* 9. COMMON QUESTIONS */}
        <section className="container market-faq" aria-labelledby="faq-title">
          <div>
            <p className="market-kicker"><span /> Questions</p>
            <h2 id="faq-title">Common <em>questions.</em></h2>
            <p className="section-deck">
              Everything you need to know about joining pools, test payments, and neighborhood pickup hubs.
            </p>
          </div>
          <div className="faq-list">
            <details>
              <summary>When do I check out?</summary>
              <p>
                Your pool opens checkout after it reaches the wholesale minimum. The pool tracker shows the exact authorization deadline.
              </p>
            </details>
            <details>
              <summary>How are payments handled?</summary>
              <p>
                Byoo uses Stripe in test mode. No real funds move.
              </p>
            </details>
            <details>
              <summary>Which neighborhoods can join?</summary>
              <p>
                The explorer supports major Islamabad sectors including G-9, F-8, F-10, I-8, E-11, and DHA. A pool&apos;s participation radius can expand up to 10 km.
              </p>
            </details>
            <details>
              <summary>What happens if a pool expires or an order has an issue?</summary>
              <p>
                Expired pools close to new pledges. For inspected orders, households can file a dispute from My pools for platform admin review and simulated partial or full refund.
              </p>
            </details>
          </div>
        </section>

        {/* 10. FINAL CONVERSION BANNER */}
        <section className="container cta-banner-wrap" aria-labelledby="cta-title">
          <motion.div className="cta-banner" {...revealProps}>
            <div>
              <p className="cta-kicker">Ready to pool in Islamabad?</p>
              <h2 id="cta-title">Join a forming pool in minutes.</h2>
              <p>Explore active staples in your sector or open a new wholesale pool for your street.</p>
            </div>
            <div className="actions">
              <Link href="/discover" className="button button-lg cta-primary">
                Explore nearby pools <ArrowUpRight size={17} aria-hidden="true" />
              </Link>
              <Link href="/create" className="button secondary button-lg cta-secondary">
                Start a pool
              </Link>
            </div>
          </motion.div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
