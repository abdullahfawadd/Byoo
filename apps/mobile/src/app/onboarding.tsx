import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { BackHandler, Keyboard, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { sectors, type Category, type User } from '@byoo/contracts';
import { OnboardingFrame } from '@/components/onboarding/frame';
import { OtpCode, PhoneNumber, PreferenceChoices, Sectors } from '@/components/onboarding/fields';
import { HowItWorks, HubArt, LocationCard, PoolDemo, ProtectionArt, ReadyArt, RetailArt, SavingsDemo, WelcomeArt } from '@/components/onboarding/scenes';
import { Button, Field, Status, T } from '@/components/ui';
import { api, saveSession, updateUser, type Session } from '@/lib/api';
import { useAction, useResource } from '@/lib/resource';
import { normalizePhone } from '@/lib/format';
import { locate } from '@/lib/location';
import { steps, type Step, useByoo } from '@/lib/state';

const content: Record<Step, { title: string; description: string; next: string }> = {
  welcome: { title: 'Better prices.\nTogether.', description: 'Shop for everyday essentials with your neighbours in Islamabad and unlock wholesale prices together.', next: 'Show me how' },
  retail: { title: 'Buying one bag adds up.', description: 'Buying rice at retail means paying the higher price. A neighbourhood pool combines orders to reach the wholesale minimum.', next: 'Start pooling' },
  together: { title: 'Forty bags. One pool.', description: 'Each dot is a bag of rice. Add yours to see what happens when the order reaches 40.', next: 'See what I’d save' },
  savings: { title: 'Keep more of your grocery budget.', description: 'Try the example below. There’s one flat platform fee for the whole order.', next: 'How do I join?' },
  how: { title: 'From your street to your basket.', description: 'Each pool is for one product, with a minimum quantity and a collection hub.', next: 'How does checkout work?' },
  protection: { title: 'A hold until collection.', description: 'Byoo simulates holding your payment at checkout. The ledger records a release after verified collection or a refund when due.', next: 'See how collection works' },
  hub: { title: 'One hub. Four digits.', description: 'When your order is ready, show your private four-digit code to the hub operator to collect it.', next: 'Set up my neighbourhood' },
  preferences: { title: 'What goes in your basket?', description: 'Choose the categories you shop for. You can update your picks later.', next: 'Continue' },
  sector: { title: 'Where do you shop?', description: 'Choose your Islamabad sector to find pools and collection hubs nearby.', next: 'Use this sector' },
  location: { title: 'See what’s close by.', description: 'Share your location while using Byoo to centre the Discover map and find nearby pools. You can also continue with your sector.', next: 'Use my current location' },
  phone: { title: 'Sign in with your phone.', description: 'Enter your Pakistan mobile number. We’ll send a six-digit verification code.', next: 'Send me a code' },
  otp: { title: 'Check your phone.', description: 'Enter the six-digit verification code.', next: 'Verify my number' },
  profile: { title: 'Make it yours.', description: 'Add your name and confirm your shopping sector.', next: 'Save my profile' },
  ready: { title: 'You’re ready to pool.', description: 'Find the pools forming near you and track your pledges in My Pools.', next: 'Discover nearby pools' },
};

type Challenge = { phone: string; challengeId: string; expiry: number; resend: number };
const challengeKey = 'byoo.otp.v1';
const allowedReturn = /^(?:\/(?:pool|order)\/[\w-]+|\/create)$/;

export default function Onboarding() {
  const { local, user, setLocal, event, colors, setCoords } = useByoo();
  const { returnTo, replay } = useLocalSearchParams<{ returnTo?: string; replay?: string }>();
  const { step } = local;
  const index = steps.indexOf(step);
  const [quantity, setQuantity] = useState(1);
  const [contribution, setContribution] = useState(0);
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [name, setName] = useState(user?.name || '');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [challengeReady, setChallengeReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const fromWelcome = useRef(false);
  const { busy, error, run, setError } = useAction();
  const categories = useResource<Category[]>(step === 'preferences' ? '/catalog/categories' : null);
  const sector = sectors.find(item => item.id === local.sector);
  const trackStep = useEffectEvent(() => event('step_viewed', step));
  const signInStep = step === 'phone' || step === 'otp';
  const hasCode = Boolean(challenge && challenge.expiry > now);
  const remainingSeconds = challenge ? Math.max(0, Math.ceil((challenge.expiry - now) / 1000)) : 0;
  const resendSeconds = challenge ? Math.max(0, Math.ceil((challenge.resend - now) / 1000)) : 0;
  const returning = local.finished || Boolean(returnTo);
  const revisiting = replay === '1' || (local.finished && Boolean(user?.name && user.sector));

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const value = await SecureStore.getItemAsync(challengeKey);
        if (!active || !value) return;
        const saved: Challenge = JSON.parse(value);
        if (typeof saved?.phone === 'string' && normalizePhone(saved.phone) === saved.phone && typeof saved.challengeId === 'string' && Number.isFinite(saved.expiry) && Number.isFinite(saved.resend)) {
          setChallenge(saved);
          setPhone(current => current || saved.phone.slice(3));
        }
      } catch {
        // Start a fresh challenge if the stored challenge cannot be read.
      } finally {
        if (active) setChallengeReady(true);
      }
    })();
    return () => { active = false; };
  }, []);

  useEffect(() => { trackStep(); }, [step]);

  useEffect(() => {
    if (step !== 'otp') return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [step]);

  function advance(target: Step, patch: Partial<Pick<typeof local, 'sector' | 'preferences'>> = {}) {
    event('step_completed', step);
    setError('');
    setLocal({ ...patch, step: target });
  }

  function leave(guest = false) {
    event(guest ? 'guest_preview' : 'onboarding_completed', step);
    setLocal({ finished: true, step: guest ? 'phone' : 'ready', sector: sector?.id || user?.sector || 'G-9' });
    const destination = !guest && typeof returnTo === 'string' && allowedReturn.test(returnTo) ? returnTo : '/discover';
    router.replace(destination as Href);
  }

  function close() {
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace('/discover');
  }

  function back() {
    if (busy) return true;
    if (step === 'welcome') return false;
    if (step === 'profile' && !returning) return false;
    Keyboard.dismiss();
    setError('');
    if ((returning && (step === 'phone' || step === 'profile' || step === 'ready')) || (revisiting && step === 'retail')) {
      close();
    } else {
      const target = step === 'phone' && (fromWelcome.current || !sector) ? 'welcome' : steps[index - 1];
      setLocal({ step: target });
    }
    return true;
  }

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', back);
    return () => listener.remove();
  });

  function chooseSector(value: string) {
    if (value !== local.sector) setCoords(null);
    setLocal({ sector: value });
    setError('');
  }

  async function requestOtp(valid: string) {
    const result = await api<{ challengeId: string; expiresIn: number; resendAfter: number }>('/auth/request-otp', { phone: valid });
    const timestamp = Date.now();
    const value = { phone: valid, challengeId: result.challengeId, expiry: timestamp + result.expiresIn * 1000, resend: timestamp + result.resendAfter * 1000 };
    await SecureStore.setItemAsync(challengeKey, JSON.stringify(value));
    setChallenge(value);
    setOtp('');
    setNow(timestamp);
  }

  async function next() {
    switch (step) {
      case 'phone': {
        if (!challengeReady) return;
        const valid = normalizePhone(phone);
        if (!valid) throw new Error('Enter a Pakistan mobile number, for example 300 1234567.');
        if (challenge?.phone !== valid || challenge.expiry <= Date.now() || challenge.resend <= Date.now()) await requestOtp(valid);
        setNow(Date.now());
        Keyboard.dismiss();
        advance('otp');
        return;
      }
      case 'otp': {
        if (!challengeReady) return;
        if (!challenge || challenge.expiry <= Date.now()) throw new Error('Request a new verification code.');
        if (!/^\d{6}$/.test(otp)) throw new Error('Enter all six digits.');
        const session = await api<Session>('/auth/verify-otp', { phone: challenge.phone, challengeId: challenge.challengeId, otp, client: 'mobile' });
        await saveSession(session);
        void SecureStore.deleteItemAsync(challengeKey).catch(() => {});
        setChallenge(null);
        setOtp('');
        Keyboard.dismiss();
        const account = session.user;
        setName(account.name || '');
        if (account.name && account.sector) {
          if (local.sector !== account.sector) setCoords(null);
          advance('ready', { sector: account.sector, preferences: account.preferences });
        } else {
          advance('profile');
        }
        return;
      }
      case 'profile': {
        if (!name.trim() || !sector) throw new Error('Add your name and choose a sector.');
        const updated = await api<User>('/auth/profile', { name: name.trim(), sector: sector.id, preferences: local.preferences });
        await updateUser(updated);
        Keyboard.dismiss();
        advance('ready');
        return;
      }
      case 'sector':
        if (!sector) throw new Error('Choose your sector to continue.');
        advance('location');
        return;
      case 'location': {
        const found = await locate();
        setCoords(found.coords);
        event('location_granted', step);
        advance('phone', { sector: found.sector });
        return;
      }
      case 'hub':
        if (revisiting) {
          event('step_completed', step);
          close();
        } else advance('preferences');
        return;
      case 'ready':
        leave();
        return;
      default:
        advance(steps[index + 1]);
    }
  }

  function showPhone() {
    fromWelcome.current = true;
    if (user?.name && user.sector) leave();
    else advance(user ? 'profile' : 'phone');
  }

  function skipIntro() {
    if (revisiting) close();
    else advance('preferences');
  }

  function skipLocation() {
    setCoords(null);
    event('location_skipped', step);
    advance('phone');
  }

  function togglePreference(id: string) {
    setLocal({ preferences: local.preferences.includes(id) ? local.preferences.filter(item => item !== id) : [...local.preferences, id] });
  }

  function submit() {
    void run(next);
  }

  const region = sector?.label || 'Islamabad';
  const title = step === 'ready' && user?.name ? `Welcome, ${user.name.trim().split(/\s+/)[0]}.` : content[step].title;
  const description = step === 'otp' && challenge ? `Enter the six-digit code sent to ${challenge.phone}.` : content[step].description;
  const educationStep = index > 0 && index < steps.indexOf('preferences');
  const activePrimary = step === 'hub' && revisiting ? 'Back to profile' : content[step].next;
  const primary = { label: activePrimary, onPress: submit };
  const topAction = step === 'welcome' ? (revisiting ? { label: 'Close', onPress: close } : { label: 'Sign in', onPress: showPhone }) : educationStep ? { label: revisiting ? 'Close' : 'Skip intro', onPress: skipIntro } : undefined;
  const secondary = step === 'location' ? { label: 'Continue with my sector', onPress: skipLocation }
    : step === 'preferences' ? { label: 'Skip preferences', onPress: () => advance('sector') }
      : (!revisiting && (step === 'welcome' || (step === 'phone' && !returning))) ? { label: 'Explore as a guest', onPress: () => leave(true) } : undefined;

  return <OnboardingFrame step={step} title={title} description={description} primary={primary} secondary={secondary} topAction={topAction}
    onBack={step === 'welcome' || (step === 'profile' && !returning) ? undefined : back}
    busy={busy} disabled={(signInStep && !challengeReady) || (step === 'otp' && !hasCode)} error={error}
    lead={step === 'welcome' ? <WelcomeArt/> : undefined}>
    {step === 'retail' && <RetailArt/>}
    {step === 'together' && <PoolDemo contribution={contribution} onChange={setContribution}/>}
    {step === 'savings' && <SavingsDemo quantity={quantity} onChange={setQuantity}/>}
    {step === 'how' && <HowItWorks/>}
    {step === 'protection' && <ProtectionArt/>}
    {step === 'hub' && <HubArt/>}
    {step === 'preferences' && <>
      <PreferenceChoices categories={categories.data ?? []} selected={local.preferences} onToggle={togglePreference}/>
      <Status loading={categories.loading && !categories.data} error={categories.error}
        empty={!categories.loading && categories.data?.length === 0 ? 'No categories are available. You can continue to your sector.' : undefined}
        refresh={categories.refresh}/>
    </>}
    {step === 'sector' && <Sectors value={local.sector} onChange={chooseSector}/>}
    {step === 'location' && <LocationCard sector={sector?.label ?? 'G-9'}/>}
    {step === 'phone' && <PhoneNumber value={phone} editable={!busy} onSubmit={submit} onChange={value => {
      const normalized = normalizePhone(value);
      setPhone(normalized ? normalized.slice(3) : value);
      setError('');
    }}/>}
    {step === 'otp' && <View style={{ gap: 13 }}>
      <OtpCode value={otp} editable={!busy && hasCode} onSubmit={submit} onChange={value => { setOtp(value); setError(''); }}/>
      {challengeReady && <T kind="small" color={colors.muted}>{hasCode ? `Code expires in ${remainingSeconds}s` : 'Request a fresh code to continue.'}</T>}
      <Button secondary label={resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend code'} disabled={!challengeReady || resendSeconds > 0 || busy}
        onPress={() => void run(async () => {
          if (challenge) await requestOtp(challenge.phone);
          else { setOtp(''); setLocal({ step: 'phone' }); }
        })}/>
    </View>}
    {step === 'profile' && <View style={{ gap: 14 }}>
      <Field label="Your name" value={name} onChangeText={value => { setName(value); setError(''); }} editable={!busy}
        autoComplete="name" autoCapitalize="words" placeholder="First and last name" maxLength={80}/>
      <T kind="label">Shopping sector</T>
      <Sectors value={local.sector} onChange={chooseSector}/>
    </View>}
    {step === 'ready' && <ReadyArt sector={region} hasProfile={Boolean(user?.name && user.sector)}/>}
  </OnboardingFrame>;
}
