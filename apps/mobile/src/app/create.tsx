import React, { useRef,useState } from 'react';
import { View } from 'react-native';
import { router,useLocalSearchParams } from 'expo-router';
import { estimateOrder,sectors,type Pool,type Product } from '@byoo/contracts';
import { Back,Button,Card,Chip,Counter,ErrorLine,Field,Page,Status,T,row } from '@/components/ui';
import { AuthGate,Pack,QuoteRows } from '@/components/market';
import { api,query,requestKey } from '@/lib/api';
import { useByoo } from '@/lib/state';
import { useAction,useResource } from '@/lib/resource';
export default function Create(){
  const {productId}=useLocalSearchParams<{productId?:string}>();const {user,local,colors,coords}=useByoo();
  const [search,setSearch]=useState(''),[selected,setSelected]=useState(productId||''),[quantity,setQuantity]=useState(1),[sector,setSector]=useState(local.sector||user?.sector||'G-9'),[duration,setDuration]=useState(48),[review,setReview]=useState(false);
  const catalog=useResource<Product[]>(user?query('/catalog/products',{q:search}):null);
  const product=useResource<Product>(selected?'/catalog/products/'+encodeURIComponent(selected):null),p=product.data;
  const {busy,error,run}=useAction();const key=useRef({payload:'',id:''});
  async function submit(){
    if(!p)throw new Error('Choose a product.');
    const at=sector===local.sector?coords:null;
    const body={productId:p.id,quantity,sector,durationHours:duration,...at};const signature=JSON.stringify(body);
    if(signature!==key.current.payload)key.current={id:requestKey(),payload:signature};
    const pool=await api<Pool>('/pools/seed',body,key.current.id);
    router.replace({pathname:'/pool/[id]',params:{id:pool.id}});
  }
  return <Page><Back/><T kind="hero">Create a pool</T>{!user?<AuthGate description="Sign in to create a single-product pool in your sector." returnTo={productId ? '/create?productId='+encodeURIComponent(productId) : '/create'}/>:<>
    {!review?<><Field label="Find one product" value={search} onChangeText={setSearch} placeholder="Search the catalog"/><Status loading={catalog.loading&&!catalog.data} error={catalog.error} refresh={catalog.refresh} empty={catalog.data?.length===0?'No matching products. Try another search.':undefined}/>
      <View style={{...row,flexWrap:'wrap'}}>{catalog.data?.map(x=><Chip key={x.id} label={x.name+' · '+x.unit} active={selected===x.id} onPress={()=>{setSelected(x.id);setQuantity(1);}}/>)}</View>
      <T kind="subhead">Pool sector</T><View style={{...row,flexWrap:'wrap'}}>{sectors.map(s=><Chip key={s.id} label={s.label} active={sector===s.id} onPress={()=>setSector(s.id)}/>)}</View>
      <T kind="subhead">Closes after</T><View style={row}>{[48,60,72].map(h=><Chip key={h} label={h+' hours'} active={h===duration} onPress={()=>setDuration(h)}/>)}</View>
    </>:<T color={colors.muted}>Review the product, starting pledge and close time before you create the pool.</T>}
    <Status loading={product.loading&&!p} error={product.error} refresh={product.refresh}/>
    {p&&<Card><Pack product={p}/><T kind="subhead">{p.name} · {p.unit}</T><T kind="small">{sector} · {duration} hours · {p.targetMoq} unit target</T><Counter label="Your starting units" value={quantity} onChange={v=>{setReview(false);setQuantity(v);}} max={p.targetMoq}/><QuoteRows quote={estimateOrder(quantity,p.retailPrice,p.wholesalePrice)}/></Card>}
    <ErrorLine message={error}/><Button label={review?'Create neighbourhood pool':'Review pool'} busy={busy} disabled={!p} onPress={()=>review?void run(submit):setReview(true)}/>{review&&<Button secondary label="Edit pool details" onPress={()=>setReview(false)}/>}
  </>}</Page>;
}
