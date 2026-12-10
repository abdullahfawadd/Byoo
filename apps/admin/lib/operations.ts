"use client";

import { useRef } from "react";
import { useMutation, useQuery, useQueryClient, type MutateOptions } from "@tanstack/react-query";
import { api, ApiError } from "./api";

export function useRecords<T>(path: string) {
  return useQuery({
    queryKey: ["operations", path],
    queryFn: ({ signal }) => api<T>(path, { signal }),
    refetchInterval: 45_000,
  });
}

type Operation = { path: string; body?: unknown; idempotencyKey?: string };

export function useOperation<T = unknown>(onConfirmed?: (result: T) => void) {
  const client = useQueryClient();
  const active = useRef(false);
  const unresolved = useRef<{ path: string; key: string } | null>(null);
  const mutation = useMutation<T, Error, Operation>({
    mutationFn: ({ path, body = {}, idempotencyKey }) =>
      api<T>(path, { method: "POST", body, idempotencyKey }),
    gcTime: 0,
    onSuccess: async (result) => {
      unresolved.current = null;
      onConfirmed?.(result);
      await client.invalidateQueries({ queryKey: ["operations"] });
    },
    onError: async (error) => {
      if (error instanceof ApiError && error.status > 0 && error.status < 500) {
        unresolved.current = null;
        if (["INVALID_TRANSITION", "ALREADY_CONFIRMED", "ALREADY_REVIEWING", "PASS_UNAVAILABLE"].includes(error.code)) {
          await client.invalidateQueries({ queryKey: ["operations"] });
        }
      }
    },
    onSettled: () => { active.current = false; },
  });
  const mutate = mutation.mutate;
  const reset = mutation.reset;

  return {
    ...mutation,
    mutate(operation: Operation, options?: MutateOptions<T, Error, Operation>) {
      if (active.current) return;
      active.current = true;
      const previous = unresolved.current;
      const retrying = previous?.path === operation.path
        && JSON.stringify(mutation.variables?.body ?? {}) === JSON.stringify(operation.body ?? {});
      const key = operation.idempotencyKey ?? (retrying ? previous.key : crypto.randomUUID());
      unresolved.current = { path: operation.path, key };
      mutate({ ...operation, idempotencyKey: key }, options);
    },
    reset() {
      if (active.current) return;
      unresolved.current = null;
      reset();
    },
  };
}

export function sectorName(value: string) {
  return value === "BLUE_AREA" ? "Blue Area" : value;
}

export function shortId(value: string) {
  return value.slice(0, 8).toUpperCase();
}

export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const quote = (value: string | number) => {
    const text = typeof value === "string" && /^\s*[=+@\-]/.test(value) ? "'" + value : String(value);
    return '"' + text.replaceAll('"', '""') + '"';
  };
  const csv = rows.map(row => row.map(quote).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
