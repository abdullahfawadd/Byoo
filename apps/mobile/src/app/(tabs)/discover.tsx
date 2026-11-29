import React, { useDeferredValue, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { MapPin, ChevronDown, ShoppingBasket } from 'lucide-react-native';
import { sectors, type Category, type Pool, type Product } from '@byoo/contracts';
import { Badge, Brand, Button, Card, Chip, Field, Page, Status, T, between, row } from '@/components/ui';
import { Pack, PoolCard, sectorLabel } from '@/components/market';
import { PoolMap } from '@/components/pool-map';
import { useByoo } from '@/lib/state';
import { query } from '@/lib/api';
import { useResource } from '@/lib/resource';
import { money } from '@/lib/format';

export default function Discover(){
  const {local,colors,user,setLocal,coords,setCoords}=useByoo();const sector=local.sector||user?.sector||'G-9';
  const [search,setSearch]=useState(''), [category,setCategory]=useState(''), [mode,setMode]=useState('List'), [radius,setRadius]=useState(2.5), [sectorOpen,setSectorOpen]=useState(false);
  const term=useDeferredValue(search.trim()); const [selected,setSelected]=useState<Pool|null>(null);
  const nearby=useResource<Pool[]>(query('/pools/nearby',{sector,...coords,q:term,category,radiusKm:radius}),30000);
  const catalog=useResource<Product[]>(mode==='Catalog'?query('/catalog/products',{q:term,category}):null);
  const cats=useResource<Category[]>('/catalog/categories');
  const center=coords||sectors.find(s=>s.id===sector)||sectors[0],hero=nearby.data?.[0];
  const changeSector=(id:string)=>{setLocal({sector:id});setCoords(null);setSelected(null);setSectorOpen(false);};
  return <Page refresh={()=>{void nearby.refresh();void cats.refresh();if(mode==='Catalog')void catalog.refresh();}} refreshing={Boolean(nearby.loading&&nearby.data)}>
    <View style={between}><Brand/><Pressable accessibilityRole="button" accessibilityLabel="Choose sector" onPress={()=>setSectorOpen(!sectorOpen)} style={[row,{minHeight:44,gap:5}]}><MapPin size={16} color={colors.primary}/><T kind="label">{sectorLabel(sector)}</T><ChevronDown size={15} color={colors.muted}/></Pressable></View>
    {sectorOpen&&<Card><T kind="label">Browse a sector</T><View style={{...row,flexWrap:'wrap'}}>{sectors.map(s=><Chip key={s.id} label={s.label} active={s.id===sector} onPress={()=>changeSector(s.id)}/>)}</View></Card>}
    <View style={{gap:4}}><T kind="hero">Discover pools</T><T color={colors.muted}>{user?.name?'Hi '+user.name.split(' ')[0]+'. ':''}Buy everyday essentials together in Islamabad.</T></View>
    {mode==='List' && !term && !category && hero&&<Pressable accessibilityRole="button" onPress={()=>router.push({pathname:'/pool/[id]',params:{id:hero.id}})}><View style={{borderRadius:23,padding:21,gap:10,overflow:'hidden',backgroundColor:'#3C32C2'}}><View style={{position:'absolute',right:-25,top:-45,width:168,height:168,borderRadius:84,borderWidth:18,borderColor:'#5144E8'}}/><Badge accent="citrus">NEAR YOU · {sectorLabel(hero.sector)}</Badge><T kind="title" color="#FFFFFF">{hero.product.name}</T><T kind="small" color="#EFEDFF">{hero.currentQuantity} of {hero.targetMoq} units pledged · {money(hero.wholesalePrice)} / {hero.product.unit}</T></View></Pressable>}
    <Field label="Search the market" value={search} onChangeText={setSearch} placeholder="Rice, flour, shampoo…" returnKeyType="search"/>
    <View style={{...row,flexWrap:'wrap',gap:6}}><Chip label="All" active={!category} onPress={()=>setCategory('')}/>{cats.data?.map(c=><Chip key={c.id} label={c.name} active={category===c.id} onPress={()=>setCategory(c.id)}/>)}</View>
    {cats.error&&<Status error={cats.error} refresh={cats.refresh}/>}
    <View style={{...row,flexWrap:'wrap',gap:6}}>{['List','Map','Sectors','Catalog'].map(m=><Chip key={m} label={m} active={mode===m} onPress={()=>{setMode(m);setSelected(null);}}/>)}</View>
    {mode==='Sectors'?<Card><T kind="subhead">Islamabad sectors</T>{sectors.map(s=><Pressable accessibilityRole="button" key={s.id} onPress={()=>{changeSector(s.id);setMode('List');}} style={[between,{minHeight:44,borderBottomWidth:1,borderColor:colors.border}]}><T kind="label">{s.label}</T><T kind="mono" color={colors.muted}>{s.lat.toFixed(3)}° N · {s.lng.toFixed(3)}° E</T></Pressable>)}</Card>:mode==='Catalog'?<>
      <T kind="subhead">Product catalog</T><Status loading={catalog.loading&&!catalog.data} error={catalog.error} refresh={catalog.refresh} empty={catalog.data?.length===0?'No products match your search.':undefined}/>
      {catalog.data?.map(p=><Card key={p.id}><View style={row}><Pack product={p}/><View style={{flex:1}}><T kind="subhead">{p.name}</T><T kind="small" color={colors.muted}>{p.unit} · {money(p.wholesalePrice)} wholesale</T></View></View><Button label="Start a pool with this product" secondary onPress={()=>router.push({pathname:'/create',params:{productId:p.id}})}/></Card>)}
    </>:<>
      <View style={between}><T kind="subhead">Nearby pools</T><T kind="mono" color={colors.muted}>{radius} KM</T></View>
      <View style={{...row,flexWrap:'wrap'}}>{[2.5,5,10].map(k=><Chip label={k+' km'} key={k} active={radius===k} onPress={()=>{setRadius(k);setSelected(null);}}/>)}</View>
      {mode==='Map'&&<><PoolMap center={center} pools={nearby.data||[]} radius={radius} onSelect={setSelected}/>{selected && nearby.data?.some(p=>p.id===selected.id)&&<PoolCard pool={selected}/>}</>}
      <Status loading={nearby.loading&&!nearby.data} error={nearby.error} refresh={nearby.refresh} empty={nearby.data?.length===0?'No forming pools match this area and search. Change the radius or create a pool.':undefined}/>
      {mode==='List'&&nearby.data?.map(p=><PoolCard key={p.id} pool={p}/>)}
    </>}
    <Card><View style={row}><ShoppingBasket size={25} color={colors.primary}/><T kind="subhead">Start a neighbourhood pool</T></View><T kind="small" color={colors.muted}>Choose one product, a local hub and your starting quantity.</T><Button label="Create a pool" arrow onPress={()=>router.push('/create')}/></Card>
  </Page>;
}

