import type { User } from '@supabase/supabase-js';
import type { ReactNode } from 'react';
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { getMyUserPreferences } from '@/services/onboarding.service';
import { getSessionUser } from '@/services/session.service';
import { getVerificationHistory } from '@/services/verification.service';
import type { UserPreferences } from '@/types/onboarding.types';
import type { ResidentVerificationState, VerificationStatus, VerificationSummary } from '@/types/verification.types';
import { resolveResidentVerification } from '@/utils/resident-verification';
import { supabase } from '@/utils/supabase';

type ProfileRealtimeChannel = ReturnType<typeof supabase.channel>;

const reportedRealtimeStatuses = new Set<string>();

function warnProfileRealtime(message: string, error?: unknown) {
  if (__DEV__) {
    console.warn(`[useProfile] ${message}`, error);
  }
}

function noteProfileRealtime(channelName: string, status: string, error?: unknown) {
  if (!__DEV__) return;

  const key = `${channelName}:${status}`;
  if (reportedRealtimeStatuses.has(key)) return;

  reportedRealtimeStatuses.add(key);
  console.debug(
    `[useProfile] Realtime ${status} for ${channelName}; profile fetch/poll fallback remains active.`,
    error,
  );
}

function getRealtimeTopic(channelName: string) {
  return `realtime:${channelName}`;
}

async function removeExistingProfileRealtimeChannels(channelName: string) {
  const topic = getRealtimeTopic(channelName);
  const existingChannels = supabase
    .getChannels()
    .filter((channel) => channel.topic === topic);

  await Promise.all(
    existingChannels.map((channel) =>
      supabase.removeChannel(channel).catch((error) => {
        warnProfileRealtime(`Could not remove stale channel ${channelName}.`, error);
      }),
    ),
  );
}

export type ProfileRecord = {
  id: string;
  email: string | null;
  role: string | null;
  active_role: string | null;
  full_name: string | null;
  first_name: string | null;
  last_name: string | null;
  birthdate: string | null;
  province: string | null;
  barangay: string | null;
  purok_sitio: string | null;
  street: string | null;
  subdivision_area: string | null;
  block_lot: string | null;
  house_number: string | null;
  landmark_note: string | null;
  street_address: string | null;
  city: string | null;
  preferred_contact_method: string | null;
  service_type: string | null;
  has_certifications: boolean | null;
  certification_status: string | null;
  phone: string | null;
  about: string | null;
  avatar_url: string | null;
  availability: string | null;
  verified_at: string | null;
  barangay_verified_at: string | null;
};

type ProviderProfileRecord = {
  service_type: string | null;
  has_certifications: boolean | null;
  certification_status: string | null;
};

type ProfileContextValue = {
  authenticated: boolean;
  accountVersion: number;
  dataReady: boolean;
  error: string | null;
  /** Latest verification request status; null when none was ever submitted. */
  latestVerificationStatus: VerificationStatus | null;
  loading: boolean;
  preferences: UserPreferences | null;
  profile: ProfileRecord | null;
  refresh: () => Promise<void>;
  user: User | null;
  verification: ResidentVerificationState | null;
  verificationError: string | null;
  version: number;
};

const PROFILE_FALLBACK_POLL_MS = 30000;
const ProfileContext = createContext<ProfileContextValue | null>(null);

type LoadOptions = {
  showLoading?: boolean;
};

export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [preferences, setPreferences] = useState<UserPreferences | null>(null);
  const [verificationHistory, setVerificationHistory] = useState<{
    userId: string;
    requests: VerificationSummary[];
  } | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [accountVersion, setAccountVersion] = useState(0);
  const [dataReady, setDataReady] = useState(false);
  const accountRef = useRef<string | null>(null);
  const generationRef = useRef(0);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const hasLoadedOnceRef = useRef(false);
  const activeRef = useRef(true);
  const inFlightRef = useRef(false);
  const pendingLoadRef = useRef(false);
  const loadPromiseRef = useRef<Promise<void> | null>(null);
  const loadInternalRef = useRef<((options?: LoadOptions) => Promise<void>) | null>(null);
  // True while the profile realtime channel is subscribed; the poll skips then.
  const realtimeSubscribedRef = useRef(false);

  const loadInternal = useCallback(async ({ showLoading = false }: LoadOptions = {}) => {
    if (inFlightRef.current) {
      pendingLoadRef.current = true;
      await loadPromiseRef.current;
      return;
    }
    inFlightRef.current = true;

    const loadPromise = (async () => {
      if (showLoading || !hasLoadedOnceRef.current) {
        setLoading(true);
      }

      let generation = generationRef.current;
      try {
        do {
          pendingLoadRef.current = false;

          // The local session, not `getUser()`: no Auth round trip before the
          // reads below can start (DEC-137). RLS still checks every query.
          generation = generationRef.current;
          const { error: sessionError, user: sessionUser } = await getSessionUser();

          if (!activeRef.current || generation !== generationRef.current) continue;

          if (sessionError) {
            setError(sessionError);
            return;
          }
          if (!sessionUser) {
            accountRef.current = null;
            setDataReady(false);
            setAuthenticated(false);
            setUser(null);
            setProfile(null);
            setPreferences(null);
            setVerificationHistory(null);
            setVerificationError(null);
            setError(null);
            return;
          }

          if (accountRef.current !== sessionUser.id) {
            accountRef.current = sessionUser.id;
            setAccountVersion((current) => current + 1);
            setProfile(null);
            setPreferences(null);
            setVerificationHistory(null);
            setVerificationError(null);
            setDataReady(false);
          }
          setAuthenticated(true);
          setUser(sessionUser);

          // Independent reads, so they share one round trip instead of three.
          const [
            { data, error: profileError },
            { data: providerData, error: providerError },
            preferencesResult,
            verificationResult,
          ] = await Promise.all([
            supabase
              .from('profiles')
              .select(
                'id, email, role, active_role, full_name, first_name, last_name, birthdate, province, barangay, purok_sitio, street, subdivision_area, block_lot, house_number, landmark_note, street_address, city, preferred_contact_method, phone, about, avatar_url, availability, verified_at, barangay_verified_at',
              )
              .eq('id', sessionUser.id)
              .maybeSingle(),
            supabase
              .from('provider_profiles')
              .select('service_type, has_certifications, certification_status')
              .eq('user_id', sessionUser.id)
              .maybeSingle(),
            getMyUserPreferences(),
            getVerificationHistory(sessionUser.id),
          ]);

          if (!activeRef.current || generation !== generationRef.current) continue;

          if (profileError || preferencesResult.error || providerError) {
            setError(profileError?.message ?? preferencesResult.error ?? providerError?.message ?? "Could not load profile");
            return;
          }

          const base = data as Omit<
            ProfileRecord,
            'service_type' | 'has_certifications' | 'certification_status'
          > | null;
          const providerProfile = (providerData as ProviderProfileRecord | null) ?? null;

          setProfile(
            base
              ? {
                  ...base,
                  service_type: providerProfile?.service_type ?? null,
                  has_certifications: providerProfile?.has_certifications ?? null,
                  certification_status: providerProfile?.certification_status ?? null,
                }
              : null,
          );
          setPreferences(preferencesResult.data);
          setDataReady(true);
          setError(null);
          // Keep the last known status on a failed read rather than flashing a
          // pending resident back to "unverified".
          if (verificationResult.data) {
            setVerificationHistory({ userId: sessionUser.id, requests: verificationResult.data });
          }
          setVerificationError(verificationResult.error);
        } while (pendingLoadRef.current && activeRef.current);
      } catch (loadError) {
        if (!activeRef.current || generation !== generationRef.current) return;
        setError(loadError instanceof Error ? loadError.message : 'Could not load profile');
      } finally {
        if (activeRef.current) {
          hasLoadedOnceRef.current = true;
          setLoading(false);
          setVersion((current) => current + 1);
        }
        inFlightRef.current = false;
        loadPromiseRef.current = null;
        if (pendingLoadRef.current && activeRef.current) {
          pendingLoadRef.current = false;
          void loadInternalRef.current?.();
        }
      }
    })();

    loadPromiseRef.current = loadPromise;
    await loadPromise;
  }, []);

  useEffect(() => {
    loadInternalRef.current = loadInternal;
  }, [loadInternal]);

  const refresh = useCallback(async () => {
    await loadInternal();
  }, [loadInternal]);

  useEffect(() => {
    activeRef.current = true;
    void loadInternal({ showLoading: true });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      // The mount load above already reads the initial session, so reloading
      // on INITIAL_SESSION ran the whole startup chain a second time. A token
      // refresh changes no profile data, so it does not reload either.
      if (event === 'INITIAL_SESSION' || event === 'TOKEN_REFRESHED') return;

      const accountChanged = event === 'SIGNED_OUT' ||
        Boolean(session?.user?.id && session.user.id !== accountRef.current);

      if (accountChanged) {
        generationRef.current += 1;
        setAccountVersion((current) => current + 1);
        accountRef.current = session?.user?.id ?? null;
        setProfile(null);
        setPreferences(null);
        setVerificationHistory(null);
        setVerificationError(null);
        setDataReady(false);
        setUser(session?.user ?? null);
        setAuthenticated(Boolean(session?.user));
      }

      if ((event === 'USER_UPDATED' || event === 'PASSWORD_RECOVERY') && session?.user) {
        // Recovery flags must take effect even when the subsequent read is offline.
        generationRef.current += 1;
        setUser(session.user);
      }

      // A same-account event can arrive after returning to the app. Refresh
      // without replacing the current screen or discarding its local controls.
      void loadInternal({ showLoading: accountChanged });
    });

    const appStateSubscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') {
        void refresh();
      }
    });

    // Fallback only: while the realtime channel below is subscribed, it
    // already refreshes on every relevant change, so polling would just spend
    // mobile data re-reading the same rows every 30 seconds.
    const pollTimer = setInterval(() => {
      if (realtimeSubscribedRef.current) return;
      void refresh();
    }, PROFILE_FALLBACK_POLL_MS);

    return () => {
      activeRef.current = false;
      subscription?.subscription.unsubscribe();
      appStateSubscription.remove();
      clearInterval(pollTimer);
    };
  }, [loadInternal, refresh]);

  useEffect(() => {
    if (!user?.id) return undefined;

    let cancelled = false;
    let channel: ProfileRealtimeChannel | null = null;
    const channelName = `profile-cache-${user.id}`;

    const setupChannel = async () => {
      try {
        await removeExistingProfileRealtimeChannels(channelName);

        if (cancelled) return;

        channel = supabase
          .channel(channelName)
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'profiles',
              filter: `id=eq.${user.id}`,
            },
            () => {
              void refresh();
            },
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'provider_profiles',
              filter: `user_id=eq.${user.id}`,
            },
            () => {
              void refresh();
            },
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'client_profiles',
              filter: `user_id=eq.${user.id}`,
            },
            () => {
              void refresh();
            },
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'user_preferences',
              filter: `user_id=eq.${user.id}`,
            },
            () => {
              void refresh();
            },
          )
          .on(
            'postgres_changes',
            {
              event: '*',
              schema: 'public',
              table: 'verifications',
              filter: `user_id=eq.${user.id}`,
            },
            () => {
              void refresh();
            },
          );

        channel.subscribe((status, error) => {
          if (cancelled) return;

          realtimeSubscribedRef.current = status === 'SUBSCRIBED';

          if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
            noteProfileRealtime(channelName, status, error);
            void refresh();
          }
        });
      } catch (error) {
        if (cancelled) return;

        realtimeSubscribedRef.current = false;
        warnProfileRealtime(`Could not subscribe to ${channelName}.`, error);
        void refresh();
      }
    };

    void setupChannel();

    return () => {
      cancelled = true;
      realtimeSubscribedRef.current = false;

      if (!channel) return;

      const channelToRemove = channel;
      channel = null;
      void supabase.removeChannel(channelToRemove).catch((error) => {
        warnProfileRealtime(`Could not remove channel ${channelName}.`, error);
      });
    };
  }, [refresh, user?.id]);

  const verification = useMemo(() => {
    if (!user || profile?.id !== user.id || verificationHistory?.userId !== user.id) return null;
    return resolveResidentVerification(verificationHistory.requests, profile);
  }, [profile, user, verificationHistory]);

  const latestVerificationStatus = verification?.status === 'incomplete'
    ? null
    : verification?.currentRequest?.status ?? null;

  const value = useMemo(
    () => ({
      authenticated,
      accountVersion,
      dataReady,
      error,
      latestVerificationStatus,
      loading,
      preferences,
      profile,
      refresh,
      user,
      verification,
      verificationError,
      version,
    }),
    [authenticated, accountVersion, dataReady, error, latestVerificationStatus, loading, preferences, profile, refresh, user, verification, verificationError, version],
  );

  // `value` carries `refresh`, a useCallback that reads activeRef/inFlightRef/
  // pendingLoadRef to de-duplicate concurrent loads. react-hooks/refs flags any
  // ref-touching function passed into a call during render; here the call is
  // createElement, which only stores it on the context value. `refresh` runs
  // from effects and event handlers, never during render.
  // eslint-disable-next-line react-hooks/refs
  return createElement(ProfileContext.Provider, { value }, children);
}

export function useProfile() {
  const context = useContext(ProfileContext);

  if (!context) {
    throw new Error('useProfile must be used inside ProfileProvider');
  }

  return context;
}
