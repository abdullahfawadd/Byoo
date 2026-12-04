import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import styles from "./tour.module.css";

export const metadata: Metadata = { title: "Staff workspace tour | Byoo" };
const chapters = [
  {id:"overview",role:"Platform administration",title:"Read the pool register.",file:"overview",body:"The register shows how many pools are forming, completed or cancelled. Operators can open the oldest unresolved consumer case directly from the desk."},
  {id:"ledger",role:"Finance",title:"Trace a simulated payment.",file:"ledger",body:"The ledger ties consumer holds to orders and separates supplier credits, platform fees, margin and refunds. The residual shows whether the accounts reconcile."},
  {id:"fulfillment",role:"Local buying intermediary",title:"Follow a purchase order.",file:"fulfillment",body:"The fulfillment record carries each simulated shipment from supplier confirmation and inspection to household collection and settlement."}
] as const;

export default function OperationsTour() {
  return <main id="content" className={styles.page}>
    <header className={styles.header}><Link href="/"><span className={styles.mark} aria-hidden="true"/>Byoo Operations</Link><Link href="/">Staff sign-in <ArrowUpRight size={16}/></Link></header>
    <div className={styles.layout}>
      <div className={styles.intro}><p>Workspace tour</p><h1>Inside the<br/><em>field office.</em></h1>
        <p>Three views from the Islamabad demonstration. Each screen uses records from an isolated test workspace.</p>
        <nav className={styles.index} aria-label="Tour chapters">{chapters.map(v=><a key={v.id} href={"#"+v.id}>{v.role}<span aria-hidden="true">↓</span></a>)}</nav>
      </div>
      <div className={styles.chapters}>{chapters.map(v=><section className={styles.view} key={v.id} id={v.id}>
        <p className={styles.role}>{v.role}</p><h2>{v.title}</h2><p>{v.body}</p>
        <a className={styles.shot} href={"/tour/"+v.file+".webp"} aria-label={"Enlarge "+v.role+" screenshot"}>
          <Image src={"/tour/"+v.file+".webp"} width={1344} height={912} sizes="(max-width: 850px) 94vw, 60vw" alt={v.role+" workspace showing simulated Byoo records"}/>
          <span>View full screen <ArrowUpRight size={15}/></span>
        </a>
      </section>)}</div>
    </div>
  </main>;
}
