import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { light, dark } from '@byoo/design';
import type { User } from '@byoo/contracts';
import { api, hydrateSession, onSession, requestKey } from './api';

export const steps = ['welcome','retail','together','savings','how','protection','hub','preferences','sector','location','phone','otp','profile','ready'] as const;
export type Step = typeof steps[number];
type Mode = 'system' | 'light' | 'dark';
export type Local = {
  step: Step; finished: boolean; sector: string; preferences: string[]; mode: Mode;
  reduceMotion: boolean; analytics: boolean; onboardingId: string; pushEnabled: boolean;
};
const initial: Local = { step: 'welcome', finished: false, sector: '', preferences: [], mode: 'system', reduceMotion: false, analytics: true, onboardingId: '', pushEnabled: false };
const key = 'byoo.preferences.v1';
type State = {
  ready: boolean; local: Local; user: User | null; setLocal: (patch: Partial<Local>) => void;
  colors: typeof light | typeof dark; darkMode: boolean; reduced: boolean;
  coords: { lat: number; lng: number } | null; setCoords: (v: {lat: number; lng: number} | null) => void;
  event: (event: string, step: string) => void;
};
const Context = createContext<State | null>(null);
export function Provider({ children }: React.PropsWithChildren) {
  const scheme = useColorScheme();
  const [local, set] = useState<Local>(initial);
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [osReduce, setOsReduce] = useState(false);
  const [coords, setCoords] = useState<State['coords']>(null);
  const writes = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    const off = onSession(s => setUser(s?.user ?? null));
    const reduce = AccessibilityInfo.addEventListener('reduceMotionChanged', setOsReduce);
    void AccessibilityInfo.isReduceMotionEnabled().then(setOsReduce);
    let active = true;
    void Promise.all([AsyncStorage.getItem(key), hydrateSession()]).then(([raw, session]) => {
      if (!active) return;
      let saved: Partial<Local> = {};
      try { saved = raw ? JSON.parse(raw) : {}; } catch { /* Reset unreadable preferences. */ }
      const next = { ...initial, ...saved, onboardingId: saved.onboardingId || requestKey() };
      if (!steps.includes(next.step)) next.step = 'welcome';
      if (!session && ['profile','ready'].includes(next.step)) next.step = 'phone';
      if (session && !session.user.name) next.step = 'profile';
      set(next); setUser(session?.user ?? null);
    }).catch(() => { if (active) set({ ...initial, onboardingId: requestKey() }); })
      .finally(() => { if (active) setReady(true); });
    return () => { active = false; off(); reduce.remove(); };
  }, []);
  useEffect(() => {
    if (ready) writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(key, JSON.stringify(local))).catch(() => {});
  }, [local, ready]);
  const darkMode = local.mode === 'dark' || (local.mode === 'system' && scheme === 'dark');
  const setLocal = (patch: Partial<Local>) => set(prev => ({ ...prev, ...patch }));
  const event = (name: string, step: string) => {
    if (local.analytics && local.onboardingId) void api('/onboarding/events', { event: name, step, sessionId: local.onboardingId }).catch(() => {});
  };
  return <Context.Provider value={{ ready, local, user, setLocal, coords, setCoords, darkMode, colors: darkMode ? dark : light, reduced: local.reduceMotion || osReduce, event }}>{children}</Context.Provider>;
}
export function useByoo() {
  const state = useContext(Context);
  if (!state) throw new Error('Missing Byoo provider');
  return state;
}

