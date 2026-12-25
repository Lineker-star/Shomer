import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "../lib/auth";
import type { Viewer } from "../lib/catalog";

export type State<T> =
  { status: "loading" } | { status: "ready"; data: T } | { status: "error"; offline: boolean };

/** Loads catalogue data for the active profile, exposing loading / ready / error (offline) states and a retry. */
export function useCatalog<T>(load: (viewer: Viewer | null) => Promise<T>, deps: unknown[] = []) {
  const { profile } = useAuth();
  const [state, setState] = useState<State<T>>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const lastProfile = useRef(profile?.id);
  const [refreshing, setRefreshing] = useState(false);
  const retry = useCallback(() => setTick((n) => n + 1), []);
  /** Pull-to-refresh: reloads in the background and keeps the current screen until new data arrives. */
  const refresh = useCallback(() => {
    setRefreshing(true);
    setTick((n) => n + 1);
  }, []);
  useEffect(() => {
    let alive = true;
    // Keep showing the previous results while reloading (no flash of a spinner).
    // (never across profiles: a Kids profile must not see the previous profile's results).
    const switched = lastProfile.current !== profile?.id;
    lastProfile.current = profile?.id;
    setState((cur) => (cur.status === "ready" && !switched ? cur : { status: "loading" }));
    load(profile ? { isKids: profile.isKids, maxAgeRating: profile.maxAgeRating } : null).then(
      (data) => {
        if (!alive) return;
        setState({ status: "ready", data });
        setRefreshing(false);
      },
      (e: unknown) => {
        if (!alive) return;
        setRefreshing(false);
        // A failed refresh keeps the old screen; only a first load shows the error state.
        setState((cur) =>
          cur.status === "ready"
            ? cur
            : {
                status: "error",
                offline:
                  e instanceof TypeError || /network|fetch/i.test(String((e as Error).message)),
              },
        );
      },
    );
    return () => {
      alive = false;
    };
  }, [profile?.id, tick, ...deps]);
  return { state, retry, refresh, refreshing };
}
