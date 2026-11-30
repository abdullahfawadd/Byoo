"use client";

import dynamic from "next/dynamic";
import { ProductArt } from "./product-art";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, List, LocateFixed, Map as MapIcon, MapPin, Plus, Search } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { estimateOrder, formatPkr, sectors, type Category, type Pool, type Product, type Sector } from "@byoo/contracts";
import { api, errorText } from "../lib/api";
import { saveSector, useSector } from "../lib/preferences";
import { useSharedPosition } from "../app/providers";

const PoolMap = dynamic(() => import("./map"), { ssr: false, loading: () => <div className="pool-map" role="status">Loading map…</div> });

export function SectorSelect({value,onChange}: {value: Sector; onChange:(sector:Sector)=>void}) {
  return <label>Islamabad sector<select value={value} onChange={e=>onChange(e.target.value as Sector)}>{sectors.map(sector => <option key={sector.id} value={sector.id}>{sector.label}</option>)}</select></label>;
}

export function Discovery({initialCategory = ""}: {initialCategory?: string}) {
  const sector = useSector();
  const {position:location,setPosition:setLocation} = useSharedPosition();
  const [locationStatus,setLocationStatus] = useState("");
  const [q,setQ] = useState("");
  const query = useDeferredValue(q.trim());
  const [category,setCategory] = useState(initialCategory);
  const [radius,setRadius] = useState(2.5);
  const [view,setView] = useState<"list"|"map">("list");
  const [selected,setSelected] = useState<string>();
  const center = location ?? sectors.find(item=>item.id===sector) ?? sectors[0];
  const categories=useQuery({queryKey:["categories"],queryFn:()=>api<Category[]>("/catalog/categories")});
  const pools=useQuery({queryKey:["pools",sector,location,query,category,radius],queryFn:()=>{
    const params=new URLSearchParams({sector,q:query,category,radiusKm:String(radius)});
    if(location){params.set("lat",String(location.lat));params.set("lng",String(location.lng));}
    return api<Pool[]>(`/pools/nearby?${params}`);
  },refetchInterval:25_000});
  const active = pools.data?.find(p=>p.id===selected) ?? pools.data?.[0];

  function locate() {
    if (!navigator.geolocation) { setLocationStatus("Location is unavailable. Choose your sector."); return; }
    setLocationStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(({coords}) => {
      if (coords.latitude < 33.60 || coords.latitude > 33.78 || coords.longitude < 72.90 || coords.longitude > 73.16) {
        setLocationStatus("Choose an Islamabad sector to view demo pools."); return;
      }
      setLocation({lat:coords.latitude,lng:coords.longitude});
      setLocationStatus("");
    }, () => setLocationStatus("Location is unavailable. Choose your sector."), {timeout:8000,maximumAge:60000});
  }

  return <>
    <div className="page-head market-head">
      <div><p className="eyebrow"><MapPin size={14} aria-hidden="true" /> Islamabad pool explorer</p><h1>Buy with your neighborhood.</h1><p>Find forming pools for everyday essentials in your sector.</p></div>
      <Link className="button" href="/create"><Plus size={17} aria-hidden="true" /> Start a pool</Link>
    </div>
    <div className="mobile-map-controls" role="group" aria-label="Explorer view">
      <button type="button" className="button secondary small" aria-pressed={view==="list"} onClick={()=>setView("list")}><List size={17} aria-hidden="true" /> List view</button>
      <button type="button" className="button secondary small" aria-pressed={view==="map"} onClick={()=>setView("map")}><MapIcon size={17} aria-hidden="true" /> Map view</button>
    </div>
    <div className="explorer" data-mobile-view={view}>
      <div className="explorer-list">
        <label>Search pools<span className="search-field"><Search size={17} aria-hidden="true" /><input value={q} maxLength={100} placeholder="Rice, tea, oil…" onChange={e=>setQ(e.target.value)} type="search"/></span></label>
        <SectorSelect value={sector} onChange={value=>{saveSector(value);setLocation(undefined);setLocationStatus("");}}/>
        <div className="search-row"><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>
          <option value="">All categories</option>{categories.data?.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}
        </select></label><label>Search radius<select value={radius} onChange={e=>setRadius(Number(e.target.value))}>{[2.5,5,7.5,10].map(km=><option key={km} value={km}>{km} km</option>)}</select></label></div>
        {location ? <button type="button" className="text-link location-action" onClick={()=>{setLocation(undefined);setLocationStatus("");}}><LocateFixed size={15} aria-hidden="true" /> Using current location · Clear</button> : <button type="button" className="text-link location-action" onClick={locate}><LocateFixed size={15} aria-hidden="true" /> Use current location</button>}
        {locationStatus && <p role="status">{locationStatus}</p>}
        <div className="explorer-results"><h2>Nearby pools</h2>{pools.data && <span className="chip" aria-live="polite">{pools.data.length} {pools.data.length === 1 ? "result" : "results"}</span>}</div>
        {pools.isPending ? <p role="status">Loading pools…</p> : pools.isError ? <p className="error" role="alert">{errorText(pools.error)}</p> : !pools.data.length ? <p className="empty">No matching pools. Try another category or sector, or start a pool.</p> :
        <ul className="pool-list">{pools.data.map(pool => <li key={pool.id} className="pool-list-item">
          <button type="button" onClick={()=>setSelected(pool.id)} aria-pressed={active?.id===pool.id}>
            <strong>{pool.product.name}</strong><p><MapPin size={13} aria-hidden="true" /> {pool.sector} · {pool.product.unit} · {pool.distanceKm==null ? `${pool.radiusKm} km radius` : `${pool.distanceKm.toFixed(1)} km away`}</p>
            <progress value={pool.currentQuantity} max={pool.targetMoq} aria-label="Pool fill"/>
            <p>{pool.currentQuantity} / {pool.targetMoq} pledged · {pool.participants} participants</p>
            <p className="pool-list-price"><b>{formatPkr(pool.wholesalePrice)}</b> wholesale · {formatPkr(estimateOrder(1,pool.retailPrice,pool.wholesalePrice).netSavings)} net savings</p>
          </button><Link href={`/pool/${pool.id}`} className="icon-button" aria-label={`View ${pool.product.name} pool`}><ArrowUpRight size={17} aria-hidden="true" /></Link>
        </li>)}</ul>}
      </div>
      <PoolMap center={center} pools={pools.data ?? []} selected={active} onSelect={setSelected}/>
    </div>
    {active && <div className="panel heading-row selected-pool"><div><p className="eyebrow">Selected demo pool</p><h3>{active.product.name}</h3><p>{active.sector} · {active.radiusKm} km radius · Ends {new Date(active.expiresAt).toLocaleString("en-PK",{timeZone:"Asia/Karachi",dateStyle:"medium",timeStyle:"short"})}</p></div><Link className="button" href={`/pool/${active.id}`}>View selected pool <ArrowRight size={16} aria-hidden="true" /></Link></div>}
  </>;
}

export function Catalog({ productId, initialCategory = "" }: {productId?:string;initialCategory?:string}) {
  const [q,setQ]=useState("");
  const [category,setCategory]=useState(initialCategory);
  const term=useDeferredValue(q.trim());
  const filters=new URLSearchParams({q:term,category});
  const items=useQuery({queryKey:["catalog",productId,term,category],queryFn:async()=>productId?[await api<Product>(`/catalog/products/${productId}`)]:api<Product[]>(`/catalog/products?${filters}`)});
  const categories=useQuery({queryKey:["categories"],queryFn:()=>api<Category[]>("/catalog/categories")});
  const product = productId ? items.data?.[0] : undefined;
  if (product) {
    const quote = estimateOrder(1,product.retailPrice,product.wholesalePrice);
    return <><Link className="text-link back-link" href="/catalog">← Back to catalog</Link>
      <div className="product-detail content-grid"><ProductArt product={product}/><section className="stack">
        <p className="eyebrow">{product.category.name} · {product.unit}</p><h1>{product.name}</h1><p>{product.description}</p>
        <dl className="quote"><div><dt>Retail benchmark per pack</dt><dd>{formatPkr(product.retailPrice)}</dd></div><div><dt>Wholesale per pack</dt><dd>{formatPkr(product.wholesalePrice)}</dd></div><div><dt>Minimum pool size</dt><dd>{product.targetMoq} units</dd></div><div className="saving"><dt>Net savings on one pack</dt><dd>{formatPkr(quote.netSavings)}</dd></div></dl>
        <p>Each simulated order includes a flat {formatPkr(quote.platformFee)} platform fee.</p>
        <div className="actions"><Link className="button" href={`/create?product=${product.id}`}>Start a pool <Plus size={16}/></Link><Link className="text-link" href={`/discover?category=${product.category.slug}`}>Explore similar pools <ArrowRight size={16}/></Link></div>
      </section></div></>;
  }
  return <><div className="page-head market-head"><div><p className="eyebrow">Everyday essentials</p><h1>{productId ? "Product details" : "Wholesale catalog"}</h1><p>Compare demo prices and minimum order sizes for the Islamabad market.</p></div></div>
    {!productId && <div className="panel catalog-filters">
      <label>Search products<span className="search-field"><Search size={18} aria-hidden="true" /><input type="search" placeholder="Search by product name" value={q} onChange={e=>setQ(e.target.value)} /></span></label>
      <label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.data?.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label>
    </div>}
    {items.isPending ? <p className="surface-message" role="status">Loading catalog…</p> : items.isError ? <p className="surface-message error" role="alert">{errorText(items.error)}</p> : !items.data.length ? <p className="empty">No products match your filters.</p> :
      <div className="catalog-grid">{items.data.map(product => (
        <article className="product-tile" key={product.id}>
          <ProductArt product={product} decorative />
          <div className="product-tile-body">
            <div className="product-tile-meta"><span className="chip">{product.category.name}</span><p>{product.unit} · {product.targetMoq} unit minimum</p></div>
            <h2>{product.name}</h2>
            <div className="product-tile-price"><strong>{formatPkr(product.wholesalePrice)} <small>wholesale</small></strong><p>{formatPkr(product.retailPrice)} retail benchmark</p></div>
            <div className="product-tile-actions">
              <Link className="text-link" href={`/product/${product.id}`}>Product details <ArrowUpRight size={16} aria-hidden="true" /></Link>
              <Link className="button secondary small" href={`/create?product=${product.id}`}>Start a pool</Link>
            </div>
          </div>
        </article>
      ))}</div>}
  </>;
}
