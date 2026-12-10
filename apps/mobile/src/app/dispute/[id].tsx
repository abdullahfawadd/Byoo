import React,{useRef,useState} from 'react';
import { View } from 'react-native';
import { router,useLocalSearchParams } from 'expo-router';
import type { Dispute,DisputeCategory,Order } from '@byoo/contracts';
import { Back,Button,Card,Chip,ErrorLine,Field,Page,Status,T,row } from '@/components/ui';
import { AuthGate } from '@/components/market';
import { useByoo } from '@/lib/state';
import { ApiError,api,requestKey } from '@/lib/api';
import { readable } from '@/lib/format';
import { useAction,useResource } from '@/lib/resource';
export default function ReportProblem(){
  const {id}=useLocalSearchParams<{id:string}>();const {user,colors}=useByoo();
  const order=useResource<Order>(user?'/escrow/orders/'+encodeURIComponent(id):null,0,user?.id);
  const [category,setCategory]=useState<DisputeCategory>('NON_DELIVERY'),[description,setDescription]=useState(''),[evidence,setEvidence]=useState(''),[receipt,setReceipt]=useState<{userId:string;dispute:Dispute}|null>(null);
  const opened=receipt?.userId===user?.id&&receipt?.dispute.orderId===id ? receipt.dispute : null;
  const {busy,error,run}=useAction(),key=useRef({signature:'',value:''});
  async function submit(){
    if(!user)return;
    if(description.trim().length===0)throw new Error('Describe what happened so the reviewer can investigate.');
    if(evidence.trim()&&!/^https:\/\//i.test(evidence.trim()))throw new Error('Evidence links must start with https://.');
    const body={category,description:description.trim(),...(evidence.trim()&&{evidenceUrl:evidence.trim()})},signature=JSON.stringify([user.id,id,body]);
    if(key.current.signature!==signature)key.current={signature,value:requestKey()};
    try {
      const result=await api<Dispute>('/orders/'+id+'/dispute',body,key.current.value);
      setReceipt({userId:user.id,dispute:result});
    } catch (problem) {
      if (!(problem instanceof ApiError) || problem.code!=='OPEN_DISPUTE') throw problem;
      throw new Error('This order already has an issue under review. Open Activity to follow its progress.');
    }
  }
  return <Page><Back/><T kind="hero">{opened?'Dispute opened':'Report a problem'}</T>{!user?<AuthGate description="Sign in to report an issue with your order."/>:opened?<Card><T kind="label">{readable(opened.category)}</T><T>Reference {opened.id}</T><T color={colors.muted}>You can follow the review and any simulated refund from Activity.</T><Button label="See disputes" onPress={()=>router.replace({pathname:'/activity',params:{view:'Disputes'}})}/></Card>:<>
    <Status loading={order.loading&&!order.data} error={order.error} refresh={order.refresh}/>
    {order.data&&<><T color={colors.muted}>{order.data.pool.product.name} · {order.data.pool.sector}</T><T kind="subhead">What went wrong?</T><View style={{...row,flexWrap:'wrap'}}>{(['NON_DELIVERY','WRONG_PRODUCT','QUANTITY_MISMATCH','PAYMENT_ISSUE'] as const).map(c=><Chip key={c} active={category===c} label={readable(c)} onPress={()=>setCategory(c)}/>)}</View>
    <Field label="Describe the issue" multiline maxLength={2000} value={description} onChangeText={setDescription} editable={!busy} placeholder="Tell the reviewer what happened."/>
    <Field label="Evidence link (optional)" value={evidence} onChangeText={setEvidence} editable={!busy} autoCapitalize="none" keyboardType="url" placeholder="https://…"/>
    <ErrorLine message={error}/><Button label="Send issue for review" busy={busy} onPress={()=>void run(submit)}/>
    {error&&<Button secondary label="View your disputes" onPress={()=>router.navigate({pathname:'/activity',params:{view:'Disputes'}})}/>}</>}
  </>}</Page>;
}
