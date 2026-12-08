import React, { useEffect, useState } from 'react';
import { Animated, View } from 'react-native';
import { Stack, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Sora_700Bold } from '@expo-google-fonts/sora/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_700Bold } from '@expo-google-fonts/inter/700Bold';
import { DMMono_400Regular } from '@expo-google-fonts/dm-mono/400Regular';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { Provider, useByoo } from '@/lib/state';
import { Mark } from '@/components/ui';

void SplashScreen.preventAutoHideAsync().catch(() => {});

function Layout() {
  const {ready, colors, darkMode, reduced} = useByoo();
  const [fonts, fontError] = useFonts({SoraBold:Sora_700Bold, Inter:Inter_400Regular, InterBold:Inter_700Bold, DMMono:DMMono_400Regular});
  const [opacity] = useState(() => new Animated.Value(.55));
  useEffect(() => {
    if (ready && (fonts || fontError)) void SplashScreen.hideAsync().catch(() => {});
  }, [ready, fonts, fontError]);
  useEffect(()=>{
    if (reduced) { opacity.setValue(1); return; }
    const animation=Animated.timing(opacity,{toValue:1,duration:360,useNativeDriver:true});animation.start();return ()=>animation.stop();
  },[reduced,opacity]);
  useEffect(()=>{
    if (!ready) return;
    const navigate=(response: Notifications.NotificationResponse | null) => {
      const id=response?.notification.request.content.data?.poolId;
      if(typeof id==='string' && /^[a-zA-Z0-9-]{1,80}$/.test(id)) router.push({pathname:'/pool/[id]',params:{id}});
    };
    const subscription=Notifications.addNotificationResponseReceivedListener(navigate);
    void Notifications.getLastNotificationResponseAsync().then(response=>{if(response){navigate(response);void Notifications.clearLastNotificationResponseAsync();}});
    return ()=>subscription.remove();
  },[ready]);
  if (!ready || (!fonts && !fontError)) return <View style={{flex:1,alignItems:'center',justifyContent:'center',backgroundColor:'#145940'}}><Animated.View style={{opacity}}><Mark color="#f8f6f0" size={90}/></Animated.View></View>;
  return <><StatusBar style={darkMode?'light':'dark'}/><Stack screenOptions={{headerShown:false, animation: reduced?'none':'slide_from_right',contentStyle:{backgroundColor:colors.background}}}/></>;
}
export default function Root() {return <Provider><Layout/></Provider>;}
