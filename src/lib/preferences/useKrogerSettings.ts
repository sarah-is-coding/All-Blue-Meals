import { useUserPreferences } from "./preferencesContext";
import type { KrogerSettings } from "./types";

/**
 * The signed-in user's Kroger settings: their store (null until they pick
 * one) and pickup or delivery. `isSetUp` decides whether Kroger features
 * show at all.
 */
export function useKrogerSettings(): KrogerSettings & { isSetUp: boolean } {
  const { kroger } = useUserPreferences();
  return { ...kroger, isSetUp: kroger.store !== null };
}
