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
  const saved = localStorage.getItem("byoo-theme");
  return saved ? saved === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}

function subscribeTheme(callback: () => void) {
  const media = matchMedia("(prefers-color-scheme: dark)");
  const update = () => {
    document.documentElement.dataset.theme = readTheme() ? "dark" : "light";
    callback();
  };
  const unsubscribe = subscribe(update);
  media.addEventListener("change", update);
  return () => {
    unsubscribe();
    media.removeEventListener("change", update);
  };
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
