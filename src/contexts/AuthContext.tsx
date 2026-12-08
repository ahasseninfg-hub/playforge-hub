import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AuthModalTriggerReason, Profile } from '../types';

interface AuthContextValue {
  user: Profile | null;
  loading: boolean;
  authModalOpen: boolean;
  authModalReason: AuthModalTriggerReason;
  openAuthModal: (reason?: AuthModalTriggerReason) => void;
  closeAuthModal: () => void;
  refreshProfile: () => Promise<void>;
  setUserProfile: (profile: Profile | null) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const hasSupabaseConfiguration = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
    (import.meta.env.VITE_SUPABASE_ANON_KEY ||
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      import.meta.env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY)
);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<AuthModalTriggerReason>('default');

  const refreshProfile = useCallback(async () => {
    try {
      if (hasSupabaseConfiguration) {
        const { supabase } = await import('../services/supabaseClient');
        if (!supabase) {
          setUser(null);
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (!data.session) {
          setUser(null);
          return;
        }
      } else if (!localStorage.getItem('playforge_demo_auth_uid')) {
        setUser(null);
        return;
      }
      const { dataProvider } = await import('../services/dataProvider');
      setUser(await dataProvider.getCurrentProfile());
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    refreshProfile();
    if (hasSupabaseConfiguration) {
      import('../services/supabaseClient').then(({ supabase }) => {
        if (!active || !supabase) return;
        const { data } = supabase.auth.onAuthStateChange(() => {
          void refreshProfile();
        });
        unsubscribe = () => data.subscription.unsubscribe();
      });
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [refreshProfile]);

  const openAuthModal = useCallback((reason: AuthModalTriggerReason = 'default') => {
    setAuthModalReason(reason);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signOut = useCallback(async () => {
    const { dataProvider } = await import('../services/dataProvider');
    await dataProvider.signOut();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authModalOpen,
        authModalReason,
        openAuthModal,
        closeAuthModal,
        refreshProfile,
        setUserProfile: setUser,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
