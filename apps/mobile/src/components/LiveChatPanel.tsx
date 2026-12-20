import { useEffect, useRef, useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { api, ApiError } from "../lib/api";
import { t } from "../lib/i18n";
import { c } from "../lib/theme";

interface Msg {
  id: string;
  name: string;
  body: string;
  at: string;
  mine: boolean;
}

/** Live chat. Hidden when the event has chat off; the server decides who may read or write. */
export function LiveChatPanel({ slug }: { slug: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [off, setOff] = useState(false);
  const [status, setStatus] = useState<"ok" | "offline" | "waiting">("waiting");
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = useRef<string | null>(null);

  useEffect(() => {
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const q = `/api/live/chat?slug=${encodeURIComponent(slug)}${last.current ? `&after=${encodeURIComponent(last.current)}` : ""}`;
        const r = await api<{ messages: Msg[] }>(q);
        if (stop) return;
        setStatus("ok");
        if (r.messages.length > 0) {
          last.current = r.messages[r.messages.length - 1]!.at;
          setMsgs((m) => {
            const seen = new Set(m.map((x) => x.id));
            return [...m, ...r.messages.filter((x) => !seen.has(x.id))].slice(-100);
          });
        }
      } catch (e) {
        if (stop) return;
        if (e instanceof ApiError && e.code === "CHAT_OFF") return setOff(true);
        setStatus(e instanceof ApiError && e.code === "NOT_WATCHING" ? "waiting" : "offline");
      }
      timer = setTimeout(() => void tick(), 4000);
    };
    void tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [slug]);

  if (off) return null;
  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/live/chat", { slug, text });
      setText("");
    } catch (e) {
      setError(
        e instanceof ApiError
          ? t(
              `chatErr_${["LINKS_NOT_ALLOWED", "CHAT_BANNED", "RATE_LIMITED"].includes(e.code) ? e.code : "generic"}`,
            )
          : t("offlineBody"),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={{ height: 240, backgroundColor: c.surface, padding: 8, gap: 6 }}
    >
      <Text style={{ color: c.text, fontWeight: "600" }}>{t("liveChat")}</Text>
      {status === "offline" ? <Text style={{ color: c.danger }}>{t("chatOffline")}</Text> : null}
      <FlatList
        data={msgs}
        keyExtractor={(m) => m.id}
        ListEmptyComponent={<Text style={{ color: c.muted }}>{t("chatEmpty")}</Text>}
        renderItem={({ item }) => (
          <Text style={{ color: c.text2 }}>
            <Text style={{ color: item.mine ? c.primary : c.text, fontWeight: "600" }}>
              {item.mine ? t("chatYou") : item.name}
            </Text>
            : {item.body}
          </Text>
        )}
      />
      {error ? (
        <Text accessibilityRole="alert" style={{ color: c.danger }}>
          {error}
        </Text>
      ) : null}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TextInput
          style={{
            flex: 1,
            minHeight: 44,
            borderRadius: 8,
            borderWidth: 1,
            borderColor: c.border,
            color: c.text,
            paddingHorizontal: 10,
          }}
          value={text}
          onChangeText={setText}
          maxLength={300}
          placeholder={t("chatPlaceholder")}
          placeholderTextColor={c.muted}
          accessibilityLabel={t("chatPlaceholder")}
          onSubmitEditing={() => void send()}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("chatSend")}
          disabled={busy || !text.trim()}
          onPress={() => void send()}
          style={{
            minHeight: 44,
            minWidth: 64,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 8,
            backgroundColor: c.primary,
            opacity: busy || !text.trim() ? 0.5 : 1,
          }}
        >
          <Text style={{ color: c.bg, fontWeight: "700" }}>{t("chatSend")}</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}
