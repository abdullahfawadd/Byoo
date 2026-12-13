import { Tabs } from 'expo-router';
import { View } from 'react-native';
import { Compass, Layers3, Bell, UserRound } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useByoo } from '@/lib/state';
export default function TabLayout() {
  const {colors,reduced}=useByoo(); const {bottom}=useSafeAreaInsets();
  function tabIcon(Icon: typeof Compass) {
    return function TabIcon({focused}:{focused:boolean}){return <View style={{width:58,height:32,borderRadius:16,backgroundColor:focused?colors.lavender:'transparent',alignItems:'center',justifyContent:'center'}}><Icon color={focused?colors.primary:colors.muted} size={21} strokeWidth={focused?2.2:1.75}/></View>;};
  }
  return <Tabs screenOptions={{headerShown:false,animation:reduced?'none':'fade',tabBarActiveTintColor:colors.primary,tabBarInactiveTintColor:colors.muted,tabBarLabelStyle:{fontFamily:'InterBold',fontSize:12},tabBarStyle:{backgroundColor:colors.surface,borderTopColor:colors.border,height:64+bottom,paddingTop:7,paddingBottom:bottom+4},tabBarHideOnKeyboard:true}}>
    <Tabs.Screen name="discover" options={{title:'Discover',tabBarIcon:tabIcon(Compass)}}/>
    <Tabs.Screen name="pools" options={{title:'My Pools',tabBarIcon:tabIcon(Layers3)}}/>
    <Tabs.Screen name="activity" options={{title:'Activity',tabBarIcon:tabIcon(Bell)}}/>
    <Tabs.Screen name="profile" options={{title:'Profile',tabBarIcon:tabIcon(UserRound)}}/>
  </Tabs>;
}
