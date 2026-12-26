import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, FlatList, Switch, Text, View } from "react-native";
import { Button, Loading, Message, s } from "../../src/components/ui";
import { useAuth } from "../../src/lib/auth";
import {
  getWifiOnly,
  pauseDownload,
  removeDownload,
  resumeDownload,
  setWifiOnly,
  stateOf,
  useDownloads,
  type DownloadItem,
} from "../../src/lib/downloads";
import { t } from "../../src/lib/i18n";
import { c } from "../../src/lib/theme";

const mb = (n: number) => `${(n / 1_048_576).toFixed(1)} MB`;

function statusText(i: DownloadItem): string {
  if (i.status === "scheduled") return t("scheduledTonight");
  if (i.status === "downloading") return `${t("downloading")} ${Math.round(i.progress * 100)}%`;
  if (i.status === "paused") return `${t("paused")} ${Math.round(i.progress * 100)}%`;
  if (i.status === "failed") return t("downloadFailed");
  const st = stateOf(i);
  if (st === "expired") return t("licenceExpired");
  if (st === "needs_sync") return t("needsSync");
  return t("expiresOn", { date: new Date(i.expiresAt).toLocaleDateString() });
}

export default function Downloads() {
  const { ready: authReady, session } = useAuth();
  const router = useRouter();
  if (!authReady) return <Loading />;
  if (!session)
    return (
      <Message
        title={t("signInToDownloadsTitle")}
        body={t("signInToDownloadsBody")}
        action={t("signIn")}
        onAction={() => router.push("/sign-in")}
      />
    );
  return <DownloadsSigned />;
}

function DownloadsSigned() {
  const { items, ready } = useDownloads();
  const router = useRouter();
  const [wifi, setWifi] = useState(true);
  useEffect(() => {
    void getWifiOnly().then(setWifi);
  }, []);
  const used = items.reduce((n, i) => n + i.sizeBytes, 0);
  return (
    <View style={s.screen}>
      <View style={[s.pad, { gap: 8 }]}>
        <View
          style={{
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
            minHeight: 48,
          }}
        >
          <Text style={s.text}>{t("wifiOnly")}</Text>
          <Switch
            value={wifi}
            onValueChange={(v) => {
              setWifi(v);
              void setWifiOnly(v);
            }}
            accessibilityLabel={t("wifiOnly")}
          />
        </View>
        <Text style={s.muted}>{t("storageUsed", { size: mb(used) })}</Text>
        <Text style={s.muted}>{t("downloadsNotDrm")}</Text>
        {items.length > 1 ? (
          <Button
            label={t("deleteAll")}
            kind="ghost"
            onPress={() =>
              Alert.alert(t("deleteAllConfirm"), undefined, [
                { text: t("notNow"), style: "cancel" },
                {
                  text: t("delete"),
                  style: "destructive",
                  onPress: () => items.forEach((i) => void removeDownload(i.licenceId)),
                },
              ])
            }
          />
        ) : null}
      </View>
      {ready && items.length === 0 ? (
        <Message title={t("noDownloads")} body={t("noDownloadsBody")} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(i) => i.licenceId}
          contentContainerStyle={s.pad}
          renderItem={({ item }) => (
            <View
              style={{
                padding: 12,
                marginBlockEnd: 12,
                borderRadius: 12,
                backgroundColor: c.surface,
                gap: 6,
              }}
            >
              <Text style={s.text}>{item.title}</Text>
              {item.subtitle ? <Text style={s.muted}>{item.subtitle}</Text> : null}
              {item.status === "downloading" || item.status === "paused" ? (
                <View
                  style={{
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: c.surface2,
                    overflow: "hidden",
                  }}
                >
                  <View
                    style={{
                      height: 6,
                      width: `${Math.round(item.progress * 100)}%`,
                      backgroundColor: c.primary,
                    }}
                  />
                </View>
              ) : null}
              <Text style={s.muted}>
                {statusText(item)}
                {item.sizeBytes ? ` · ${mb(item.sizeBytes)}` : ""}
              </Text>
              <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
                {item.status === "done" && stateOf(item) === "playable" ? (
                  <Button
                    label={t("play")}
                    onPress={() =>
                      router.push({ pathname: "/offline/[id]", params: { id: item.licenceId } })
                    }
                  />
                ) : null}
                {item.status === "downloading" ? (
                  <Button
                    label={t("pause")}
                    kind="ghost"
                    onPress={() => void pauseDownload(item.licenceId)}
                  />
                ) : null}
                {item.status === "paused" || item.status === "failed" ? (
                  <Button
                    label={item.status === "paused" ? t("resume") : t("retry")}
                    kind="ghost"
                    onPress={() => void resumeDownload(item.licenceId)}
                  />
                ) : null}
                <Button
                  label={item.status === "downloading" ? t("cancel") : t("delete")}
                  kind="ghost"
                  onPress={() => void removeDownload(item.licenceId)}
                />
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}
