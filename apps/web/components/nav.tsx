"use client";
import Link from "next/link";
import { MapPin, Moon, Sun, ArrowUpRight } from "lucide-react";
import { usePathname } from "next/navigation";
import { toggleTheme, useDarkTheme } from "../lib/preferences";
import { Brand } from "./brand";

export function Nav() {
  const dark = useDarkTheme();
  const pathname = usePathname();
  return <header className="site-header"><div className="nav-inner">
    <Brand /><nav aria-label="Main navigation">
      <Link href="/discover" aria-current={pathname==="/discover"?"page":undefined}><MapPin size={16} /> Discover</Link>
      <Link href="/catalog" aria-current={pathname==="/catalog"?"page":undefined}>Catalog</Link><Link href="/my-pools" aria-current={pathname==="/my-pools"?"page":undefined}>My pools</Link>
    </nav><div className="nav-right">
      <button className="icon-button" onClick={toggleTheme} aria-label={dark ? "Use light theme" : "Use dark theme"}>{dark ? <Sun size={18}/> : <Moon size={18}/>}</button>
      <Link className="button small" href="/profile">Account <ArrowUpRight size={15}/></Link>
    </div></div></header>;
}
