import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { api } from './api';

export async function enablePush() {
  await Notifications.setNotificationChannelAsync('pools', {name:'Pool updates', importance:Notifications.AndroidImportance.DEFAULT});
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) throw new Error('Notifications are off in Android settings. Pool updates are still available in Activity.');
  const projectId=Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) throw new Error('Push delivery is unavailable in this build. Pool updates appear in Activity.');
  const {data}=await Notifications.getExpoPushTokenAsync({projectId});
  await api('/notifications/device',{token:data});
}

