export class ApiError extends Error {
  constructor(message: string, public status: number, public code: string) {
    super(message);
    this.name = "ApiError";
  }
}
type Options = {
  method?: "POST" | "GET" | "PATCH"; body?: unknown; idempotencyKey?: string; signal?: AbortSignal;
};

async function request<T>(path: string, options?: Options): Promise<T> {
  const csrf = typeof document === "undefined" ? undefined : document.cookie.split("; ").find(value => value.startsWith("byoo_csrf="))?.slice(10);
  const response = await fetch(`/api/v1${path}`, {
    method: options?.method ?? "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      accept: "application/json",
      ...(options?.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(csrf ? { "X-CSRF-Token": decodeURIComponent(csrf) } : {}),
      ...(options?.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}),
    },
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
    signal: options?.signal,
  });
  if (response.status === 204) return undefined as T;
  const data = await response.json().catch(() => { throw new ApiError("Byoo could not reach the service.", response.status, "SERVICE_UNAVAILABLE"); });
  if (!response.ok) throw new ApiError(data.error?.message || "The request could not be completed.", response.status, data.error?.code ?? "REQUEST_FAILED");
  return data as T;
}

let refresh: Promise<unknown> | undefined;
export async function api<T>(path:string, options?:Options): Promise<T> {
  try { return await request<T>(path,options); }
  catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401 || error.code !== "UNAUTHENTICATED" ||
        path==="/auth/refresh" || !document.cookie.split("; ").some(cookie=>cookie.startsWith("byoo_csrf="))) throw error;
    refresh ??= request("/auth/refresh",{method:"POST",body:{}}).finally(()=>{refresh=undefined;});
    await refresh;
    return request<T>(path,options);
  }
}
export function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "The request could not be completed.";
}
