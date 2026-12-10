import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import QRCode from 'react-native-qrcode-svg';
import { ApiError, api } from '@/lib/api';
import { useAction } from '@/lib/resource';
import { useByoo } from '@/lib/state';
import { Button, ErrorLine, T } from './ui';

type Pass = { code: string; expiresAt: string | null };

export function CollectionPass({ orderId, onUnavailable }: { orderId: string; onUnavailable: () => void }) {
  const { colors } = useByoo();
  const [pass, setPass] = useState<Pass | null>(null);
  const request = useAction();
  const generation = useRef(0);
  const visible = useRef(false);

  const hide = useCallback(() => {
    ++generation.current;
    setPass(null);
  }, []);

  useFocusEffect(useCallback(() => {
    visible.current = AppState.currentState === 'active';
    const app = AppState.addEventListener('change', state => {
      visible.current = state === 'active';
      if (!visible.current) hide();
    });
    const blur = AppState.addEventListener('blur', () => {
      visible.current = false;
      hide();
    });
    const focus = AppState.addEventListener('focus', () => {
      visible.current = AppState.currentState === 'active';
    });
    return () => {
      visible.current = false;
      hide();
      app.remove();
      blur.remove();
      focus.remove();
    };
  }, [hide]));

  useEffect(() => {
    if (!pass?.expiresAt) return;
    const expiry = setTimeout(hide, Math.max(0, Date.parse(pass.expiresAt) - Date.now()));
    return () => clearTimeout(expiry);
  }, [hide, pass]);

  async function reveal() {
    if (!visible.current || AppState.currentState !== 'active') return;
    const requested = ++generation.current;
    try {
      const result = await api<Pass>('/orders/'+encodeURIComponent(orderId)+'/handover');
      // Hide permanently for this request if the route or app lost focus while it was in flight.
      if (requested !== generation.current || !visible.current || AppState.currentState !== 'active') return;
      if (!/^\d{4}$/.test(result.code)) throw new Error('The collection code is temporarily unavailable. Try again.');
      if (result.expiresAt && Date.parse(result.expiresAt) <= Date.now()) {
        onUnavailable();
        throw new Error('This code has expired. Refresh your order and try again.');
      }
      setPass(result);
    } catch (error) {
      if (requested !== generation.current || !visible.current) return;
      if (error instanceof ApiError && error.code === 'PASS_UNAVAILABLE') onUnavailable();
      throw error;
    }
  }

  return <View style={styles.section}>
    <ErrorLine message={request.error}/>
    {pass ? <>
      <View accessible={false} importantForAccessibility="no-hide-descendants" style={styles.qr}>
        <QRCode value={JSON.stringify({ orderId, code: pass.code })} size={136}/>
      </View>
      <T accessibilityLabel={'Collection code '+pass.code.split('').join(' ')} accessibilityLiveRegion="polite" kind="title" style={styles.digits}>{pass.code}</T>
      <T color={colors.muted} kind="small" style={styles.hint}>Show this code to staff at your collection hub.</T>
      <Button secondary label="Hide code" onPress={hide}/>
    </> : <Button label="Reveal collection code" busy={request.busy} onPress={()=>void request.run(reveal)}/>}
  </View>;
}

const styles=StyleSheet.create({
  section:{gap:12},
  qr:{alignSelf:'center',padding:12,backgroundColor:'#fff',borderRadius:10},
  digits:{textAlign:'center',fontFamily:'DMMono',letterSpacing:9},
  hint:{textAlign:'center'},
});
