import React,{useState} from 'react';
import { Linking,View } from 'react-native';
import { router } from 'expo-router';
import { sectors,type Category,type User } from '@byoo/contracts';
import { Badge,Button,Card,Chip,ErrorLine,Field,Page,Status,T,row } from '@/components/ui';
import { AuthGate,sectorLabel } from '@/components/market';
import { useByoo } from '@/lib/state';
import { api,currentServer,reviewBuild,setReviewServer,signOut,updateUser } from '@/lib/api';
import { useAction,useResource } from '@/lib/resource';
import { enablePush } from '@/lib/push';
export default function Profile(){
  const {user,local,setLocal,colors,setCoords}=useByoo();const [edit,setEdit]=useState(false),[name,setName]=useState(''),[sector,setSector]=useState(''),[prefs,setPrefs]=useState<string[]>([]);
  const [server,setServer]=useState(currentServer);
  const [connected,setConnected]=useState('');
  const connection=useAction();
  const categories=useResource<Category[]>(user&&edit?'/catalog/categories':null);const save=useAction(),push=useAction(),logout=useAction();
  function editing(){setName(user?.name||'');setSector(user?.sector||local.sector);setPrefs(user?.preferences||[]);setEdit(true);}
  async function persist(){
    if(!name.trim()||!sector)throw new Error('Add your name and sector.');
    const updated=await api<User>('/auth/profile',{name:name.trim(),sector,preferences:prefs});await updateUser(updated);setLocal({sector,preferences:prefs});setCoords(null);setEdit(false);
  }
  return <Page><T kind="hero">Profile</T>{user?<Card><View style={row}><View style={{width:55,height:55,alignItems:'center',justifyContent:'center',borderRadius:20,backgroundColor:colors.lavender}}><T kind="subhead" color={colors.primary}>{user.name?.trim().charAt(0).toUpperCase()||'B'}</T></View><View style={{flex:1}}><T kind="title">{user.name||'Byoo member'}</T><T kind="small" color={colors.muted}>{user.phone} · {sectorLabel(user.sector||'')}</T></View></View>
    {edit?<><Field label="Your name" value={name} onChangeText={setName} maxLength={80}/><T kind="label">Home sector</T><View style={{...row,flexWrap:'wrap'}}>{sectors.map(s=><Chip key={s.id} label={s.label} active={s.id===sector} onPress={()=>setSector(s.id)}/>)}</View><T kind="label">Shopping preferences</T><Status error={categories.error} loading={categories.loading&&!categories.data} refresh={categories.refresh}/><View style={{...row,flexWrap:'wrap'}}>{categories.data?.map(c=><Chip key={c.id} label={c.name} active={prefs.includes(c.id)} onPress={()=>setPrefs(p=>p.includes(c.id)?p.filter(i=>i!==c.id):[...p,c.id])}/>)}</View><ErrorLine message={save.error}/><Button label="Save profile" busy={save.busy} onPress={()=>void save.run(persist)}/><Button secondary label="Cancel editing" onPress={()=>setEdit(false)}/></>:<Button secondary label="Edit profile and preferences" onPress={editing}/>}
    </Card>:<AuthGate title="Browsing as a guest" description="Sign in to join a pool, pay and collect at the hub."/>}
    {reviewBuild&&<Card>
      <T kind="subhead">Review server</T>
      <T kind="small" color={colors.muted}>For a physical phone, enter your computer's local API address while both devices are on the same network.</T>
      <Field label="Byoo API address" value={server} autoCapitalize="none" keyboardType="url" onChangeText={value=>{setServer(value);setConnected('');}}/>
      <ErrorLine message={connection.error}/>
      {connected&&<T color={colors.success}>Connected to {connected}</T>}
      <Button label="Test and use server" busy={connection.busy} onPress={()=>void connection.run(async()=>{setConnected(await setReviewServer(server));})}/>
    </Card>}
    <Card><T kind="subhead">Appearance</T><View style={{...row,flexWrap:'wrap'}}>{(['system','light','dark'] as const).map(m=><Chip key={m} label={m.charAt(0).toUpperCase()+m.slice(1)} active={m===local.mode} onPress={()=>setLocal({mode:m})}/>)}</View><T kind="label">Reduce motion</T><View style={row}>{[false,true].map(b=><Chip key={String(b)} label={b?'On':'Use system setting'} active={local.reduceMotion===b} onPress={()=>setLocal({reduceMotion:b})}/>)}</View></Card>
    <Card><T kind="subhead">Privacy and notifications</T><T kind="label">Anonymous onboarding analytics</T><T kind="small" color={colors.muted}>Shares onboarding steps and a random journey ID.</T><View style={row}>{[true,false].map(b=><Chip key={String(b)} active={local.analytics===b} label={b?'On':'Off'} onPress={()=>setLocal({analytics:b})}/>)}</View>
    {user&&<><T kind="label">Pool notifications</T>{local.pushEnabled?<Button label="Manage Android notification settings" secondary onPress={()=>void Linking.openSettings()}/>:<Button label="Enable pool notifications" secondary busy={push.busy} onPress={()=>void push.run(async()=>{await enablePush();setLocal({pushEnabled:true});})}/>}<ErrorLine message={push.error}/></>}</Card>
    <Card><T kind="subhead">About Byoo</T><Badge>Electric Market · Islamabad</Badge><T color={colors.muted}>Byoo pools single-product orders from neighbours for wholesale pricing and local hub collection. Wallets, escrow and settlement are simulated.</T><Button secondary label="Revisit how Byoo works" onPress={()=>{setLocal({step:'retail'});router.push('/onboarding');}}/></Card>
    {user&&<><ErrorLine message={logout.error}/><Button label="Sign out" secondary busy={logout.busy} onPress={()=>void logout.run(async()=>{try{await signOut();}finally{setLocal({step:'phone',finished:true,pushEnabled:false,preferences:[],sector:'G-9'});setCoords(null);router.replace('/discover');}})}/></>}
  </Page>;
}
