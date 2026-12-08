import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { dataProvider } from '../services/dataProvider';
import { supabase } from '../services/supabaseClient';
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

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalReason, setAuthModalReason] = useState<AuthModalTriggerReason>('default');

  const refreshProfile = useCallback(async () => {
    try {
      const profile = await dataProvider.getCurrentProfile();
      setUser(profile);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();

    if (supabase) {
      const { data: subscription } = supabase.auth.onAuthStateChange(() => {
        refreshProfile();
      });
      return () => subscription.subscription.unsubscribe();
    }
  }, [refreshProfile]);

  const openAuthModal = useCallback((reason: AuthModalTriggerReason = 'default') => {
    setAuthModalReason(reason);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  const signOut = useCallback(async () => {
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
