import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { CastButton, useRemoteMediaClient } from "react-native-google-cast";
import { useVideoPlayer, VideoAirPlayButton, VideoView } from "expo-video";
import { useEffect, useState } from "react";
import { Platform, Text, View } from "react-native";
import { AudioPicker } from "../../src/components/AudioPicker";
import { SubtitlePicker } from "../../src/components/SubtitlePicker";
import { Button, Loading, Message } from "../../src/components/ui";
import { absolute, api, ApiError } from "../../src/lib/api";
import { useAuth } from "../../src/lib/auth";
import { useMusic } from "../../src/lib/music";
import { STORE_BUILD } from "../../src/lib/config";
import { t } from "../../src/lib/i18n";

interface Started {
  sessionId: string;
  manifestUrl: string;
  testMode: boolean;
  resumeAt: number;
  durationS: number | null;
  subtitles?: { locale: string; url: string }[];
  drm?: {
    testMode: boolean;
    systems: {
      widevine?: { licenseUrl: string };
      fairplay?: { licenseUrl: string; certificateUrl: string };
    };
    token: string;
  } | null;
}

/** Native DRM source options (Widevine on Android, FairPlay on iOS). TEST MODE configs protect nothing and add none. */
function drmSource(d: Started["drm"]) {
  if (!d || d.testMode) return {};
  const headers = { Authorization: `Bearer ${d.token}` };
  if (Platform.OS === "ios" && d.systems.fairplay)
    return {
      drm: {
        type: "fairplay" as const,
        licenseServer: d.systems.fairplay.licenseUrl,
        certificateUrl: d.systems.fairplay.certificateUrl,
        headers,
      },
    };
  if (Platform.OS === "android" && d.systems.widevine)
    return {
      drm: { type: "widevine" as const, licenseServer: d.systems.widevine.licenseUrl, headers },
    };
  return {};
}

type Phase =
  | { k: "loading" }
  | { k: "ready"; data: Started }
  | { k: "denied"; code: string; status: number }
  | { k: "offline" }
  | { k: "error" };

/** The server decides everything (access, stream limit, quality cap); this screen only plays what it is given. */
export default function Watch() {
  const { ready, session } = useAuth();
  if (!ready) return <Loading />;
  if (!session) return <Redirect href="/sign-in" />;
  return <WatchSigned />;
}

function WatchSigned() {
  const { slug, episodeId, music, audio } = useLocalSearchParams<{
    slug: string;
    episodeId?: string;
    music?: string;
    audio?: string;
  }>();
  const router = useRouter();
  const music_ = useMusic();
  // Only one thing plays at a time: opening a video pauses the music queue.
  useEffect(() => music_?.pause(), [music_]);
  const [phase, setPhase] = useState<Phase>({ k: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setPhase({ k: "loading" });
    api<Started>("/api/playback/session", {
      slug,
      episodeId: episodeId ?? null,
      audioOnly: audio === "1",
    }).then(
      (data) => alive && setPhase({ k: "ready", data }),
      (e: unknown) => {
        if (!alive) return;
        if (e instanceof ApiError) setPhase({ k: "denied", code: e.code, status: e.status });
        else setPhase(e instanceof TypeError ? { k: "offline" } : { k: "error" });
      },
    );
    return () => {
      alive = false;
    };
  }, [slug, episodeId, audio, attempt]);

  if (phase.k === "loading") return <Loading />;
  if (phase.k === "offline")
    return (
      <Message
        title={t("offlineTitle")}
        body={t("offlineBody")}
        action={t("retry")}
        onAction={() => setAttempt((n) => n + 1)}
      />
    );
  if (phase.k === "error")
    return (
      <Message
        title={t("errorTitle")}
        body={t("errorBody")}
        action={t("retry")}
        onAction={() => setAttempt((n) => n + 1)}
      />
    );
  if (phase.k === "denied")
    return <Denied code={phase.code} status={phase.status} onBack={() => router.back()} />;
  return <Player data={phase.data} music={music === "1"} onClose={() => router.back()} />;
}

function Denied({ code, status, onBack }: { code: string; status: number; onBack: () => void }) {
  const { profile } = useAuth();
  const key =
    status === 401
      ? "deniedSignIn"
      : status === 402
        ? "deniedPlan"
        : code === "DRM_UNAVAILABLE"
          ? "deniedDrm"
          : code === "STREAM_LIMIT_REACHED"
            ? "deniedStreams"
            : code === "TERRITORY_BLOCKED"
              ? "deniedTerritory"
              : "deniedGeneric";
  return (
    <Message
      title={t(key)}
      body={
        status === 402
          ? STORE_BUILD
            ? t("deniedPlanStoreBody")
            : t("deniedPlanBody")
          : profile
            ? undefined
            : undefined
      }
      action={t("back")}
      onAction={onBack}
    />
  );
}

/** Background audio and lock-screen controls are only for music videos (SPEC 9.x: eligible music). */
function Player({ data, music, onClose }: { data: Started; music: boolean; onClose: () => void }) {
  // Protected (DRM) streams are never handed to a receiver we do not control.
  const canCast = !data.drm || data.drm.testMode;
  const player = useVideoPlayer(
    { uri: absolute(data.manifestUrl), ...drmSource(data.drm) },
    (p) => {
      p.staysActiveInBackground = music;
      p.showNowPlayingNotification = true;
      p.timeUpdateEventInterval = 1;
      p.currentTime = data.resumeAt;
      p.play();
    },
  );
  const [failed, setFailed] = useState(false);
  const castClient = useRemoteMediaClient();
  useEffect(() => {
    if (!castClient || !canCast) return;
    void castClient
      .loadMedia({
        mediaInfo: { contentUrl: absolute(data.manifestUrl), contentType: "application/x-mpegurl" },
        startTime: Math.max(0, player.currentTime),
        autoplay: true,
      })
      .then(() => player.pause())
      .catch(() => undefined);
  }, [castClient, canCast, data.manifestUrl, player]);

  // Heartbeat every 20 s keeps the stream slot and saves progress; the final beat closes the session.
  useEffect(() => {
    const beat = (end: boolean) =>
      api("/api/playback/heartbeat", {
        sessionId: data.sessionId,
        positionS: Math.max(0, Math.floor(player.currentTime)),
        durationS: player.duration > 0 ? Math.floor(player.duration) : null,
        end,
      }).catch(() => undefined);
    const id = setInterval(() => void beat(false), 20_000);
    const sub = player.addListener("statusChange", ({ status }) => {
      if (status === "error") setFailed(true);
    });
    return () => {
      clearInterval(id);
      sub.remove();
      void beat(true);
    };
  }, [player, data.sessionId]);

  if (failed)
    return (
      <Message
        title={t("playbackError")}
        body={t("playbackErrorBody")}
        action={t("back")}
        onAction={onClose}
      />
    );
  return (
    <View style={{ flex: 1, backgroundColor: "#000" }}>
      <VideoView
        player={player}
        style={{ flex: 1 }}
        allowsPictureInPicture
        startsPictureInPictureAutomatically
        nativeControls
        contentFit="contain"
      />
      <AudioPicker player={player} />
      <SubtitlePicker player={player} subtitles={data.subtitles ?? []} />
      {data.testMode ? (
        <Text
          style={{
            position: "absolute",
            insetBlockStart: 8,
            insetInlineStart: 8,
            color: "#FDE68A",
            backgroundColor: "#000A",
            padding: 4,
          }}
          accessibilityRole="text"
        >
          {t("testMode")}
        </Text>
      ) : null}
      {canCast ? (
        <View
          style={{
            position: "absolute",
            insetBlockStart: 8,
            insetInlineEnd: 120,
            flexDirection: "row",
            gap: 8,
          }}
        >
          <CastButton
            style={{ width: 44, height: 44, tintColor: "#FFFFFF" }}
            accessibilityLabel={t("cast")}
          />
          {Platform.OS === "ios" ? (
            <VideoAirPlayButton style={{ width: 44, height: 44 }} tint="#FFFFFF" />
          ) : null}
        </View>
      ) : null}
      <Button
        label={t("back")}
        kind="ghost"
        onPress={onClose}
        style={{ position: "absolute", insetBlockStart: 8, insetInlineEnd: 8 }}
      />
    </View>
  );
}
