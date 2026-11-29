import * as Location from 'expo-location';
import { sectors } from '@byoo/contracts';

export async function locate() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Location access is off. You can choose your sector manually.');
  const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  const coords = { lat: position.coords.latitude, lng: position.coords.longitude };
  const distance = (s: typeof sectors[number]) => Math.hypot((s.lat-coords.lat)*111,(s.lng-coords.lng)*92.25);
  const nearest = [...sectors].sort((a,b) => distance(a)-distance(b))[0];
  if (distance(nearest)>8) throw new Error('You are outside the supported Islamabad sectors. Choose a sector manually to explore.');
  return { coords, sector: nearest.id };
}

