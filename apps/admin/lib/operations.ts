"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./api";

export function useRecords<T>(path: string) {
  return useQuery({
    queryKey: ["operations", path],
    queryFn: ({ signal }) => api<T>(path, { signal }),
    refetchInterval: 45_000,
  });
}

export function useOperation<T = unknown>() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ path, body = {}, idempotencyKey }: { path: string; body?: unknown; idempotencyKey?: string }) =>
      api<T>(path, { method: "POST", body, idempotencyKey }),
    onSuccess: () => client.invalidateQueries({ queryKey: ["operations"] }),
  });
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
