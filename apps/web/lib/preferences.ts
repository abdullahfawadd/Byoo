"use client";

import { useSyncExternalStore } from "react";
import { sectors, type Sector } from "@byoo/contracts";

const changed = "byoo-preference-change";

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(changed, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(changed, callback);
  };
}

function readSector(): Sector {
  return sectors.find(sector => sector.id === localStorage.getItem("byoo-sector"))?.id ?? "G-9";
}

export function useSector() {
  return useSyncExternalStore(subscribe, readSector, (): Sector => "G-9");
}

export function saveSector(sector: Sector) {
  localStorage.setItem("byoo-sector", sector);
  window.dispatchEvent(new Event(changed));
}

function readTheme() {
  return localStorage.getItem("byoo-theme") === "dark";
}

function subscribeTheme(callback: () => void) {
  return subscribe(() => {
    document.documentElement.dataset.theme = readTheme() ? "dark" : "light";
    callback();
  });
}

export function useDarkTheme() {
  return useSyncExternalStore(subscribeTheme, readTheme, () => false);
}

export function toggleTheme() {
  const theme = readTheme() ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("byoo-theme", theme);
  window.dispatchEvent(new Event(changed));
}
