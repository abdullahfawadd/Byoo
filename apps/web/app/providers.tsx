"use client";

import { createContext, useContext, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";

type Position = { lat: number; lng: number };
const PositionContext = createContext<{
  position?: Position;
  setPosition: (position?: Position) => void;
}>({ setPosition: () => {} });

export const useSharedPosition = () => useContext(PositionContext);

export function Providers({ children }: { children: React.ReactNode }) {
  const [position, setPosition] = useState<Position>();
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true },
        },
      }),
  );

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={client}>
        <PositionContext.Provider value={{ position, setPosition }}>
          {children}
        </PositionContext.Provider>
      </QueryClientProvider>
    </MotionConfig>
  );
}
