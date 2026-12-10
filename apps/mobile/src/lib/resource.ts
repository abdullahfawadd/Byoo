import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { AppState } from 'react-native';
import { api } from './api';
import { asError } from './format';

export function useResource<T>(path: string | null, pollMs = 0, scope?: string) {
  const key = path && JSON.stringify([path, scope]);
  const [result, setResult] = useState<{ key: string; value?: T; error?: string; busy: boolean }>();
  const generation = useRef(0);
  const refresh = useCallback(async () => {
    if (!path || !key) return;
    const attempt = ++generation.current;
    setResult(prev => ({ key, value: prev?.key === key ? prev.value : undefined, busy: true }));
    try {
      const value = await api<T>(path);
      if (generation.current === attempt) setResult({ key, value, busy: false });
      return value;
    } catch (e) {
      if (generation.current === attempt) setResult(prev => ({ key, value: prev?.key === key ? prev.value : undefined, error: asError(e), busy: false }));
    }
  }, [key, path]);
  const replace = useCallback((value: T) => {
    if (!key) return;
    ++generation.current;
    setResult({ key, value, busy: false });
  }, [key]);
  useFocusEffect(useCallback(() => {
    void refresh();
    const resume = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    const timer = pollMs ? setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, pollMs) : undefined;
    return () => { ++generation.current; resume.remove(); clearInterval(timer); };
  }, [refresh, pollMs]));
  const current = result?.key === key ? result : undefined;
  return { data: current?.value, error: current?.error, loading: Boolean(path) && (!current || current.busy), refresh, replace };
}

export function useScreenClock(tickMs: number) {
  const [now, setNow] = useState(()=>Date.now());
  useFocusEffect(useCallback(()=>{
    const tick=()=>setNow(Date.now());
    tick();
    if (!tickMs) return;
    const timer=setInterval(()=>{ if (AppState.currentState==='active') tick(); },tickMs);
    const resume=AppState.addEventListener('change',state=>{ if (state==='active') tick(); });
    return ()=>{clearInterval(timer);resume.remove();};
  },[tickMs]));
  return now;
}

export function useAction() {
  const pending = useRef(false);
  const alive = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  async function run(fn: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await fn(); } catch (e) { if (alive.current) setError(asError(e)); }
    finally { pending.current = false; if (alive.current) setBusy(false); }
  }
  return { busy, error, run, setError };
}
