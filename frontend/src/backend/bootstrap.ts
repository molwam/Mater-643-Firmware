import type { Backend } from "@/backend/interface";
import { createDemoBackend } from "@/backend/demo";
import { createRealBackend } from "@/backend/realBackend";

/** In-memory or HTTP/WebSocket implementation; set by {@link bootstrapBackend}. */
export let backend!: Backend;

/** Set at build time via `VITE_DEMO_MODE=true` (e.g. GitHub Pages); otherwise the real API backend is used. */
export function isDemoMode(): boolean {
  return import.meta.env.VITE_DEMO_MODE === "true";
}

/**
 * Call once from `main.tsx` before `createRoot(...).render(...)`.
 * After that, import `backend` from this module anywhere.
 */
export function bootstrapBackend(): void {
  backend = isDemoMode() ? createDemoBackend() : createRealBackend();
}
