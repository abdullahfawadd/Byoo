import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Shell } from "../../components/shell";

const pages:Record<string,number> = { discover:1,catalog:1,product:2,pool:2,create:1,"sign-in":1,onboarding:1,"my-pools":1,checkout:2,tracker:2,activity:1,transactions:1,disputes:1,dispute:2,profile:1,settings:1 };
const titles: Record<string, string> = {
  discover: "Pool explorer", catalog: "Wholesale catalog", product: "Product details", pool: "Pool details",
  create: "Start a pool", "sign-in": "Sign in", onboarding: "Market walkthrough", "my-pools": "My pools",
  checkout: "Checkout", tracker: "Pool tracker", activity: "Household activity", transactions: "Receipts",
  disputes: "Disputes", dispute: "Report an issue", profile: "Household profile", settings: "Household settings",
};

export async function generateMetadata({params}: {params: Promise<{section?: string[]}>}): Promise<Metadata> {
  const {section} = await params;
  const title = titles[section?.[0] ?? ""];
  return title ? {title: `${title} | Byoo market`} : {};
}

export default async function Section({params,searchParams}: {
  params:Promise<{section?:string[]}>;
  searchParams:Promise<{next?:string;product?:string;joined?:string;category?:string}>;
}) {
  const {section} = await params;
  const [page,id]=section??[];
  if(!page||!section||pages[page]!==section.length)notFound();
  return <Shell page={page} id={id} query={await searchParams}/>;
}
