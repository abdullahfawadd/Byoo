import { AndroidImportance, getDevicePushTokenAsync, requestPermissionsAsync, setNotificationChannelAsync } from 'expo-notifications';
import { api } from './api';

export async function enablePush() {
  await setNotificationChannelAsync('pools', {name:'Pool updates', importance:AndroidImportance.DEFAULT});
  const permission = await requestPermissionsAsync();
  if (!permission.granted) throw new Error('Notifications are off in Android settings. Pool updates are still available in Activity.');
  const token=await getDevicePushTokenAsync().catch(()=>null);
  const data=token?.data;
  if(token?.type!=='android'||typeof data!=='string') throw new Error('Push delivery is unavailable in this build. Pool updates appear in Activity.');
  await api('/notifications/device',{token:data});
}
