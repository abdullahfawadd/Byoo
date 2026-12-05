import React, { useEffect, useState } from 'react';
import type { JazzCashSandboxAttempt } from '@byoo/contracts';
import { Button, Card, ErrorLine, T } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAction, useResource } from '@/lib/resource';
import { useByoo } from '@/lib/state';

const endpoint = '/escrow/jazzcash-sandbox';
const outcome = {
  PENDING: 'Awaiting the test gateway',
  UNKNOWN: 'Gateway outcome unconfirmed',
  VERIFIED: 'Sandbox transaction verified',
  DECLINED: 'Sandbox transaction declined',
};

async function readAttempt(orderId: string) {
  try { return await api<JazzCashSandboxAttempt>(endpoint + '/orders/' + encodeURIComponent(orderId)); }
  catch (error) { if (error instanceof ApiError && error.status === 404) return null; throw error; }
}

export function JazzCashSandbox({orderId, eligible}: {orderId: string; eligible: boolean}) {
  const {colors} = useByoo();
  const config = useResource<{available:boolean}>(endpoint + '/config');
  const [attempt, setAttempt] = useState<JazzCashSandboxAttempt | null>();
  const [needsCheck, setNeedsCheck] = useState(false);
  const action = useAction();
  useEffect(() => {
    if (!config.data?.available) return;
    let active = true;
    readAttempt(orderId).then(value => { if (active) setAttempt(value); })
      .catch(() => { if (active) setNeedsCheck(true); });
    return () => { active = false; };
  }, [config.data?.available, orderId]);

  if (!config.data?.available || (!eligible && !attempt && !needsCheck)) return null;
  const canSubmit = eligible && attempt === null && !needsCheck;
  async function submit() {
    setNeedsCheck(true);
    const result = await api<JazzCashSandboxAttempt>(endpoint + '/checkout', {orderId}, orderId);
    setAttempt(result); setNeedsCheck(false);
  }
  async function refresh() {
    setAttempt(await readAttempt(orderId)); setNeedsCheck(false);
  }
  return <Card>
    <T kind="subhead">JazzCash sandbox</T>
    <T kind="small" color={colors.muted}>Send a test transaction to JazzCash using the demo wallet. Your Byoo escrow is handled separately.</T>
    {attempt && <><T kind="label" accessibilityLiveRegion="polite">{outcome[attempt.status]}</T><T selectable kind="mono">Test reference {attempt.reference}</T></>}
    {attempt === undefined && <T kind="small">{needsCheck ? 'The test status is unavailable.' : 'Checking for an existing test…'}</T>}
    <ErrorLine message={action.error}/>
    {canSubmit ? <Button secondary label="Run sandbox test" busy={action.busy} onPress={()=>void action.run(submit)}/> :
      (needsCheck || attempt?.status === 'PENDING' || attempt?.status === 'UNKNOWN') &&
        <Button secondary label="Check test status" busy={action.busy} onPress={()=>void action.run(refresh)}/>}
  </Card>;
}
