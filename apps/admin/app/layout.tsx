import type { Metadata } from "next";
import "@fontsource-variable/sora";
import "@fontsource-variable/inter";
import "@fontsource/dm-mono/400.css";

import "./globals.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Byoo | Operations",
  description: "Simulated LBI and platform operations for Byoo.",
};
export default function Layout({children}: {children: React.ReactNode}) {
  return <html lang="en" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{__html:'try{var t=localStorage.getItem("byoo-operations-theme");if(t==="dark"||t==="light")document.documentElement.dataset.theme=t}catch{}'}}/></head>
    <body><a className="skip-link" href="#content">Skip to content</a><Providers>{children}</Providers></body>
  </html>;
}
