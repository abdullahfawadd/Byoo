"use client";
import Image from "next/image";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, List, LocateFixed, Map as MapIcon, MapPin, Plus, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { estimateOrder, formatPkr, sectors, type Category, type Pool, type Product, type Sector } from "@byoo/contracts";
import { api, errorText } from "../lib/api";
import { saveSector, useSector } from "../lib/preferences";
import { useSharedPosition } from "../app/providers";
import { ProductArt, ProductGallery } from "./product-art";

const PoolMap = dynamic(() => import("./map"), { ssr: false, loading: () => <div className="map-pane pool-map" role="status">Loading map…</div> });

export function SectorSelect({value, onChange}: {value: Sector; onChange: (sector: Sector) => void}) {
  return <label>Islamabad sector<select value={value} onChange={event => onChange(event.target.value as Sector)}>
    {sectors.map(sector => <option key={sector.id} value={sector.id}>{sector.label}</option>)}
  </select></label>;
}

export function Discovery({initialCategory = ""}: {initialCategory?: string}) {
  const sector = useSector();
  const {position: location, setPosition: setLocation} = useSharedPosition();
  const [locationStatus, setLocationStatus] = useState("");
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim());
  const [category, setCategory] = useState(initialCategory);
  const [radius, setRadius] = useState(2.5);
  const [view, setView] = useState<"list" | "map">("list");
  const [selected, setSelected] = useState<string>();
  const center = location ?? sectors.find(item => item.id === sector) ?? sectors[0];
  const categories = useQuery({queryKey: ["categories"], queryFn: () => api<Category[]>("/catalog/categories")});
  const pools = useQuery({queryKey: ["pools", sector, location, query, category, radius], queryFn: () => {
    const params = new URLSearchParams({sector, q: query, category, radiusKm: String(radius)});
    if (location) { params.set("lat", String(location.lat)); params.set("lng", String(location.lng)); }
    return api<Pool[]>(`/pools/nearby?${params}`);
  }, refetchInterval: 25_000});
  const active = pools.data?.find(pool => pool.id === selected) ?? pools.data?.[0];

  function locate() {
    if (!navigator.geolocation) { setLocationStatus("Location is unavailable. Choose your sector."); return; }
    setLocationStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (coords.latitude < 33.60 || coords.latitude > 33.78 || coords.longitude < 72.90 || coords.longitude > 73.16) {
        setLocationStatus("Choose an Islamabad sector to view demo pools."); return;
      }
      setLocation({lat: coords.latitude, lng: coords.longitude});
      setLocationStatus("");
    }, () => setLocationStatus("Location is unavailable. Choose your sector."), {timeout: 8000, maximumAge: 60000});
  }

  return <>
    <header className="page-head market-head"><div><p className="market-kicker"><span /> Islamabad pool explorer</p>
      <h1>Buy with your <em>neighborhood.</em></h1><p>Find forming grocery pools, compare their prices and see where you’ll collect.</p></div>
      <Link className="button" href="/create"><Plus size={17} aria-hidden="true" /> Start a pool</Link>
    </header>
    <div className="explorer-filters">
      <label>Search pools<span className="search-field"><Search size={17} aria-hidden="true" /><input value={q} maxLength={100} placeholder="Rice, tea, oil…" onChange={event => setQ(event.target.value)} type="search" /></span></label>
      <SectorSelect value={sector} onChange={value => { saveSector(value); setLocation(undefined); setLocationStatus(""); }} />
      <label>Category<select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.data?.map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
      <label>Search radius<select value={radius} onChange={event => setRadius(Number(event.target.value))}>{[2.5, 5, 7.5, 10].map(km => <option key={km} value={km}>{km} km</option>)}</select></label>
    </div>
    <div className="location-bar"><button type="button" className="text-link" onClick={location ? () => { setLocation(undefined); setLocationStatus(""); } : locate}><LocateFixed size={15} /> {location ? "Clear current location" : "Use current location"}</button>
      {locationStatus && <p role="status">{locationStatus}</p>}</div>
    <div className="mobile-map-controls" role="group" aria-label="Explorer view">
      <button type="button" className="button secondary small" aria-pressed={view === "list"} onClick={() => setView("list")}><List size={16} /> List view</button>
      <button type="button" className="button secondary small" aria-pressed={view === "map"} onClick={() => setView("map")}><MapIcon size={16} /> Map view</button>
    </div>
    <div className="explorer" data-mobile-view={view}>
      <div className="explorer-list"><div className="explorer-results"><h2>Nearby pools</h2>{pools.data && <span aria-live="polite">{pools.data.length} {pools.data.length === 1 ? "result" : "results"}</span>}</div>
        {pools.isPending ? <p className="empty" role="status">Loading pools…</p> : pools.isError ? <p className="error" role="alert">{errorText(pools.error)} <button type="button" className="text-link" onClick={() => void pools.refetch()}>Try again</button></p> :
          !pools.data.length ? <p className="empty"><Image alt="" className="market-scene" width={128} height={128} src="/empty.webp"/>No matching pools. Try another category or sector, or start a pool.</p> :
          <ul className="pool-list">{pools.data.map(pool => <li key={pool.id} className="pool-list-item">
            <button type="button" onClick={() => setSelected(pool.id)} aria-pressed={active?.id === pool.id}>
              <ProductArt product={pool.product} decorative />
              <span className="list-offer-copy"><strong>{pool.product.name}</strong><span><MapPin size={12} /> {pool.sector} · {pool.product.unit}</span>
                <span className="list-price">{formatPkr(pool.wholesalePrice)} <small>wholesale</small></span>
                <progress value={pool.currentQuantity} max={pool.targetMoq} aria-label="Pool fill" />
                <span>{pool.currentQuantity} / {pool.targetMoq} pledged</span>
                {pool.forecast && <span className="forecast-tag">{pool.forecast.fallback?"Rule estimate":"AI forecast"} · {Math.round(100*pool.forecast.probability)}% chance of reaching target</span>}</span>
            </button><Link href={`/pool/${pool.id}`} className="icon-button" aria-label={`View ${pool.product.name} pool`}><ArrowUpRight size={18} /></Link>
          </li>)}</ul>}
      </div>
      <div className="explorer-map">
        <PoolMap center={center} pools={pools.data ?? []} selected={active} onSelect={setSelected} />
        {active && <div className="map-offer"><div><p className="eyebrow">On the map · {active.sector}</p><h3>{active.product.name}</h3>
          <p>{active.distanceKm != null ? `${active.distanceKm.toFixed(1)} km away` : `${active.radiusKm} km radius`} · {active.participants} participants · {formatPkr(estimateOrder(1, active.retailPrice, active.wholesalePrice).netSavings)} net savings on one pack</p>
          <p>Closes {new Date(active.expiresAt).toLocaleString("en-PK", {timeZone: "Asia/Karachi", dateStyle: "medium", timeStyle: "short"})}</p></div>
          <Link className="button small" href={`/pool/${active.id}`}>View selected pool <ArrowRight size={15} /></Link></div>}
      </div>
    </div>
  </>;
}

export function Catalog({productId, initialCategory = ""}: {productId?: string; initialCategory?: string}) {
  const [q, setQ] = useState("");
  const [category, setCategory] = useState(initialCategory);
  const term = useDeferredValue(q.trim());
  const filters = new URLSearchParams({q: term, category});
  const items = useQuery({queryKey: ["catalog", productId, term, category], queryFn: async () => productId ? [await api<Product>(`/catalog/products/${productId}`)] : api<Product[]>(`/catalog/products?${filters}`)});
  const categories = useQuery({queryKey: ["categories"], queryFn: () => api<Category[]>("/catalog/categories")});
  const product = productId ? items.data?.[0] : undefined;
  if (product) {
    const quote = estimateOrder(1, product.retailPrice, product.wholesalePrice);
    return <><Link className="text-link back-link" href="/catalog"><ArrowLeft size={15} /> Back to catalog</Link>
      <div className="product-detail content-grid"><ProductGallery product={product} /><section className="stack">
        <p className="market-kicker"><span /> {product.category.name} · {product.unit}</p><h1>{product.name}</h1><p>{product.description}</p>
        <dl className="quote"><div><dt>Retail benchmark per pack</dt><dd>{formatPkr(product.retailPrice)}</dd></div><div><dt>Wholesale per pack</dt><dd>{formatPkr(product.wholesalePrice)}</dd></div><div><dt>Minimum pool size</dt><dd>{product.targetMoq} units</dd></div><div className="saving"><dt>Net savings on one pack</dt><dd>{formatPkr(quote.netSavings)}</dd></div></dl>
        <p>Each simulated order includes a flat {formatPkr(quote.platformFee)} platform fee.</p>
        <div className="actions"><Link className="button" href={`/create?product=${product.id}`}>Start a pool <Plus size={16} /></Link><Link className="text-link" href={`/discover?category=${product.category.slug}`}>Explore similar pools <ArrowRight size={16} /></Link></div>
      </section></div></>;
  }
  return <><header className="page-head market-head"><div><p className="market-kicker"><span /> Islamabad pantry</p><h1>{productId ? "Product details" : <>Wholesale <em>catalog.</em></>}</h1><p>Pack sizes, prices and the minimum each neighborhood needs to order.</p></div></header>
    {!productId && <div className="catalog-filters">
      <label>Search products<span className="search-field"><Search size={18} /><input type="search" placeholder="Search by product name" value={q} onChange={event => setQ(event.target.value)} /></span></label>
      <label>Category<select value={category} onChange={event => setCategory(event.target.value)}><option value="">All categories</option>{categories.data?.map(c => <option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
    </div>}
    {items.isPending ? <p className="surface-message" role="status">Loading catalog…</p> : items.isError ? <div className="surface-message"><p className="error" role="alert">{errorText(items.error)}</p><button type="button" className="text-link" onClick={() => void items.refetch()}>Try again</button></div> : !items.data.length ? <p className="empty">No products match your filters.</p> :
      <div className="catalog-grid">{items.data.map(item =>
        <article className="product-tile" key={item.id}>
          <Link className="tile-photo" href={`/product/${item.id}`} aria-label={`View ${item.name}`}><ProductArt product={item} decorative /><span>{item.unit}</span></Link>
          <div className="product-tile-body"><p className="eyebrow">{item.category.name}</p><h2><Link href={`/product/${item.id}`}>{item.name}</Link></h2>
            <div className="product-tile-price"><strong>{formatPkr(item.wholesalePrice)}</strong> <span>wholesale</span><p>{formatPkr(item.retailPrice)} retail · {item.targetMoq} unit minimum</p></div>
            <div className="product-tile-actions"><Link className="text-link" href={`/product/${item.id}`}>Product details <ArrowUpRight size={15} /></Link><Link className="text-link" href={`/create?product=${item.id}`}>Start a pool <Plus size={15} /></Link></div>
          </div>
        </article>)}</div>}
  </>;
}
