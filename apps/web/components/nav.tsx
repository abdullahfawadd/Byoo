"use client";

import Link from "next/link";
import { ArrowUpRight, Compass, Moon, Sun, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { toggleTheme, useDarkTheme } from "../lib/preferences";
import { Brand } from "./brand";

const primaryLinks = [
  { href: "/discover", label: "Discover", routes: ["/discover", "/pool", "/tracker", "/create"] },
  { href: "/catalog", label: "Catalog", routes: ["/catalog", "/product"] },
  { href: "/my-pools", label: "My pools", routes: ["/my-pools", "/checkout"] },
  { href: "/onboarding", label: "How it works", routes: ["/onboarding"] },
];

export function Nav() {
  const dark = useDarkTheme();
  const pathname = usePathname();
  const accountRoutes = ["/profile", "/settings", "/activity", "/transactions", "/disputes", "/dispute", "/sign-in"];
  const rootSegment = `/${pathname.split("/")[1]}`;

  return (
    <header className="site-header">
      <div className="nav-inner">
        <Brand />
        <nav aria-label="Main navigation">
          {primaryLinks.map(({ href, label, routes }) => (
            <Link
              key={href}
              href={href}
              aria-current={pathname === href ? "page" : undefined}
              data-section-active={routes.includes(rootSegment) || undefined}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="nav-right">
          <button
            type="button"
            className="icon-button theme-toggle"
            onClick={toggleTheme}
            aria-label={dark ? "Use light theme" : "Use dark theme"}
          >
            {dark ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
          </button>
          <Link
            className="button secondary small account-button"
            href="/profile"
            aria-current={pathname === "/profile" ? "page" : undefined}
            data-section-active={accountRoutes.includes(rootSegment) || undefined}
          >
            <UserRound size={15} aria-hidden="true" /> Account
          </Link>
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="container footer-grid">
        <div className="footer-brand-col">
          <Brand />
          <p className="footer-tagline">
            Collective neighborhood wholesale buying for Islamabad households. Simulated escrow, ML viability scoring, and verified hub collection.
          </p>
          <span className="footer-badge">
            <Compass size={13} aria-hidden="true" /> Islamabad Pilot · Simulated Ledger
          </span>
        </div>

        <div className="footer-col">
          <h3>Marketplace</h3>
          <ul>
            <li><Link href="/discover">Pool explorer</Link></li>
            <li><Link href="/catalog">Wholesale catalog</Link></li>
            <li><Link href="/create">Start a pool</Link></li>
            <li><Link href="/onboarding">Interactive walkthrough</Link></li>
          </ul>
        </div>

        <div className="footer-col">
          <h3>Household</h3>
          <ul>
            <li><Link href="/my-pools">My pools</Link></li>
            <li><Link href="/transactions">Simulated ledger</Link></li>
            <li><Link href="/activity">Activity feed</Link></li>
            <li><Link href="/profile">Account &amp; sector</Link></li>
          </ul>
        </div>

        <div className="footer-col">
          <h3>Platform</h3>
          <ul>
            <li><Link href="/#how">How pooling works</Link></li>
            <li><Link href="/#compare">Savings calculator</Link></li>
            <li><Link href="/#architecture">ML &amp; escrow architecture</Link></li>
            <li>
              <Link className="footer-cta-link" href="/discover">
                Explore Islamabad <ArrowUpRight size={14} aria-hidden="true" />
              </Link>
            </li>
          </ul>
        </div>
      </div>

      <div className="container footer-bottom">
        <p>Byoo · Islamabad academic product demonstration. Catalog, escrow holds, and fulfillment are simulated.</p>
        <p>Integer-paisa ledger · PostGIS spatial matching</p>
      </div>
    </footer>
  );
}
