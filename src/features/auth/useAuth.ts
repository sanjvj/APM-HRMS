import { useSyncExternalStore } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/api/client";
import { useAuthProfileStore } from "@/store/authStore";

interface AuthState {
  user: User | null;
  session: Session | null;
  loading: boolean;
}

let authState: AuthState = { user: null, session: null, loading: true };
let initialized = false;
const listeners = new Set<() => void>();

function emit(next: AuthState) {
  if (!next.user) useAuthProfileStore.getState().clearAuthProfile();
  authState = next;
  listeners.forEach((listener) => listener());
}

function initAuth() {
  if (initialized) return;
  initialized = true;

  const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
    emit({ user: session?.user ?? null, session, loading: false });
  });

  supabase.auth.getSession().then(({ data }) => {
    emit({ user: data.session?.user ?? null, session: data.session, loading: false });
  });

  if (import.meta.hot) {
    import.meta.hot.dispose(() => sub.subscription.unsubscribe());
  }
}

function subscribe(listener: () => void) {
  initAuth();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return authState;
}

/**
 * Subscribe to Supabase auth. CRITICAL ORDER:
 * 1. Register onAuthStateChange listener
 * 2. Then call getSession()
 * Otherwise we may miss the initial event.
 */
export function useAuth(): AuthState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
