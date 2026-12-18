"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { User } from "@byoo/contracts";
import { api, errorText } from "../lib/api";
import { safeNext } from "../lib/safe-next";

const start = "/api/auth/google/start";

export function GoogleSignIn({ next }: { next: string }) {
  const config = useQuery({ queryKey: ["google-sign-in"], retry: false, staleTime: 60_000,
    queryFn: async () => {
      const response = await fetch(start, { cache: "no-store" });
      if (!response.ok) throw new Error("Google availability check failed");
      return await response.json() as { enabled: boolean; unavailable?: boolean };
    },
  });
  if (config.isError || config.data?.unavailable || (next.startsWith("/mobile-return?") && config.data?.enabled === false))
    return <div role="status">Google sign-in is temporarily unavailable. You can use email or{" "}
      <button type="button" disabled={config.isFetching} onClick={() => void config.refetch()}>try Google again</button>.
    </div>;
  if (config.data?.enabled !== true) return null;
  return <form action={start} method="post" className="form">
    <input type="hidden" name="next" value={safeNext(next)} />
    <button type="submit" className="button secondary">Continue with Google</button>
  </form>;
}

export function GoogleCallback({ next, cancelled }: { next: string; cancelled: boolean }) {
  const router = useRouter();
  const cache = useQueryClient();
  const [appLink, setAppLink] = useState("");
  const started = useRef(false);
  const [error, setError] = useState(cancelled ? "Google sign-in ended before your account opened." : "");
  useEffect(() => {
    if (cancelled || started.current) return;
    started.current = true;
    const mobile=/^\/mobile-return\?challenge=([A-Za-z0-9_-]{43})&state=([a-f0-9]{64})$/.exec(next);
    if(mobile){
      void api<{code:string}>("/auth/google/session",{method:"POST",body:{challenge:mobile[1]}})
        .then(({code}) => {
          const link = "byoo://google-return?code=" + encodeURIComponent(code) + "&state=" + mobile[2];
          setAppLink(link);
          window.location.replace(link);
        })
        .catch(problem=>setError(errorText(problem)));
      return;
    }
    void api<{ user: User }>("/auth/google/session", { method: "POST", body: {} }).then(({ user }) => {
      cache.setQueryData(["user"], user);
      router.replace(user.name && user.sector ? next : `/profile?next=${encodeURIComponent(next)}`);
    }).catch(problem => setError(errorText(problem)));
  }, [cache, next, router, cancelled]);
  return <main className="panel form-panel stack">
    <h1>Google sign-in</h1>
    {error ? <>
      <p className="error" role="alert">{error}</p>
      <Link className="button secondary" href={`/sign-in?next=${encodeURIComponent(next)}`}>Return to sign-in</Link>
    </> : appLink ? <>
      <p role="status">If Byoo didn’t open automatically, tap below within one minute. If the link expires, start sign-in again in the app.</p>
      <button type="button" className="button" onClick={() => window.location.replace(appLink)}>Open Byoo</button>
    </> : <p role="status">Opening your Byoo account…</p>}
  </main>;
}
