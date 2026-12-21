import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { api, saveSession, type Session } from '@/lib/api';
import { googleAttempt, pendingGoogle } from '@/lib/google-return';
import { useByoo } from '@/lib/state';
import { T, Button } from '@/components/ui';

export default function GoogleReturn() {
  const { code, state } = useLocalSearchParams();
  const { colors, local, setLocal, setCoords } = useByoo();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);
  const exchange = useEffectEvent(async () => {
    try {
      const attempt = googleAttempt(await SecureStore.getItemAsync(pendingGoogle), code, state);
      await SecureStore.deleteItemAsync(pendingGoogle);
      const session = await api<Session>('/auth/google/mobile', { code: attempt.code, verifier: attempt.verifier });
      await saveSession(session);
      await SecureStore.deleteItemAsync('byoo.email-otp.v1').catch(() => {});
      const { name, sector, preferences } = session.user;
      if (sector !== local.sector) setCoords(null);
      setLocal(name && sector ? { step: 'ready', sector, preferences } : { step: 'profile' });
      router.dismissTo({ pathname: '/onboarding', params: attempt.returnTo ? { returnTo: attempt.returnTo } : {} });
    } catch {
      setFailed(true);
    }
  });
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void exchange();
  }, []);
  return <View style={{ flex: 1, padding: 24, gap: 18, justifyContent: 'center', backgroundColor: colors.background }}>
    {failed ? <>
      <T accessibilityRole="alert">Google sign-in couldn’t finish. Start again or use your email.</T>
      <Button label="Back to sign-in" onPress={() => {
        setLocal({ step: 'email' });
        router.dismissTo('/onboarding');
      }}/>
    </> : <><ActivityIndicator color={colors.primary}/><T style={{ textAlign: 'center' }}>Finishing sign-in…</T></>}
  </View>;
}
