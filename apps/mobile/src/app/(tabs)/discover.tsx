import React, { useDeferredValue, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowUpRight, ChevronDown, Grid2X2, List, Map, MapPin, Package, Search, ShoppingBasket, X } from 'lucide-react-native';
import { sectors, type Category, type Pool, type Product } from '@byoo/contracts';
import { Brand, Button, Card, Chip, Page, Status, T, between, face, row } from '@/components/ui';
import { DiscoveryHero } from '@/components/discovery-hero';
import { Pack, PoolCard, sectorLabel } from '@/components/market';
import { PoolMap } from '@/components/pool-map';
import { useByoo } from '@/lib/state';
import { query } from '@/lib/api';
import { useResource } from '@/lib/resource';
import { money } from '@/lib/format';

const discoveryModes = [{ label: 'List', Icon: List }, { label: 'Map', Icon: Map }, { label: 'Sectors', Icon: Grid2X2 }, { label: 'Catalog', Icon: Package }] as const;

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
    <View style={between}><Brand/><Pressable accessibilityRole="button" accessibilityLabel={`Choose sector, ${sectorLabel(sector)}`} accessibilityState={{ expanded: sectorOpen }} onPress={()=>setSectorOpen(!sectorOpen)} style={[row,{minHeight:44,gap:6,borderRadius:24,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,paddingHorizontal:12}]}><MapPin size={16} color={colors.primary}/><T kind="label">{sectorLabel(sector)}</T><ChevronDown size={15} color={colors.muted}/></Pressable></View>
    {sectorOpen&&<Card><T kind="label">Browse a sector</T><View style={{...row,flexWrap:'wrap'}}>{sectors.map(s=><Chip key={s.id} label={s.label} active={s.id===sector} onPress={()=>changeSector(s.id)}/>)}</View></Card>}
    <View style={{gap:6}}><T kind="mono" color={colors.primary}>{user?.name ? `HELLO, ${user.name.trim().split(' ')[0]!.toUpperCase()}` : 'ISLAMABAD MARKET'}</T><T kind="hero" accessibilityRole="header">The neighbourhood market.</T><T color={colors.muted}>Join nearby households for wholesale prices on everyday essentials.</T></View>
    <View style={[row,{minHeight:54,borderWidth:1,borderColor:colors.border,borderRadius:16,paddingLeft:15,gap:10,backgroundColor:colors.surface}]}>
      <Search size={20} color={colors.primary}/><TextInput accessibilityLabel="Search the market" value={search} onChangeText={setSearch} placeholder="Search rice, atta, tea and more" returnKeyType="search" placeholderTextColor={colors.muted} selectionColor={colors.primary} style={{flex:1,minHeight:52,fontFamily:face.body,fontSize:16,color:colors.text,paddingRight:12}}/>
      {search.length>0&&<Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={()=>setSearch('')} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><X size={18} color={colors.muted}/></Pressable>}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:8}}><Chip label="All essentials" active={!category} onPress={()=>setCategory('')}/>{cats.data?.map(c=><Chip key={c.id} label={c.name} active={category===c.id} onPress={()=>setCategory(c.id)}/>)}</ScrollView>
    {cats.error&&<Status error={cats.error} refresh={cats.refresh}/>}
    <View accessibilityRole="tablist" style={[row,{gap:4,borderWidth:1,borderColor:colors.border,padding:4,borderRadius:16,backgroundColor:colors.elevated}]}>{discoveryModes.map(({label,Icon})=>{const active=mode===label;return <Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:active}} onPress={()=>{setMode(label);setSelected(null);}} style={{flex:1,minHeight:51,alignItems:'center',justifyContent:'center',gap:2,borderRadius:12,backgroundColor:active?colors.surface:'transparent'}}><Icon size={17} color={active?colors.primary:colors.muted}/><T kind="small" color={active?colors.text:colors.muted}>{label}</T></Pressable>;})}</View>
    {mode==='List' && !term && !category && hero && <DiscoveryHero pool={hero} open={()=>router.push({pathname:'/pool/[id]',params:{id:hero.id}})}/>}
    {mode==='Sectors'?<Card><T kind="subhead">Islamabad sectors</T>{sectors.map(s=><Pressable accessibilityRole="button" key={s.id} onPress={()=>{changeSector(s.id);setMode('List');}} style={[between,{minHeight:44,borderBottomWidth:1,borderColor:colors.border}]}><T kind="label">{s.label}</T><T kind="mono" color={colors.muted}>{s.lat.toFixed(3)}° N · {s.lng.toFixed(3)}° E</T></Pressable>)}</Card>:mode==='Catalog'?<>
      <T kind="subhead">Product catalog</T><Status loading={catalog.loading&&!catalog.data} error={catalog.error} refresh={catalog.refresh} empty={catalog.data?.length===0?'No products match your search.':undefined}/>
      {catalog.data?.map(p=><Card key={p.id}><View style={row}><Pack product={p}/><View style={{flex:1}}><T kind="subhead">{p.name}</T><T kind="small" color={colors.muted}>{p.unit} · {money(p.wholesalePrice)} wholesale</T></View></View><Button label="Start a pool with this product" secondary onPress={()=>router.push({pathname:'/create',params:{productId:p.id}})}/></Card>)}
    </>:<>
      <View style={between}><T kind="subhead" accessibilityRole="header">Nearby pools</T><T kind="mono" color={colors.muted}>{nearby.data ? `${nearby.data.length} FOUND` : `${radius} KM`}</T></View>
      <View style={{...row,flexWrap:'wrap'}}>{[2.5,5,10].map(k=><Chip label={k+' km'} key={k} active={radius===k} onPress={()=>{setRadius(k);setSelected(null);}}/>)}</View>
      {mode==='Map'&&<><PoolMap center={center} pools={nearby.data||[]} radius={radius} onSelect={setSelected}/>{selected && nearby.data?.some(p=>p.id===selected.id)&&<PoolCard pool={selected}/>}</>}
      <Status loading={nearby.loading&&!nearby.data} error={nearby.error} refresh={nearby.refresh} empty={nearby.data?.length===0?'No forming pools match this area and search. Change the radius or create a pool.':undefined}/>
      {mode==='List'&&nearby.data?.map(p=><PoolCard key={p.id} pool={p}/>)}
    </>}
    <Card style={{backgroundColor:colors.lavender,borderColor:colors.lavender}}><View style={between}><View style={{width:43,height:43,borderRadius:14,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'}}><ShoppingBasket size={24} color={colors.primary}/></View><ArrowUpRight size={21} color={colors.primary}/></View><T kind="subhead">Start a neighbourhood pool</T><T kind="small" color={colors.muted}>Choose a product and a local collection hub.</T><Button label="Create a pool" arrow onPress={()=>router.push('/create')}/></Card>
  </Page>;
}
