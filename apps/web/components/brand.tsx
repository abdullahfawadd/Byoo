import Link from "next/link";
import { partnerMarkPaths } from "@byoo/design";

export function Brand({ home = true }: { home?: boolean }) {
  const mark = <><svg width="36" height="36" viewBox="0 0 32 32" aria-hidden="true">
    <rect width="32" height="32" fill="currentColor" rx="8" />
    <path fill="#fff" d={partnerMarkPaths[0]} />
    <path fill="#D9F36A" d={partnerMarkPaths[1]} />
  </svg><span>byoo<span>.</span></span></>;
  return home ? <Link aria-label="Byoo home" href="/" className="brand">{mark}</Link> : <span className="brand">{mark}</span>;
}
