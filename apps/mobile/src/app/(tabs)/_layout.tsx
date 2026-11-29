import { Tabs } from 'expo-router';
import { Compass, Layers3, Bell, UserRound } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useByoo } from '@/lib/state';
export default function TabLayout() {
  const {colors}=useByoo(); const {bottom}=useSafeAreaInsets();
  return <Tabs screenOptions={{headerShown:false,tabBarActiveTintColor:colors.primary,tabBarInactiveTintColor:colors.muted,tabBarLabelStyle:{fontFamily:'InterBold',fontSize:11},tabBarStyle:{backgroundColor:colors.surface,borderTopColor:colors.border,height:60+bottom,paddingTop:5,paddingBottom:bottom+3},tabBarHideOnKeyboard:true}}>
    <Tabs.Screen name="discover" options={{title:'Discover',tabBarIcon:({color,size})=><Compass color={color} size={size}/>}}/>
    <Tabs.Screen name="pools" options={{title:'My Pools',tabBarIcon:({color,size})=><Layers3 color={color} size={size}/>}}/>
    <Tabs.Screen name="activity" options={{title:'Activity',tabBarIcon:({color,size})=><Bell color={color} size={size}/>}}/>
    <Tabs.Screen name="profile" options={{title:'Profile',tabBarIcon:({color,size})=><UserRound color={color} size={size}/>}}/>
  </Tabs>;
}

