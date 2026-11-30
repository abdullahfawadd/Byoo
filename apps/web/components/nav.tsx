"use client";

import Link from "next/link";
import { ArrowUpRight, Moon, Sun, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { toggleTheme, useDarkTheme } from "../lib/preferences";
import { Brand } from "./brand";

const primaryLinks = [
  { href: "/discover", label: "Discover", routes: ["/discover", "/pool", "/tracker", "/create"] },
  { href: "/catalog", label: "Catalog", routes: ["/catalog", "/product"] },
  { href: "/my-pools", label: "My pools", routes: ["/my-pools", "/checkout"] },
];

export function Nav() {
  const dark = useDarkTheme();
  const pathname = usePathname();
  const accountRoutes = ["/profile", "/settings", "/activity", "/transactions", "/disputes", "/dispute", "/sign-in"];
  return <header className="site-header">
    <div className="nav-inner">
      <Brand />
      <nav aria-label="Main navigation">
        {primaryLinks.map(({ href, label, routes }) => (
          <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined} data-section-active={routes.includes(`/${pathname.split("/")[1]}`) || undefined}>{label}</Link>
        ))}
      </nav>
      <div className="nav-right">
        <button type="button" className="icon-button theme-toggle" onClick={toggleTheme} aria-label={dark ? "Use light theme" : "Use dark theme"}>
          {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
        </button>
        <Link className="button secondary small account-button" href="/profile" aria-current={pathname === "/profile" ? "page" : undefined} data-section-active={accountRoutes.includes(`/${pathname.split("/")[1]}`) || undefined}><UserRound size={16} aria-hidden="true" /> Account</Link>
      </div>
    </div>
  </header>;
}

export function SiteFooter() {
  return <footer className="site-footer">
    <div className="container footer">
      <Brand />
      <p>Islamabad · Academic demo</p>
      <Link className="text-link" href="/discover">Explore Islamabad <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </div>
  </footer>;
}
