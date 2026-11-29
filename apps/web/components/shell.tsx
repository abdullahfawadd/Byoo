"use client";

import Link from "next/link";
import { Nav } from "./nav";
import { Catalog, Discovery } from "./discovery";
import { Activity, Disputes, Profile, RequireUser, SignIn, Transactions, WebOnboarding } from "./account";
import { Checkout, CreatePool, MyPools, NewDispute, PoolDetail, TrackerView } from "./pools";

const tabs=[["/my-pools","My pools"],["/activity","Activity"],["/transactions","Transactions"],["/disputes","Disputes"],["/profile","Profile"]] as const;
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
  return <><Nav/><main id="content" className="container page">
    {account&&<nav aria-label="Your account"><ul className="account-nav">{tabs.map(([href,label])=><li key={href}><Link href={href} aria-current={href===`/${page}`?"page":undefined}>{label}</Link></li>)}</ul></nav>}
    <Content key={`${page}/${props.id??""}`} {...props}/>
  </main></>;
}
