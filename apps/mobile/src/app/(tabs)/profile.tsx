import { AccountRow } from '@/components/account-rows';
import { BookOpen, SlidersHorizontal, ShieldCheck } from 'lucide-react-native';
import React,{useState} from 'react';
import { Image,Linking,View } from 'react-native';
import { router } from 'expo-router';
import { sectors,type Category,type User } from '@byoo/contracts';
import { Badge,Button,Card,Chip,ErrorLine,Field,Page,Status,T,row } from '@/components/ui';
import { AuthGate,sectorLabel } from '@/components/market';
import { useByoo } from '@/lib/state';
import { api,signOut,updateUser } from '@/lib/api';
import { useAction,useResource } from '@/lib/resource';
import { enablePush } from '@/lib/push';
export default function Profile(){
  const {user,local,setLocal,colors,setCoords}=useByoo();const [edit,setEdit]=useState(false),[name,setName]=useState(''),[sector,setSector]=useState(''),[prefs,setPrefs]=useState<string[]>([]);
  const categories=useResource<Category[]>(user&&edit?'/catalog/categories':null);const save=useAction(),push=useAction(),logout=useAction();
  function editing(){setName(user?.name||'');setSector(user?.sector||local.sector);setPrefs(user?.preferences||[]);setEdit(true);}
  async function persist(){
    if(!name.trim()||!sector)throw new Error('Add your name and sector.');
    const updated=await api<User>('/auth/profile',{name:name.trim(),sector,preferences:prefs});await updateUser(updated);setLocal({sector,preferences:prefs});setCoords(null);setEdit(false);
  }
  return <Page><T kind="hero">Your account</T>{user?<Card>
    <Image source={require('../../../assets/neighbours.webp')} accessible={false} resizeMode="cover" style={{width:'100%',height:126,borderRadius:15,borderTopRightRadius:52}}/>
<View style={row}><View style={{width:55,height:55,alignItems:'center',justifyContent:'center',borderRadius:28,backgroundColor:colors.lavender}}><T kind="subhead" color={colors.primary}>{user.name?.trim().charAt(0).toUpperCase()||'B'}</T></View><View style={{flex:1}}><T kind="title">{user.name||'Byoo member'}</T><T kind="small" color={colors.muted}>{[user.email, sectorLabel(user.sector || '')].filter(Boolean).join(' · ')}</T></View></View>
    {edit?<><Field label="Your name" value={name} onChangeText={setName} maxLength={80}/><T kind="label">Home sector</T><View style={{...row,flexWrap:'wrap'}}>{sectors.map(s=><Chip key={s.id} label={s.label} active={s.id===sector} onPress={()=>setSector(s.id)}/>)}</View><T kind="label">Shopping preferences</T><Status error={categories.error} loading={categories.loading&&!categories.data} refresh={categories.refresh}/><View style={{...row,flexWrap:'wrap'}}>{categories.data?.map(c=><Chip key={c.id} label={c.name} active={prefs.includes(c.id)} onPress={()=>setPrefs(p=>p.includes(c.id)?p.filter(i=>i!==c.id):[...p,c.id])}/>)}</View><ErrorLine message={save.error}/><Button label="Save profile" busy={save.busy} onPress={()=>void save.run(persist)}/><Button secondary label="Cancel editing" onPress={()=>setEdit(false)}/></>:<Button secondary label="Edit profile and preferences" onPress={editing}/>}
    </Card>:<AuthGate title="Browsing as a guest" description="Sign in to join a pool, pay and collect at the hub."/>}
    <View><AccountRow title="Appearance" summary={local.mode.charAt(0).toUpperCase()+local.mode.slice(1)+" theme"} icon={SlidersHorizontal}><View style={{...row,flexWrap:'wrap'}}>{(['system','light','dark'] as const).map(m=><Chip key={m} label={m.charAt(0).toUpperCase()+m.slice(1)} active={m===local.mode} onPress={()=>setLocal({mode:m})}/>)}</View><T kind="label">Reduce motion</T><View style={row}>{[false,true].map(b=><Chip key={String(b)} label={b?'On':'Use system setting'} active={local.reduceMotion===b} onPress={()=>setLocal({reduceMotion:b})}/>)}</View></AccountRow>
    <AccountRow title="Privacy and notifications" summary={local.analytics?"Onboarding analytics enabled":"Onboarding analytics disabled"} icon={ShieldCheck}><T kind="label">Anonymous onboarding analytics</T><T kind="small" color={colors.muted}>Shares onboarding steps and a random journey ID.</T><View style={row}>{[true,false].map(b=><Chip key={String(b)} active={local.analytics===b} label={b?'On':'Off'} onPress={()=>setLocal({analytics:b})}/>)}</View>
    {user&&<><T kind="label">Pool notifications</T>{local.pushEnabled?<Button label="Manage Android notification settings" secondary onPress={()=>void Linking.openSettings()}/>:<Button label="Enable pool notifications" secondary busy={push.busy} onPress={()=>void push.run(async()=>{await enablePush();setLocal({pushEnabled:true});})}/>}<ErrorLine message={push.error}/></>}</AccountRow>
    <AccountRow title="About Byoo" summary="Market guide and photography" icon={BookOpen}><Badge>Islamabad demonstration</Badge><T color={colors.muted}>Byoo pools single-product orders from neighbours for wholesale pricing and local hub collection. Stripe checkout is test-only. No real money moves.</T><Button secondary label="Photography credits" onPress={()=>void Linking.openURL('https://github.com/abdullahfawadd/Byoo/blob/main/docs/design/pantry-photography.md')}/><Button secondary label="Replay onboarding" onPress={()=>{setLocal({step:'welcome'});router.push({pathname:'/onboarding',params:{replay:'1'}});}}/></AccountRow></View>
    {user&&<><ErrorLine message={logout.error}/><Button label="Sign out" secondary busy={logout.busy} onPress={()=>void logout.run(async()=>{try{await signOut();}finally{setLocal({step:'email',finished:true,pushEnabled:false,preferences:[],sector:'G-9'});setCoords(null);router.replace('/discover');}})}/></>}
  </Page>;
}
