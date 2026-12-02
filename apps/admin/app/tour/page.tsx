import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import styles from "./tour.module.css";

export const metadata: Metadata = { title: "Operations walkthrough | Byoo" };

const views = [
  { id: "overview", title: "The operations desk", file: "overview", detail: "See the queues and simulated balances a platform administrator checks at the start of a shift." },
  { id: "approval", title: "Review a wholesale pool", file: "approval", detail: "Once the target and payment conditions are met, the LBI operator reviews quantities and available supplier stock." },
  { id: "inspection", title: "Inspect a hub arrival", file: "inspection", detail: "The operator verifies the seal, packaging and unit count before households can collect their order." },
] as const;

export default function OperationsTour() {
  return <main id="content" className={styles.page}>
    <header className={styles.header}><Link href="/">Byoo Operations</Link><Link href="/">Staff sign-in ↗</Link></header>
    <section className={styles.intro}>
      <p>Islamabad · Simulated operations</p>
      <h1>From pool approval to pickup.</h1>
      <p>Follow a seeded demonstration order through the staff workspace. These screenshots come from a local test run. Staff actions require an authorized account.</p>
    </section>
    <nav className={styles.index} aria-label="Walkthrough views">{views.map(v => <a key={v.id} href={"#" + v.id}>{v.title} ↓</a>)}</nav>
    {views.map(v => <section className={styles.view} key={v.id} id={v.id}>
      <h2>{v.title}</h2><p>{v.detail}</p>
      <a className={styles.shot} href={"/tour/" + v.file + ".webp"} aria-label={"Open the full-size screenshot of " + v.title}>
        <Image src={"/tour/" + v.file + ".webp"} width={1280} height={800} sizes="(max-width: 768px) 100vw, 1100px" alt={v.title + " in the seeded Byoo demonstration"} />
      </a>
    </section>)}
  </main>;
}
