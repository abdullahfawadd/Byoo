import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowUpRight, Clock3, MapPin, UsersRound, ShoppingBasket } from 'lucide-react-native';
import { estimateOrder, sectors, type Pool, type Product, type Quote } from '@byoo/contracts';
import { Badge, Button, Card, Pair, T, between, row } from './ui';
import { ProgressBar } from './motion';
import { useByoo } from '@/lib/state';
import { money, remaining } from '@/lib/format';

export const sectorLabel = (id: string) => sectors.find(s=>s.id===id)?.label || id;
export function AuthGate({ title='Sign in to continue', description, returnTo }: { title?: string; description: string; returnTo?: string }) {
  const {setLocal,colors}=useByoo();
  return <Card><ShoppingBasket size={31} color={colors.primary}/><T kind="subhead">{title}</T><T color={colors.muted}>{description}</T><Button label="Sign in with mobile" onPress={()=>{setLocal({step:'phone'});router.push({pathname:'/onboarding',params:returnTo?{returnTo}:{}});}}/></Card>;
}
export function QuoteRows({quote}:{quote:Quote}) {
  return <><Pair label="Retail equivalent" value={money(quote.retailTotal)}/><Pair label="Wholesale subtotal" value={money(quote.wholesaleSubtotal)}/><Pair label="Gross savings" value={money(quote.grossSavings)}/><Pair label="Flat platform fee" value={money(quote.platformFee)}/><Pair label="Total payable" value={money(quote.totalPayable)} primary/><Pair label="Net savings" value={money(quote.netSavings)}/></>;
}
export function Pack({product}: {product: Product}) {
  const {colors}=useByoo();
  const kind=(product.sku+' '+product.name).toLowerCase(), soap=/wash|soap|clean|tissue|detergent|shampoo/.test(kind), oil=/oil|ghee/.test(kind);
  const bg=soap?colors.lavender:oil?colors.coral:colors.citrus;
  const label=soap?'CARE':oil?'OIL':/rice/.test(kind)?'RICE':/flour|atta/.test(kind)?'ATTA':/sugar/.test(kind)?'SUGAR':/tea/.test(kind)?'TEA':'PANTRY';
  return <View importantForAccessibility="no-hide-descendants" style={{width:58,height:66,alignItems:'center',justifyContent:'center',borderRadius:12,overflow:'hidden',backgroundColor:bg}}>
    <View style={{width:32,height:44,backgroundColor:soap?'#A69CFF':oil?'#FFC964':'#F7F6EA',borderColor:'#272538',borderWidth:1.4,borderTopLeftRadius:soap?12:2,borderTopRightRadius:soap?12:2,borderBottomLeftRadius:6,borderBottomRightRadius:6,alignItems:'center',justifyContent:'center',transform:[{rotate:'-9deg'}]}}>
      <View style={{width:24,height:2,backgroundColor:'#423B74',marginBottom:5}}/><T style={{fontFamily:'DMMono',fontSize:7,lineHeight:9,color:'#292646'}}>{label}</T><View style={{width:10,height:8,backgroundColor:'#5144E8',borderRadius:5,marginTop:2}}/>
    </View></View>;
}
export function PoolCard({pool}:{pool:Pool}) {
  const {colors}=useByoo(); const fraction=Math.min(1,pool.currentQuantity/Math.max(1,pool.targetMoq));
  return <Pressable accessibilityRole="button" accessibilityLabel={pool.product.name+', '+sectorLabel(pool.sector)+', view pool'} onPress={()=>router.push({pathname:'/pool/[id]',params:{id:pool.id}})} style={({pressed})=>({opacity:pressed?.8:1})}><Card>
    <View style={row}><Pack product={pool.product}/><View style={{flex:1,gap:3}}><T kind="mono" color={colors.muted}>{pool.product.category.name.toUpperCase()} · {pool.product.unit}</T><T kind="subhead">{pool.product.name}</T></View><ArrowUpRight size={19} color={colors.primary}/></View>
    <View style={between}><T kind="value">{money(pool.wholesalePrice)}</T><Badge accent="citrus">Save {money(estimateOrder(1,pool.retailPrice,pool.wholesalePrice).netSavings)}</Badge></View>
    <ProgressBar fraction={fraction}/>
    <View style={between}><View style={row}><UsersRound size={15} color={colors.primary}/><T kind="small">{pool.currentQuantity}/{pool.targetMoq} units · {pool.participants} buyers</T></View><View style={{...row,gap:4}}><Clock3 color={colors.muted} size={14}/><T kind="mono">{remaining(pool.expiresAt)}</T></View></View>
    <View style={{...row,gap:5}}><MapPin size={14} color={colors.muted}/><T kind="small" color={colors.muted}>{sectorLabel(pool.sector)}{pool.distanceKm!=null?' · '+pool.distanceKm.toFixed(1)+' km away':''}</T></View>
  </Card></Pressable>;
}

