"use client";

import { useState } from "react";
import { loadStripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useMutation } from "@tanstack/react-query";
import { api, errorText } from "../lib/api";

function PaymentForm(){
  const stripe=useStripe();
  const elements=useElements();
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  return <form className="form" onSubmit={async e=>{
    e.preventDefault();
    if(!stripe||!elements||busy)return;
    setBusy(true);
    try {
      const {error}=await stripe.confirmPayment({elements,redirect:"if_required",
        confirmParams:{return_url:window.location.href}});
      setMessage(error?.message??"Checking payment status with Stripe…");
      if(error)setBusy(false);
    } catch {
      setMessage("Could not confirm payment. Refresh your order before retrying.");
      setBusy(false);
    }
  }}>
    <PaymentElement/>
    <button className="button" disabled={!stripe||!elements||busy}>Confirm test payment</button>
    <p role="status">{message}</p>
  </form>;
}

export function StripeCheckout({orderId}:{orderId:string}){
  const start=useMutation({mutationFn:async()=>{
    const config=await api<{clientSecret:string;publishableKey:string}>("/payments/intent",{
      method:"POST",body:{orderId},idempotencyKey:crypto.randomUUID()
    });
    return {clientSecret:config.clientSecret,stripe:loadStripe(config.publishableKey)};
  }});
  if(start.data)return <Elements stripe={start.data.stripe} options={{clientSecret:start.data.clientSecret}}>
    <PaymentForm/>
  </Elements>;
  return <><button className="button" disabled={start.isPending} onClick={()=>start.mutate()}>Pay with Stripe · Test</button>
    {start.isError&&<p role="alert">{errorText(start.error)}</p>}</>;
}
