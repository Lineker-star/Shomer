import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { useVideoPlayer, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Button, Loading, Message } from "../../src/components/ui";
import { useAuth } from "../../src/lib/auth";
import { absolute, api, ApiError } from "../../src/lib/api";
import { LiveChatPanel } from "../../src/components/LiveChatPanel";
import { t } from "../../src/lib/i18n";

interface Started {
  sessionId: string;
  manifestUrl: string;
  testMode: boolean;
}
type Phase =
  | { k: "loading" }
  | { k: "ready"; data: Started }
  | { k: "denied"; code: string }
  | { k: "offline" }
  | { k: "error" };

export default function LiveWatch() {
  const { ready, session } = useAuth();
  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/sign-in" />;
  return <LiveSigned />;
}

function LiveSigned() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();
  const [phase, setPhase] = useState<Phase>({ k: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    setPhase({ k: "loading" });
    api<Started>("/api/live/session", { slug }).then(
      (data) => alive && setPhase({ k: "ready", data }),
      (e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError) setPhase({ k: "denied", code: e.code });
        else setPhase(e instanceof TypeError ? { k: "offline" } : { k: "error" });
      },
    );
    return () => {
      alive = false;
    };
  }, [slug, attempt]);

  if (phase.k === "loading") return <Loading />;
  if (phase.k === "offline" || phase.k === "error")
    return (
      <Message
        title={phase.k === "offline" ? t("offlineTitle") : t("errorTitle")}
        body={phase.k === "offline" ? t("offlineBody") : t("errorBody")}
        action={t("retry")}
        onAction={() => setAttempt((n) => n + 1)}
      />
    );
  if (phase.k === "denied") {
    const key =
      phase.code === "REQUIRES_PLAN"
        ? "deniedPlan"
        : phase.code === "STREAM_LIMIT_REACHED"
          ? "deniedStreams"
          : phase.code === "NOT_LIVE"
            ? "liveNotLive"
            : "deniedGeneric";
    return <Message title={t(key)} action={t("back")} onAction={() => router.back()} />;
  }
  return <LivePlayer slug={String(slug)} data={phase.data} onClose={() => router.back()} />;
}

function LivePlayer({ slug, data, onClose }: { slug: string; data: Started; onClose: () => void }) {
  const player = useVideoPlayer({ uri: absolute(data.manifestUrl) }, (p) => {
    p.play();
  });
  const [ended, setEnded] = useState(false);
  useEffect(() => {
    const beat = (end: boolean) =>
      api<{ live?: boolean }>("/api/live/heartbeat", { sessionId: data.sessionId, end }).then(
        (r) => {
          if (r.live === false) setEnded(true);
        },
        () => undefined,
      );
    const id = setInterval(() => void beat(false), 20_000);
    return () => {
      clearInterval(id);
      void beat(true);
    };
  }, [data.sessionId]);
  if (ended) return <Message title={t("liveEnded")} action={t("back")} onAction={onClose} />;
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <VideoView player={player} style={{ flex: 1 }} nativeControls contentFit="contain" />
      <Button
        label={t("back")}
        kind="ghost"
        onPress={onClose}
        style={{ position: "absolute", insetBlockStart: 8, insetInlineEnd: 8 }}
      />
      <LiveChatPanel slug={slug} />
    </View>
  );
}
