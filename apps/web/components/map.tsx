"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { MapPin } from "lucide-react";
import L from "leaflet";
import { Circle, MapContainer, Marker, Popup, TileLayer, useMap } from "react-leaflet";
import type { Pool } from "@byoo/contracts";
import { formatPkr } from "@byoo/contracts";

function MoveTo({ lat, lng, radius }: { lat: number; lng: number; radius?: number }) {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    function fit() {
      if (!container.clientWidth) return;
      map.invalidateSize();
      if (radius) map.fitBounds(L.latLng(lat, lng).toBounds(radius * 2400), { maxZoom: 14, animate: false });
      else map.setView([lat, lng], 13, { animate: false });
    }
    const observer = new ResizeObserver(fit);
    observer.observe(container);
    fit();
    return () => observer.disconnect();
  }, [lat, lng, map, radius]);
  return null;
}

export default function PoolMap({ pools, selected, center, onSelect }: {
  pools: Pool[]; selected?: Pool; center: {lat: number;lng: number}; onSelect: (id: string) => void;
}) {
  const [tilesUnavailable,setTilesUnavailable] = useState(false);
  const groups = new Map<string,Pool[]>();
  for (const pool of pools) {
    const key = `${pool.lat},${pool.lng}`;
    groups.set(key,[...(groups.get(key)??[]),pool]);
  }
  return <div className="map-pane"><span className="map-label"><MapPin size={14} aria-hidden="true" /> Islamabad demo coverage</span>
    {tilesUnavailable && <p className="map-notice" role="status">Some map tiles are unavailable. You can still browse the pool list.</p>}
    <MapContainer center={[center.lat, center.lng]} zoom={13} className="pool-map" scrollWheelZoom={false}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" eventHandlers={{tileerror:()=>setTilesUnavailable(true)}} />
      <MoveTo lat={selected?.lat ?? center.lat} lng={selected?.lng ?? center.lng} radius={selected?.radiusKm}/>
      {selected && <Circle center={[selected.lat,selected.lng]} radius={selected.radiusKm * 1000} pathOptions={{ color: "#5144e8", fillOpacity: 0.13, weight: 2 }} />}
      {[...groups].map(([key,group]) => {
        const pool = group.find(item=>item.id===selected?.id) ?? group[0]!;
        const label = group.length > 1 ? `${group.length} pools` : `${Math.round(100*pool.currentQuantity/pool.targetMoq)}%`;
        return <Marker key={key} title={`${pool.sector} · ${label}`} position={[pool.lat,pool.lng]} eventHandlers={{ click: () => onSelect(pool.id) }}
          icon={L.divIcon({className:`byoo-pin${selected?.id===pool.id?" selected":""}`,html:label,iconSize:[52,30],iconAnchor:[26,15]})}>
          <Popup><strong>{pool.sector}</strong>{group.map(item=><div key={item.id} className="map-pool"><Link href={`/pool/${item.id}`}>{item.product.name}</Link><small>{formatPkr(item.wholesalePrice)} · {item.currentQuantity}/{item.targetMoq} units</small></div>)}</Popup>
        </Marker>;
      })}
    </MapContainer></div>;
}
