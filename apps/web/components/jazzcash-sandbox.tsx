"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { JazzCashSandboxAttempt } from "@byoo/contracts";
import { api, ApiError, errorText } from "../lib/api";

const endpoint = "/escrow/jazzcash-sandbox";
const outcome = {
  PENDING: "Awaiting the test gateway",
  UNKNOWN: "Gateway outcome unconfirmed",
  VERIFIED: "Sandbox transaction verified",
  DECLINED: "Sandbox transaction declined",
};

export function JazzCashSandbox({ orderId, eligible }: { orderId: string; eligible: boolean }) {
  const cache = useQueryClient();
  const config = useQuery({ queryKey: ["jazzcash-sandbox-config"], queryFn: () => api<{available:boolean}>(endpoint + "/config"), staleTime: 60_000, retry: false });
  const queryKey = ["jazzcash-sandbox-order", orderId];
  const attempt = useQuery({
    queryKey, enabled: config.data?.available === true, retry: false,
    queryFn: async ({signal}) => {
      try { return await api<JazzCashSandboxAttempt>(endpoint + "/orders/" + encodeURIComponent(orderId), {signal}); }
      catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
    },
  });
  const started = useRef(false);
  const [needsCheck, setNeedsCheck] = useState(false);
  const submit = useMutation({
    mutationFn: () => api<JazzCashSandboxAttempt>(endpoint + "/checkout", {
      method: "POST", body: {orderId}, idempotencyKey: orderId,
    }),
    retry: false,
    onSuccess: data => cache.setQueryData(queryKey, data),
    onError: () => setNeedsCheck(true),
  });
  if (!config.data?.available || (!eligible && !attempt.data && !needsCheck)) return null;

  const canSubmit = eligible && attempt.isSuccess && attempt.data === null && !needsCheck;
  async function checkStatus() {
    const result = await attempt.refetch();
    if (result.isSuccess) {
      submit.reset(); setNeedsCheck(false); started.current = false;
    }
  }
  return <section className="panel stack" aria-label="JazzCash sandbox">
    <h2>JazzCash sandbox</h2>
    <p>Send a test transaction to JazzCash using the demo wallet. Your Byoo escrow is handled separately.</p>
    {attempt.data && <div aria-live="polite"><strong>{outcome[attempt.data.status]}</strong><p>Test reference <code>{attempt.data.reference}</code></p></div>}
    {attempt.isLoading && <p role="status">Checking for an existing test…</p>}
    {submit.isError && <p role="alert">{errorText(submit.error)} Check status before trying again.</p>}
    {attempt.isError && <p role="alert">The test status is unavailable.</p>}
    {canSubmit ? <button type="button" className="button secondary" disabled={submit.isPending || attempt.isFetching} onClick={()=>{
      if (started.current) return;
      started.current=true; submit.mutate();
    }}>{submit.isPending ? "Sending test…" : "Run sandbox test"}</button> :
      (needsCheck || attempt.isError || attempt.data?.status === "PENDING" || attempt.data?.status === "UNKNOWN") &&
        <button type="button" className="button secondary" disabled={attempt.isFetching || submit.isPending} onClick={()=>void checkStatus()}>Check test status</button>}
  </section>;
}
