import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../lib/auth";
import type { Viewer } from "../lib/catalog";

export type State<T> =
  { status: "loading" } | { status: "ready"; data: T } | { status: "error"; offline: boolean };

/** Loads catalogue data for the active profile, exposing loading / ready / error (offline) states and a retry. */
export function useCatalog<T>(load: (viewer: Viewer | null) => Promise<T>, deps: unknown[] = []) {
  const { profile } = useAuth();
  const [state, setState] = useState<State<T>>({ status: "loading" });
  const [tick, setTick] = useState(0);
  const retry = useCallback(() => setTick((n) => n + 1), []);
  useEffect(() => {
    let alive = true;
    setState({ status: "loading" });
    load(profile ? { isKids: profile.isKids, maxAgeRating: profile.maxAgeRating } : null).then(
      (data) => alive && setState({ status: "ready", data }),
      (e: unknown) =>
        alive &&
        setState({
          status: "error",
          offline: e instanceof TypeError || /network|fetch/i.test(String((e as Error).message)),
        }),
    );
    return () => {
      alive = false;
    };
  }, [profile?.id, tick, ...deps]);
  return { state, retry };
}
