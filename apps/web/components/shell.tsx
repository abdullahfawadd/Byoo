"use client";

import Link from "next/link";
import { Bell, Boxes, CreditCard, LifeBuoy, UserRound } from "lucide-react";
import { Nav, SiteFooter } from "./nav";
import { Catalog, Discovery } from "./discovery";
import { Activity, Disputes, Profile, RequireUser, SignIn, Transactions, WebOnboarding } from "./account";
import { Checkout, CreatePool, MyPools, NewDispute, PoolDetail, TrackerView } from "./pools";

const tabs = [
  ["/my-pools", "My pools", Boxes],
  ["/activity", "Activity", Bell],
  ["/transactions", "Transactions", CreditCard],
  ["/disputes", "Disputes", LifeBuoy],
  ["/profile", "Profile", UserRound],
] as const;
type Props={page:string;id?:string;query:{next?:string;product?:string;joined?:string;category?:string}};
function Content({page,id,query}:Props) {
  switch(page) {
    case "discover":return <Discovery key={query.category} initialCategory={query.category}/>;
    case "catalog":return <Catalog key={query.category} initialCategory={query.category}/>;
    case "product":return <Catalog productId={id}/>;
    case "pool":return <PoolDetail id={id!}/>;
    case "tracker":return <TrackerView id={id!}/>;
    case "onboarding":return <WebOnboarding/>;
    case "sign-in":return <SignIn next={query.next}/>;
    case "create":return <RequireUser next={`/create${query.product?`?product=${query.product}`:""}`}>{user=><CreatePool user={user} productId={query.product}/>}</RequireUser>;
    case "my-pools":return <RequireUser next="/my-pools">{()=><MyPools joined={query.joined==="1"}/>}</RequireUser>;
    case "checkout":return <RequireUser next={`/checkout/${id}`}>{()=><Checkout id={id!}/>}</RequireUser>;
    case "dispute":return <RequireUser next={`/dispute/${id}`}>{()=><NewDispute id={id!}/>}</RequireUser>;
    case "activity":return <RequireUser next="/activity">{()=><Activity/>}</RequireUser>;
    case "transactions":return <RequireUser next="/transactions">{()=><Transactions/>}</RequireUser>;
    case "disputes":return <RequireUser next="/disputes">{()=><Disputes/>}</RequireUser>;
    default:return <RequireUser next="/profile">{user=><Profile key={user.id} user={user} next={query.next}/>}</RequireUser>;
  }
}

export function Shell(props:Props) {
  const {page}=props;
  const account=tabs.some(([path])=>path===`/${page}`)||page==="settings";
  const content = <Content key={`${page}/${props.id??""}`} {...props} />;
  return <div className="site-layout">
    <Nav />
    <main id="content" className="container page">
      {account ? <>
        <div className="page-head market-head"><div><p className="market-kicker"><span /> Byoo account</p><h1>Your <em>household.</em></h1></div></div>
        <div className="account-layout">
          <nav aria-label="Your account">
            <ul className="account-nav">{tabs.map(([href, label, Icon]) => <li key={href}>
              <Link href={href} aria-current={href === `/${page}` || (page === "settings" && href === "/profile") ? "page" : undefined}><Icon size={17} aria-hidden="true" /> {label}</Link>
            </li>)}</ul>
          </nav>
          <div className="account-content">{content}</div>
        </div>
      </> : content}
    </main>
    <SiteFooter />
  </div>;
}
