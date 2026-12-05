import type { Metadata } from "next";
import "@fontsource-variable/sora";
import "@fontsource-variable/inter";
import "@fontsource/dm-mono/400.css";
import "leaflet/dist/leaflet.css";
import "./globals.css";
import "./studio.css";
import { Providers } from "./providers";

export const metadata: Metadata = {
  title: "Byoo | The Islamabad neighborhood market",
  description: "Pool your grocery order with Islamabad neighbors. Compare wholesale prices, pledge your packs and collect from your local hub.",
};
export default function Layout({children}: {children: React.ReactNode}) {
  return <html lang="en" data-theme="light" data-scroll-behavior="smooth" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{__html: `try{var t=localStorage.getItem("byoo-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`}}/></head>
    <body><a className="skip-link" href="#content">Skip to content</a><Providers>{children}</Providers></body>
  </html>;
}
