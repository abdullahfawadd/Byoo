import { GoogleSignIn } from "../../components/google-sign-in";

export default async function MobileLogin({searchParams}:{searchParams:Promise<{challenge?:string;state?:string}>}){
  const {challenge,state}=await searchParams;
  if(!challenge||!state||!/^[A-Za-z0-9_-]{43}$/.test(challenge)||!/^[a-f0-9]{64}$/.test(state))
    return <main>Start sign-in from the Byoo app.</main>;
  return <main className="container panel form-panel stack">
    <h1>Sign in to Byoo</h1>
    <p>Continue to return to the Android app on this phone.</p>
    <GoogleSignIn next={"/mobile-return?challenge="+challenge+"&state="+state}/>
  </main>;
}
