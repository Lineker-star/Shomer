import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import * as SecureStore from "expo-secure-store";
import type { Session } from "@supabase/supabase-js";
import type { AgeRating } from "@shomer/core";
import { setApiProfile } from "./api";
import { registerDevice } from "./push";
import { supabase } from "./supabase";

export interface Profile {
  id: string;
  name: string;
  isKids: boolean;
  maxAgeRating: AgeRating;
}

interface Ctx {
  ready: boolean;
  session: Session | null;
  profiles: Profile[];
  profile: Profile | null;
  selectProfile: (id: string | null) => Promise<void>;
  reload: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthCtx = createContext<Ctx | null>(null);
const PROFILE_KEY = "shomer.profile";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [profileId, setProfileId] = useState<string | null>(null);
  const profilesRef = useRef<Profile[]>([]);
  profilesRef.current = profiles;

  const load = useCallback(async (s: Session | null): Promise<Profile[]> => {
    if (!s) {
      setProfiles([]);
      return [];
    }
    const { data } = await supabase
      .from("viewer_profiles")
      .select("id,name,is_kids,max_age_rating")
      .eq("account_id", s.user.id)
      .order("created_at");
    const list = (data ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      isKids: r.is_kids,
      maxAgeRating: r.max_age_rating as AgeRating,
    }));
    setProfiles(list);
    return list;
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ data }, saved] = await Promise.all([
        supabase.auth.getSession(),
        SecureStore.getItemAsync(PROFILE_KEY),
      ]);
      if (!alive) return;
      setSession(data.session);
      setProfileId(saved);
      setApiProfile(saved);
      const list = await load(data.session);
      if (saved && data.session)
        void registerDevice(list.find((p) => p.id === saved)?.isKids ?? true);
      if (alive) setReady(true);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      void load(s);
    });
    return () => {
      alive = false;
      sub.subscription.unsubscribe();
    };
  }, [load]);

  const selectProfile = useCallback(async (id: string | null) => {
    setProfileId(id);
    setApiProfile(id);
    if (id) void registerDevice(profilesRef.current.find((p) => p.id === id)?.isKids ?? true);
    if (id) await SecureStore.setItemAsync(PROFILE_KEY, id);
    else await SecureStore.deleteItemAsync(PROFILE_KEY);
  }, []);

  const value = useMemo<Ctx>(
    () => ({
      ready,
      session,
      profiles,
      // The stored id is only a pointer: it counts only if the account really owns that profile.
      profile: profiles.find((p) => p.id === profileId) ?? null,
      selectProfile,
      reload: async () => {
        await load(session);
      },
      signOut: async () => {
        await selectProfile(null);
        await supabase.auth.signOut();
      },
    }),
    [ready, session, profiles, profileId, selectProfile, load],
  );
  return <AuthCtx.Provider value={value}>{children}</AuthCtx.Provider>;
}

export function useAuth(): Ctx {
  const v = useContext(AuthCtx);
  if (!v) throw new Error("AuthProvider missing");
  return v;
}
