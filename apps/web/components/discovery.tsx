"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, LocateFixed, MapPin, Plus, Search } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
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
    <div className="page-head"><div><p className="eyebrow"><MapPin size={14} className="inline"/> ISLAMABAD</p><h1>Buy with your neighborhood.</h1><p>Explore forming pools for everyday essentials. Listings are demonstrations.</p></div><Link className="button" href="/create"><Plus size={17}/> Start a pool</Link></div>
    <div className="mobile-map-controls" aria-label="Explorer view"><button type="button" className="button secondary small" aria-pressed={view==="list"} onClick={()=>setView("list")}>List view</button><button type="button" className="button secondary small" aria-pressed={view==="map"} onClick={()=>setView("map")}>Map view</button></div>
    <div className="explorer" data-mobile-view={view}>
      <div className="explorer-list">
        <div className="search-row"><label>Search pools<input value={q} maxLength={100} placeholder="Rice, tea, oil…" onChange={e=>setQ(e.target.value)} type="search"/></label>
          <SectorSelect value={sector} onChange={value=>{saveSector(value);setLocation(undefined);setLocationStatus("");}}/></div>
        <div className="search-row"><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}>
          <option value="">All categories</option>{categories.data?.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}
        </select></label><label>Search radius<select value={radius} onChange={e=>setRadius(Number(e.target.value))}>{[2.5,5,7.5,10].map(km=><option key={km} value={km}>{km} km</option>)}</select></label></div>
        {location ? <button className="button secondary small" onClick={()=>{setLocation(undefined);setLocationStatus("");}}><LocateFixed size={15}/> Using current location · Clear</button> : <button className="button secondary small" onClick={locate}><LocateFixed size={15}/> Use current location</button>}
        {locationStatus && <p role="status">{locationStatus}</p>}
        {pools.isPending ? <p role="status">Loading pools…</p> : pools.isError ? <p className="error" role="alert">{errorText(pools.error)}</p> : !pools.data.length ? <p className="empty">No matching pools. Try another category or sector, or start a pool.</p> :
        <ul className="pool-list">{pools.data.map(pool => <li key={pool.id} className="pool-list-item">
          <button type="button" onClick={()=>setSelected(pool.id)} aria-pressed={active?.id===pool.id}>
            <strong>{pool.product.name}</strong><p>{pool.sector} · {pool.product.unit} · {pool.distanceKm==null ? `${pool.radiusKm} km radius` : `${pool.distanceKm.toFixed(1)} km away`}</p>
            <progress value={pool.currentQuantity} max={pool.targetMoq} aria-label="Pool fill"/>
            <p>{pool.currentQuantity} / {pool.targetMoq} pledged · {pool.participants} participants</p>
            <p>{formatPkr(pool.wholesalePrice)} wholesale · {formatPkr(estimateOrder(1,pool.retailPrice,pool.wholesalePrice).netSavings)} net savings</p>
          </button><Link href={`/pool/${pool.id}`} className="icon-button" aria-label={`View ${pool.product.name} pool`}><ArrowRight size={17}/></Link>
        </li>)}</ul>}
      </div>
      <PoolMap center={center} pools={pools.data ?? []} selected={active} onSelect={setSelected}/>
    </div>
    {active && <div className="panel heading-row" style={{marginTop:16}}><div><h3>{active.product.name}</h3><p>{active.sector} · {active.radiusKm} km radius · Ends {new Date(active.expiresAt).toLocaleString("en-PK",{timeZone:"Asia/Karachi",dateStyle:"medium",timeStyle:"short"})}</p></div><Link className="button" href={`/pool/${active.id}`}>View selected pool <ArrowRight size={16}/></Link></div>}
  </>;
}

const productColors: Record<string,string> = { "RICE-5KG":"#5444e8","ATTA-10KG":"#9c6539","OIL-5L":"#edb53e","TEA-900G":"#37434b","GHEE-5KG":"#6e7935","DAAL-5KG":"#bc644d" };

export function ProductArt({ product }: { product: Product }) {
  const grainId = useId();
  const [failedImage,setFailedImage] = useState<string>();
  if (product.imageUrl && product.imageUrl !== failedImage) {
    return <div className="product-art"><Image src={product.imageUrl} width={440} height={265} alt={product.name} unoptimized onError={()=>setFailedImage(product.imageUrl!)}/></div>;
  }
  const oil = product.sku === "OIL-5L" || product.sku === "GHEE-5KG";
  return <div className="product-art"><svg viewBox="0 0 280 164" width="100%" height="164" role="img" aria-label={`${product.name} demonstration packaging illustration`}>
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
  return <><div className="page-head"><div><p className="eyebrow">EVERYDAY ESSENTIALS</p><h1>{productId ? "Product details" : "Wholesale catalog"}</h1><p>Representative prices and minimum orders for the Islamabad demo.</p></div></div>
    {!productId && <div className="panel content-grid"><label>Search products <div style={{display:"flex",gap:8,alignItems:"center"}}><Search size={19}/><input type="search" value={q} onChange={e=>setQ(e.target.value)}/></div></label><label>Category<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">All categories</option>{categories.data?.map(c=><option key={c.id} value={c.slug}>{c.name}</option>)}</select></label></div>}
    {items.isPending ? <p role="status">Loading catalog…</p> : items.isError ? <p className="error" role="alert">{errorText(items.error)}</p> : !items.data.length ? <p className="empty">No products match your filters.</p> : <div className="catalog-grid" style={{marginTop:16}}>{items.data.map(product=>
      <article className="product-tile" key={product.id}><ProductArt product={product}/><span className="chip">{product.category.name}</span><h3>{product.name}</h3><p>{product.unit} · MOQ {product.targetMoq}</p><strong>{formatPkr(product.wholesalePrice)} wholesale</strong><p>{formatPkr(product.retailPrice)} retail benchmark</p>{productId ? <p>{product.description}</p> : <Link className="text-link" href={`/product/${product.id}`}>Product details <ArrowRight size={16}/></Link>}<Link className="button secondary small" href={`/create?product=${product.id}`}>Start a pool</Link></article>)}</div>}
  </>;
}
