import Link from "next/link";

export function Brand({ home = true }: { home?: boolean }) {
  const mark = <span className="brand-wordmark" role="img" aria-label="Byoo"/>;
  return home ? <Link aria-label="Byoo home" href="/" className="brand">{mark}</Link> : <span className="brand">{mark}</span>;
}
