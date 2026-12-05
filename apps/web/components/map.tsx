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
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    let positioned = false;
    function fit(animate: boolean) {
      if (!container.clientWidth || !container.clientHeight) return;
      map.invalidateSize({ pan: false });
      map.stop();
      const center = L.latLng(lat, lng);
      if (radius) {
        const bounds = center.toBounds(radius * 2400);
        const options = { maxZoom: 14, padding: L.point(24, 24), duration: 0.48 };
        if (animate && !reducedMotion.matches) map.flyToBounds(bounds, options);
        else map.fitBounds(bounds, { ...options, animate: false });
      } else {
        map.setView(center, 13, { animate: false });
      }
      positioned = true;
    }
    const observer = new ResizeObserver(() => {
      if (positioned) map.invalidateSize({ animate: false, debounceMoveend: true });
      else fit(false);
    });
    observer.observe(container);
    fit(Boolean(radius));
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
      {selected && <Circle key={selected.id} center={[selected.lat,selected.lng]} radius={selected.radiusKm * 1000} interactive={false}
        pathOptions={{ className:"pool-coverage", color:"#34363c", fillColor:"#667085", fillOpacity:0.12, dashArray:"5 5", weight:2 }} />}
      {[...groups].map(([key,group]) => {
        const pool = group.find(item=>item.id===selected?.id) ?? group[0]!;
        const label = group.length > 1 ? `${group.length} pools` : `${Math.round(100*pool.currentQuantity/pool.targetMoq)}%`;
        return <Marker key={key} title={`${pool.sector} · ${label}`} position={[pool.lat,pool.lng]} zIndexOffset={selected?.id===pool.id ? 1000 : 0} eventHandlers={{ click: () => onSelect(pool.id) }}
          icon={L.divIcon({className:`byoo-pin${selected?.id===pool.id?" selected":""}`,html:`<span>${label}</span>`,iconSize:[56,36],iconAnchor:[28,18]})}>
          <Popup><strong>{pool.sector}</strong>{group.map(item=><div key={item.id} className="map-pool"><Link href={`/pool/${item.id}`}>{item.product.name}</Link><small>{formatPkr(item.wholesalePrice)} · {item.currentQuantity}/{item.targetMoq} units</small></div>)}</Popup>
        </Marker>;
      })}
    </MapContainer></div>;
}
