import React, { useEffect, useEffectEvent, useState } from 'react';
import { BackHandler, Pressable, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { sectors, type Category, type User } from '@byoo/contracts';
import { Check, ChevronLeft, MapPin } from 'lucide-react-native';
import { Brand, Button, Card, Chip, Counter, ErrorLine, Field, Page, Pair, T, between, row } from '@/components/ui';
import { Dots, SceneArt } from '@/components/art';
import { Reveal } from '@/components/motion';
import { api, saveSession, updateUser, type Session } from '@/lib/api';
import { useAction, useResource } from '@/lib/resource';
import { money, normalizePhone, riceExample } from '@/lib/format';
import { locate } from '@/lib/location';
import { steps, type Step, useByoo } from '@/lib/state';
const content: Record<Step,[string,string,string]> = {
  welcome:['Better buying starts together.','Pool everyday essentials with neighbours in Islamabad and unlock wholesale prices.','Show me how'],
  retail:['Buying alone adds up.','A single 5 kg bag of rice can cost Rs 2,450 at retail. Forty bags together unlock a different price.','See the group price'],
  together:['Forty bags. One pool.','Add your units to a single neighbourhood order. Every filled dot moves the pool closer to wholesale.','See my savings'],
  savings:['What could you save?','Try the Appendix D example with a 5 kg bag of basmati rice. The platform fee applies once to an order.','How do I join?'],
  how:['From your street to your basket.','Choose a pool, pledge your quantity, then follow your order in My Pools.','How is payment protected?'],
  protection:['A hold until collection.','In this prototype, checkout records a simulated hold. The ledger records release or refund after fulfilment.','Meet my collection hub'],
  hub:['One hub. Four digits.','Collect at the designated local hub. Show your private four-digit handover code to the hub operator when your order is ready.','Set my preferences'],
  preferences:['What goes in your basket?','Choose the categories you buy most. You can change these later.','Continue'],
  sector:['Where do you shop?','Choose an approved Islamabad sector to find nearby pools and a local collection hub.','Use this sector'],
  location:['Find pools around you.','Location can centre the map on your street. Your selected sector also works on its own.','Use my current location'],
  phone:['What is your number?','Enter your Pakistan mobile number to start a secure session.','Request verification code'],
  otp:['Enter the six-digit code.','Use the code from your configured verification provider.','Verify number'],
  profile:['Make yourself at home.','Add your name and confirm the sector you use for group buying.','Save my profile'],
  ready:['Your market is ready.','See the pools forming near you and track every pledge from your phone.','Discover nearby pools'],
};
type Challenge={phone:string; challengeId:string; expiry:number; resend:number};
const challengeKey='byoo.otp.v1';
export default function Onboarding() {
  const {local,user,setLocal,event,colors,setCoords}=useByoo();
  const params=useLocalSearchParams<{returnTo?:string}>();
  const step=local.step, index=steps.indexOf(step), [title,description,nextLabel]=content[step];
  const [quantity,setQuantity]=useState(1), [count,setCount]=useState(26);
  const [phone,setPhone]=useState(''),[otp,setOtp]=useState(''),[name,setName]=useState(user?.name||'');
  const [challenge,setChallenge]=useState<Challenge|null>(null),[now,setNow]=useState(() => Date.now());
  const {busy,error,run,setError}=useAction();
  const categories=useResource<Category[]>(step==='preferences'?'/catalog/categories':null);
  const trackStep=useEffectEvent(()=>event('step_viewed',step));
  useEffect(()=>{void SecureStore.getItemAsync(challengeKey).then(value=>{
    if(value) {try {const saved:Challenge=JSON.parse(value); if(saved.expiry>Date.now()){setChallenge(saved);setPhone(saved.phone);} } catch {}}
  });},[]);
  useEffect(()=>{trackStep();},[step]);
  useEffect(()=>{if(step!=='otp') return; const timer=setInterval(()=>setNow(Date.now()),1000);return ()=>clearInterval(timer);},[step]);
  function go(target:Step){event('step_completed',step);setError('');setLocal({step:target});}
  function leave(guest=false){
    event(guest?'guest_preview':'onboarding_completed',step);
    setLocal({finished:true,step:guest?'phone':'ready',sector:local.sector||user?.sector||'G-9'});
    const destination = params.returnTo && /^\/(?:pool|order)\/[\w-]+$|^\/create$/.test(params.returnTo) && !guest ? params.returnTo : '/discover';
    router.replace(destination as Href);
  }
  function back(){
    if(local.finished && (step==='phone'||step==='profile')){
      if(router.canGoBack())router.back();
      else router.replace('/discover');
      return true;
    }
    if(index<=0)return false;
    go(step==='otp'?'phone':steps[index-1]);return true;
  }
  useEffect(()=>{const listener=BackHandler.addEventListener('hardwareBackPress',back);return ()=>listener.remove();});
  async function requestOtp(){
    const valid=normalizePhone(phone);
    if(!valid)throw new Error('Enter a Pakistan mobile number, for example 300 1234567.');
    const result=await api<{challengeId:string;expiresIn:number;resendAfter:number}>('/auth/request-otp',{phone:valid});
    const value={phone:valid,challengeId:result.challengeId,expiry:Date.now()+result.expiresIn*1000,resend:Date.now()+result.resendAfter*1000};
    await SecureStore.setItemAsync(challengeKey,JSON.stringify(value));setChallenge(value);setOtp('');setNow(Date.now());go('otp');
  }
  async function next(){
    if(step==='phone') return requestOtp();
    if(step==='otp'){
      if(!challenge || challenge.expiry<Date.now()) throw new Error('This code has expired. Request a new code.');
      if(!/^\d{6}$/.test(otp))throw new Error('Enter all six digits.');
      const session=await api<Session>('/auth/verify-otp',{phone:challenge.phone,challengeId:challenge.challengeId,otp,client:'mobile'});
      await saveSession(session);await SecureStore.deleteItemAsync(challengeKey);
      if(session.user.name && session.user.sector) {setLocal({sector:session.user.sector,preferences:session.user.preferences,step:'ready'});return;}
      go('profile');return;
    }
    if(step==='profile'){
      if(!name.trim()||!local.sector)throw new Error('Add your name and choose a sector.');
      const updated=await api<User>('/auth/profile',{name:name.trim(),sector:local.sector,preferences:local.preferences});
      await updateUser(updated);go('ready');return;
    }
    if(step==='location'){const found=await locate();setCoords(found.coords);setLocal({sector:found.sector,step:'phone'});event('location_granted',step);return;}
    if(step==='sector'&&!local.sector)throw new Error('Select your sector to continue.');
    if(step==='ready'){leave();return;}
    go(steps[index+1]);
  }
  const wrap={flexDirection:'row' as const,flexWrap:'wrap' as const,gap:8};
  const picker=<View style={wrap}>{sectors.map(s=><Chip key={s.id} label={s.label} active={local.sector===s.id} onPress={()=>setLocal({sector:s.id})}/>)}</View>;
  const calc=riceExample(quantity);
  return <Page key={step} style={{gap:17}}>
    <View style={between}><Brand/>{step==='welcome'?<Pressable accessibilityRole="button" onPress={()=>go(user?'profile':'phone')} style={{paddingVertical:12}}><T kind="label" color={colors.primary}>Sign in</T></Pressable>:<Pressable accessibilityRole="button" onPress={back} style={[row,{minHeight:44}]}><ChevronLeft size={16} color={colors.muted}/><T kind="small">Back</T></Pressable>}</View>
    {step!=='welcome'&&<View accessible accessibilityLabel={'Step '+(index+1)+' of '+steps.length} style={{backgroundColor:colors.border,height:4,borderRadius:4}}><View style={{height:4,borderRadius:4,width:((index+1)/steps.length*100+'%') as `${number}%`,backgroundColor:colors.primary}}/></View>}
    {['welcome','retail','protection','hub','ready'].includes(step)&&<SceneArt scene={step==='protection'?'protection':step==='hub'?'hub':step==='retail'?'retail':'basket'}/>}
    <Reveal identity={step}><T kind="hero">{step==='ready' && user?.name ? 'Welcome, '+user.name.split(' ')[0]+'.' : title}</T>
    <T color={colors.muted}>{step==='ready' ? 'Your market in '+(sectors.find(s=>s.id===local.sector)?.label||'Islamabad')+' is ready to explore.' : description}</T></Reveal>
    {step==='together'&&<Card><Dots count={Math.min(26,count)} projected={Math.max(0,count-26)}/><Counter value={count} label="Units pledged" onChange={setCount} min={0} max={40}/><T kind="small" color={colors.muted}>{count===40?'Target reached. Checkout can open.':(40-count)+' more to reach the 40-unit target'}</T></Card>}
    {step==='savings'&&<Card><T kind="subhead">Basmati rice · 5 kg</T><Counter value={quantity} onChange={setQuantity}/><Pair label="Retail total" value={money(calc.retailTotal)}/><Pair label="Wholesale subtotal" value={money(calc.wholesaleSubtotal)}/><Pair label="Flat platform fee" value={money(calc.platformFee)}/><Pair label="Pool total" value={money(calc.totalPayable)}/><Pair label="You save" value={money(calc.netSavings)} primary/></Card>}
    {step==='how'&&['Find a single-SKU pool in your sector.','Choose your quantity and review the fee.','Use simulated checkout and collect at the hub.'].map((s,i)=><Card key={s}><View style={row}><T kind="value" color={colors.primary}>{String(i+1).padStart(2,'0')}</T><T style={{flex:1}}>{s}</T></View></Card>)}
    {step==='protection'&&<Card><T kind="mono" color={colors.primary}>SIMULATED ESCROW</T><T kind="small">Pledge → Checkout → Hold → Release or refund</T></Card>}
    {step==='preferences'&&<View style={wrap}>{(categories.data||[]).map(c=><Chip label={c.name} key={c.id} active={local.preferences.includes(c.id)} onPress={()=>setLocal({preferences:local.preferences.includes(c.id)?local.preferences.filter(i=>i!==c.id):[...local.preferences,c.id]})}/>)}{categories.loading&&<T>Loading categories…</T>}{categories.error&&<Button secondary label="Retry categories" onPress={categories.refresh}/>}</View>}
    {step==='sector'&&picker}
    {step==='location'&&<Card><View style={row}><MapPin color={colors.primary}/><T>Selected sector · {local.sector||'G-9'}</T></View></Card>}
    {step==='phone'&&<Field label="Pakistan mobile number (+92)" value={phone} onChangeText={setPhone} placeholder="300 1234567" keyboardType="phone-pad" autoComplete="tel" maxLength={20}/>}
    {step==='otp'&&<><Field label="Verification code" value={otp} onChangeText={t=>setOtp(t.replace(/\D/g,''))} maxLength={6} keyboardType="number-pad" autoComplete="sms-otp" placeholder="000000" style={{letterSpacing:8,fontFamily:'DMMono'}}/><T kind="small" color={colors.muted}>{challenge?'Code for '+challenge.phone+' · '+Math.max(0,Math.ceil((challenge.expiry-now)/1000))+'s remaining':'Request a fresh code to continue.'}</T><Button secondary busy={busy} disabled={Boolean(challenge && now<challenge.resend)} label={challenge&&now<challenge.resend?'Resend in '+Math.ceil((challenge.resend-now)/1000)+'s':'Resend code'} onPress={()=>void run(challenge?requestOtp:async()=>go('phone'))}/></>}
    {step==='profile'&&<><Field label="Your name" value={name} onChangeText={setName} autoComplete="name" placeholder="First and last name" maxLength={80}/>{picker}</>}
    {step==='ready'&&<View style={row}><Check size={18} color={colors.success}/><T kind="small">Your profile is saved</T></View>}
    <ErrorLine message={error}/><Button testID={'onboarding-'+step} label={nextLabel} arrow busy={busy} onPress={()=>void run(next)}/>
    {step==='location'&&<Button secondary label="Continue with my sector" onPress={()=>{setCoords(null);event('location_skipped',step);go('phone');}}/>}
    {step==='preferences'&&<Button secondary label="Skip preferences" onPress={()=>go('sector')}/>}
    {['welcome','phone'].includes(step)&&<Button secondary label="Explore as a guest" onPress={()=>leave(true)}/>}
  </Page>;
}
