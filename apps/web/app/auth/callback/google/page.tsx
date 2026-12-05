import { GoogleCallback } from "../../../../components/google-sign-in";
import { safeNext } from "../../../../lib/safe-next";

export default async function GoogleCallbackPage({ searchParams }: { searchParams: Promise<{ next?: string; failed?: string }> }) {
  const { next, failed } = await searchParams;
  return <GoogleCallback next={safeNext(next)} cancelled={failed === "1"} />;
}
