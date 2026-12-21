import React, { useEffect, useEffectEvent, useRef, useState } from 'react';
import { BackHandler, Keyboard, Platform, Pressable, type TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { pendingGoogle } from '@/lib/google-return';
import * as Browser from 'expo-web-browser';
import * as SecureStore from 'expo-secure-store';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { sectors, type Category, type User } from '@byoo/contracts';
import { OnboardingFrame } from '@/components/onboarding/frame';
import { OtpCode, EmailAddress, PreferenceChoices, Sectors } from '@/components/onboarding/fields';
import { HowItWorks, HubArt, LocationCard, PoolDemo, ProtectionArt, ReadyArt, RetailArt, SavingsDemo, SceneArt, WelcomeArt } from '@/components/onboarding/scenes';
import { Button, Field, Status, T } from '@/components/ui';
import { api, apiBase, saveSession, updateUser, type Session } from '@/lib/api';
import { useAction, useResource } from '@/lib/resource';
import { normalizeEmail } from '@/lib/format';
import { locate } from '@/lib/location';
import { steps, type Step, useByoo } from '@/lib/state';

const content: Record<Step, { title: string; description: string; next: string }> = {
  welcome: { title: 'A market on\nyour street.', description: 'Buy everyday essentials with nearby households and unlock the wholesale price together.', next: 'Explore the market' },
  retail: { title: 'One bag of basmati.', description: 'Compare the retail price with the cost of the same bag in a neighbourhood pool.', next: 'Try a pledge' },
  together: { title: 'Two bags to go.', description: 'Add two bags to reach the 40-bag target.', next: 'See the savings' },
  savings: { title: 'What do you save?', description: 'Try different quantities. The Rs 40 fee applies once.', next: 'How do I join?' },
  how: { title: 'From your street to your basket.', description: 'Each pool is for one product, with a minimum quantity and a collection hub.', next: 'How does checkout work?' },
  protection: { title: 'Test your checkout.', description: 'Stripe sandbox uses test cards. No real money moves. Your order updates after confirmation.', next: 'See how collection works' },
  hub: { title: 'One hub. Four digits.', description: 'When your order is ready, show your private four-digit code to the hub operator to collect it.', next: 'Set up my neighbourhood' },
  preferences: { title: 'What goes in your basket?', description: 'Choose the categories you shop for. You can update your picks later.', next: 'Continue' },
  sector: { title: 'Where do you shop?', description: 'Choose your Islamabad sector to find pools and collection hubs nearby.', next: 'Use this sector' },
  location: { title: 'See what’s close by.', description: 'Share your location while using Byoo to centre the Discover map and find nearby pools. You can also continue with your sector.', next: 'Use my current location' },
  email: { title: 'Sign in with email.', description: 'Enter your email address to request a six-digit code.', next: 'Request a code' },
  otp: { title: 'Verify your email.', description: 'Enter the six-digit verification code.', next: 'Verify my email' },
  profile: { title: 'Make it yours.', description: 'Add your name and confirm your shopping sector.', next: 'Save my profile' },
  ready: { title: 'You’re ready to pool.', description: 'Find the pools forming near you and track your pledges in My Pools.', next: 'Discover nearby pools' },
};

type Challenge = { email: string; challengeId: string; expiry: number; resend: number; endpoint: string | null };
type NewChallenge = {challengeId:string;expiresIn:number;resendAfter:number};
type SignInMethod = 'code' | 'signin' | 'signup';
const challengeKey = 'byoo.email-otp.v1';
const allowedReturn = /^(?:\/(?:pool|order)\/[\w-]+|\/create(?:\?productId=[\w-]+)?)$/;

export default function Onboarding() {
  const { local, user, setLocal, event, colors, setCoords } = useByoo();
  const { returnTo, replay } = useLocalSearchParams<{ returnTo?: string; replay?: string }>();
  const { step } = local;
  const index = steps.indexOf(step);
  const [quantity, setQuantity] = useState(1);
  const [contribution, setContribution] = useState(0);
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetCode,setResetCode]=useState<string|null>(null);
  const [emailOpen,setEmailOpen]=useState(false);
  const [method,setMethod] = useState<SignInMethod>('code');
  const [password,setPassword] = useState('');
  const passwordInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [verificationNote,setVerificationNote] = useState('');
  const [name, setName] = useState(user?.name || '');
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [challengeReady, setChallengeReady] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const fromWelcome = useRef(false);
  const { busy, error, run, setError } = useAction();
  const categories = useResource<Category[]>(step === 'preferences' ? '/catalog/categories' : null);
  const sector = sectors.find(item => item.id === local.sector);
  const trackStep = useEffectEvent(() => event('step_viewed', step));
  const signInStep = step === 'email' || step === 'otp';
  const hasCode = Boolean(challenge && challenge.expiry > now);
  const remainingSeconds = challenge ? Math.max(0, Math.ceil((challenge.expiry - now) / 1000)) : 0;
  const resendSeconds = challenge ? Math.max(0, Math.ceil((challenge.resend - now) / 1000)) : 0;
  const returning = local.finished || Boolean(returnTo);
  const revisiting = replay === '1' || (local.finished && Boolean(user?.name && user.sector));

  useEffect(() => {
    let active = true;
    void (async () => {
      void SecureStore.deleteItemAsync('byoo.otp.v1').catch(() => {});
      try {
        const value = await SecureStore.getItemAsync(challengeKey);
        if (!active || !value) return;
        const saved: Challenge = JSON.parse(value);
        if (saved?.endpoint === apiBase && typeof saved.email === 'string' && normalizeEmail(saved.email) === saved.email && typeof saved.challengeId === 'string' && Number.isFinite(saved.expiry) && Number.isFinite(saved.resend)) {
          setChallenge(saved);
          setEmail(current => current || saved.email);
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

  // A phone verification in progress before the upgrade needs a fresh email challenge.
  useEffect(() => {
    if (step === 'otp' && challengeReady && !challenge) setLocal({ step: 'email' });
  }, [step, challengeReady, challenge, setLocal]);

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
    setLocal({ finished: true, step: guest ? 'email' : 'ready', sector: sector?.id || user?.sector || 'G-9' });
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
    if(step === 'email' && emailOpen) {
        setEmailOpen(false);
      chooseMethod('code');
      return true;
    }
    if ((returning && (step === 'email' || step === 'profile' || step === 'ready')) || (revisiting && step === 'retail')) {
      close();
    } else {
      const target = step === 'email' && (fromWelcome.current || !sector) ? 'welcome' : steps[index - 1];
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
    const previousChallengeId=challenge?.email===valid?challenge.challengeId:undefined;
    await rememberChallenge(valid,await api<NewChallenge>('/auth/request-otp', { email:valid,previousChallengeId }));
  }

  async function rememberChallenge(valid:string,result:NewChallenge) {
    const timestamp = Date.now();
    const value = { email: valid, endpoint: apiBase, challengeId: result.challengeId, expiry: timestamp + result.expiresIn * 1000, resend: timestamp + result.resendAfter * 1000 };
    await SecureStore.setItemAsync(challengeKey, JSON.stringify(value));
    setChallenge(value);
    setOtp('');
    setNow(timestamp);
  }

  function chooseMethod(nextMethod:SignInMethod) {
    setResetCode(null);setMethod(nextMethod);
    setPassword('');
    setVerificationNote('');
    setError('');
  }

  async function finishSignIn(session:Session) {
    await saveSession(session);
    void SecureStore.deleteItemAsync(challengeKey).catch(() => {});
    setChallenge(null);
    setOtp('');
    setPassword('');
    Keyboard.dismiss();
    const account=session.user;
    setName(account.name || '');
    if(account.name && account.sector) {
      if(local.sector !== account.sector) setCoords(null);
      advance('ready', { sector: account.sector, preferences: account.preferences });
    } else advance('profile');
  }

  async function google() {
    const origin=process.env.EXPO_PUBLIC_MARKET_ORIGIN || 'https://byoo-market.vercel.app';
    if(!/^https:\/\/[a-z0-9.-]+$/i.test(origin))throw new Error('Check the market address.');
    const config=await fetch(origin+'/api/auth/google/start');
    if(!config.ok || !(await config.json()).enabled)throw new Error('Google sign-in is unavailable. Continue with email.');
    const nonce=()=>Array.from(Crypto.getRandomBytes(32),n=>n.toString(16).padStart(2,'0')).join('');
    const verifier=nonce(),state=nonce();
    const hash=await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256,verifier,{encoding:Crypto.CryptoEncoding.BASE64});
    const challenge=hash.replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
    const login=origin+'/mobile-login?challenge='+challenge+'&state='+state;
    if (Platform.OS === 'android') {
      // Expo Router owns the Android callback, including after process recreation.
      await SecureStore.setItemAsync(pendingGoogle,JSON.stringify({verifier,state,started:Date.now(),returnTo}));
      await Browser.openBrowserAsync(login);
      return;
    }
    const result=await Browser.openAuthSessionAsync(login,'byoo://google-return');
    if(result.type!=='success')return;
    const url=new URL(result.url);
    const code=url.searchParams.get('code');
    if(url.protocol!=='byoo:'||url.host!=='google-return'||url.searchParams.get('state')!==state||!code)throw new Error('Start Google sign-in again.');
    await finishSignIn(await api<Session>('/auth/google/mobile',{code,verifier}));
  }

  async function next() {
    switch (step) {
      case 'email': {
        if (!challengeReady) return;
        if(!emailOpen){chooseMethod('signin');setEmailOpen(true);return;}
        const valid = normalizeEmail(email);
        if (!valid) throw new Error('Enter a valid email address.');
        if(resetCode!==null){
          await api('/auth/password/recovery',{email:valid,password,otp:resetCode});
          chooseMethod('signin');setVerificationNote('Password updated. Sign in with your new password.');return;
        }
        if(method !== 'code') {
          if(method==='signup' && name.trim().length<2) throw new Error('Enter your full name.');
          if(!password || (method==='signup' && password.length<8)) throw new Error(method==='signup'?'Use at least 8 characters for your password.':'Enter your password.');
          const result=await api<Session | ({verificationRequired:true} & Partial<NewChallenge>)>(`/auth/password/${method}`, {
            email:valid,password,client:'mobile',...(method==='signup'&&{name:name.trim()}),
          });
          setPassword('');
          if('verificationRequired' in result) {
            if(result.challengeId && typeof result.expiresIn==='number' && typeof result.resendAfter==='number') {
              await rememberChallenge(valid,{challengeId:result.challengeId,expiresIn:result.expiresIn,resendAfter:result.resendAfter});
              chooseMethod('code');advance('otp');
            } else {
              setMethod('signin');
              setVerificationNote('Check your inbox to verify your email, then sign in with your password.');
            }
            Keyboard.dismiss();
          } else await finishSignIn(result);
          return;
        }
        if (challenge?.email !== valid || challenge.expiry <= Date.now() || challenge.resend <= Date.now()) await requestOtp(valid);
        setNow(Date.now());
        Keyboard.dismiss();
        advance('otp');
        return;
      }
      case 'otp': {
        if (!challengeReady) return;
        if (!challenge || challenge.expiry <= Date.now()) throw new Error('Request a new verification code.');
        if (!/^\d{6}$/.test(otp)) throw new Error('Enter all six digits.');
        const session = await api<Session>('/auth/verify-otp', { email: challenge.email, challengeId: challenge.challengeId, otp, client: 'mobile' });
        await finishSignIn(session);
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
        advance('email', { sector: found.sector });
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

  function showEmail() {
    fromWelcome.current = true;
    if (user?.name && user.sector) leave();
    else advance(user ? 'profile' : 'email');
  }

  function skipIntro() {
    if (revisiting) close();
    else advance('preferences');
  }

  function skipLocation() {
    setCoords(null);
    event('location_skipped', step);
    advance('email');
  }

  function togglePreference(id: string) {
    setLocal({ preferences: local.preferences.includes(id) ? local.preferences.filter(item => item !== id) : [...local.preferences, id] });
  }

  function submit() {
    void run(next);
  }

  const region = sector?.label || 'Islamabad';
  const title = step==='email'&&!emailOpen?'Welcome to Byoo.':step==='email'&&method==='signup'?'Create your account.':step === 'ready' && user?.name ? `Welcome, ${user.name.trim().split(/\s+/)[0]}.` : content[step].title;
  const description = step==='email'&&!emailOpen?'Sign in to join a pool or collect an order.':step==='email'&&method!=='code'?(method==='signup'?'Keep your pool pledges and pickup passes in one place.':'Enter your email and password to return to your pools.'):step === 'otp' && challenge ? `Enter the six-digit verification code for ${challenge.email}.` : content[step].description;
  const educationStep = index > 0 && index < steps.indexOf('preferences');
  const activePrimary = step==='email'&&resetCode!==null?'Save password':step==='email'&&!emailOpen?'Continue with email':step==='email'&&method!=='code'?(method==='signup'?'Create account':'Sign in with password'):step === 'welcome' && revisiting ? 'Try a rice pool' : step === 'hub' && revisiting ? 'Back to profile' : content[step].next;
  const primary = { label: activePrimary, onPress: step === 'welcome' && !revisiting ? () => leave(!user) : submit };
  const topAction = step === 'welcome' ? (revisiting ? { label: 'Close', onPress: close } : { label: 'Sign in', onPress: showEmail }) : educationStep ? { label: revisiting ? 'Close' : 'Skip intro', onPress: skipIntro } : undefined;
  const secondary = step === 'location' ? { label: 'Continue with my sector', onPress: skipLocation }
    : step === 'preferences' ? { label: 'Skip preferences', onPress: () => advance('sector') }
      : step === 'welcome' && !revisiting ? { label: 'Walk through a sample pool', onPress: submit }
        : step === 'email' && !user ? { label: 'Explore as a guest', onPress: () => leave(true) } : undefined;

  return <OnboardingFrame step={step} title={title} description={description} primary={primary} secondary={secondary} topAction={topAction}
    onBack={step === 'welcome' || (step === 'profile' && !returning) ? undefined : back}
    busy={busy} disabled={(signInStep && !challengeReady) || (step === 'otp' && !hasCode)} error={error}
    lead={step === 'welcome' ? <WelcomeArt/> : (step === 'email' && emailOpen) || ['preferences','sector','otp','profile','protection'].includes(step) ? undefined : <SceneArt step={step}/>}>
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
    {step==='email'&&!emailOpen&&<Button secondary label="Continue with Google" busy={busy} onPress={()=>void run(google)}/>}
    {step === 'email' && emailOpen && <View style={{gap:12}}>
      {!!verificationNote&&<T accessibilityLiveRegion="polite" color={colors.primaryDeep}>{verificationNote}</T>}
      {method==='signup'&&<Field label="Full name" value={name} onChangeText={setName} editable={!busy} autoComplete="name" autoCapitalize="words" maxLength={80}/>}
      <EmailAddress value={email} editable={!busy} onSubmit={method==='code'?submit:()=>passwordInput.current?.focus()} onChange={value=>{setEmail(value);setError('');}}/>
      {resetCode!==null&&<Field label="Reset code" value={resetCode} onChangeText={setResetCode} maxLength={6} keyboardType="number-pad"/>}
      {method==='signin'&&resetCode===null&&<Button secondary label="Forgot password?" busy={busy} onPress={()=>void run(async()=>{
        const valid=normalizeEmail(email);
        if(!valid)throw new Error('Enter your email first.');
        await api('/auth/password/recovery',{email:valid});
        setPassword('');setResetCode('');setVerificationNote('Enter the code from your email and a new password.');
      })}/>}
      {method!=='code'&&<Field ref={passwordInput} label={resetCode===null?"Password":"New password"} value={password} onChangeText={setPassword} editable={!busy} secureTextEntry autoCorrect={false} autoCapitalize="none"
        autoComplete={resetCode!==null||method==='signup'?'new-password':'current-password'} maxLength={128} returnKeyType="go" onSubmitEditing={submit} placeholder={method==='signup'?'At least 8 characters':undefined}/>}
      <View style={{flexDirection:'row',flexWrap:'wrap',columnGap:18}}>
        {(['signup','signin','code'] as const).filter(value=>value!==method).map(value=><Pressable key={value} accessibilityRole="button" disabled={busy} accessibilityState={{disabled:busy}}
          onPress={()=>chooseMethod(value)} style={{minHeight:44,justifyContent:'center'}}><T kind="label" color={colors.primaryDeep}>
          {value==='signup'?'Create an account':value==='signin'?'Use a password':'Use an email code'}</T></Pressable>)}
      </View>
    </View>}
    {step === 'otp' && <View style={{ gap: 13 }}>
      <OtpCode value={otp} editable={!busy && hasCode} onSubmit={submit} onChange={value => { setOtp(value); setError(''); }}/>
      {challengeReady && <T kind="small" color={colors.muted}>{hasCode ? `Code expires in ${remainingSeconds}s` : 'Request a fresh code to continue.'}</T>}
      <Button secondary label={resendSeconds > 0 ? `Resend in ${resendSeconds}s` : 'Resend code'} disabled={!challengeReady || resendSeconds > 0 || busy}
        onPress={() => void run(async () => {
          if (challenge) await requestOtp(challenge.email);
          else { setOtp(''); setLocal({ step: 'email' }); }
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
