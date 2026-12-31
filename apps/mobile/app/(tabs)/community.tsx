import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { Button, Loading, Message, s } from "../../src/components/ui";
import { useAuth } from "../../src/lib/auth";
import {
  blockAuthor,
  createPost,
  deletePost,
  KINDS,
  listPosts,
  REPORT_REASONS,
  reportPost,
  setLiked,
  type Kind,
  type Post,
  type ReportReason,
} from "../../src/lib/community";
import { useSignInGate } from "../../src/lib/gate";
import { locale, t } from "../../src/lib/i18n";
import { c, space } from "../../src/lib/theme";

const ICON: Record<Kind, string> = {
  testimony: "✨",
  prayer: "🙏",
  recommendation: "🎬",
  question: "❓",
};

export default function Community() {
  const { session, profile } = useAuth();
  const router = useRouter();
  const gate = useSignInGate();
  const [kind, setKind] = useState<Kind | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [draft, setDraft] = useState("");
  const [draftKind, setDraftKind] = useState<Kind>("testimony");
  const [busy, setBusy] = useState(false);
  const [menuFor, setMenuFor] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPosts(await listPosts(kind, profile?.id ?? null));
      setFailed(false);
    } catch {
      setFailed(true);
    } finally {
      setRefreshing(false);
    }
  }, [kind, profile?.id]);
  useEffect(() => {
    void load();
  }, [load]);

  async function submit() {
    if (!gate(t("signInToPost")) || !session || !profile) return;
    if (profile.isKids) return;
    setBusy(true);
    const err = await createPost({
      kind: draftKind,
      body: draft,
      profileId: profile.id,
      accountId: session.user.id,
    });
    setBusy(false);
    if (err)
      return Alert.alert(
        t(err === "LINKS" ? "postLinks" : err === "RATE" ? "postRate" : "postFailed"),
      );
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setDraft("");
    await load();
  }

  async function like(p: Post) {
    if (!gate(t("signInToPost")) || !profile) return;
    void Haptics.selectionAsync();
    setPosts((cur) =>
      cur
        ? cur.map((x) =>
            x.id === p.id ? { ...x, liked: !x.liked, likes: x.likes + (x.liked ? -1 : 1) } : x,
          )
        : cur,
    );
    await setLiked(p.id, profile.id, !p.liked).catch(() => undefined);
  }

  async function report(p: Post, reason: ReportReason) {
    setMenuFor(null);
    Alert.alert(t((await reportPost(p.id, reason)) ? "safetyReported" : "safetyError"));
  }

  function block(p: Post) {
    Alert.alert(t("safetyBlock"), t("safetyBlockHint"), [
      { text: t("cancel"), style: "cancel" },
      {
        text: t("safetyBlock"),
        style: "destructive",
        onPress: () =>
          void blockAuthor(p.id).then((ok) => {
            setMenuFor(null);
            Alert.alert(t(ok ? "safetyBlocked" : "safetyError"));
            return ok ? load() : undefined;
          }),
      },
    ]);
  }

  if (profile?.isKids) return <Message title={t("communityKids")} />;
  if (posts === null && !failed) return <Loading />;
  const fmt = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  return (
    <KeyboardAvoidingView
      style={s.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={90}
    >
      <FlatList
        data={posts ?? []}
        keyExtractor={(p) => p.id}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor={c.primary}
            colors={[c.primary]}
            onRefresh={() => {
              setRefreshing(true);
              void load();
            }}
          />
        }
        contentContainerStyle={{ padding: space.lg, gap: space.md, flexGrow: 1 }}
        ListHeaderComponent={
          <View style={{ gap: space.md, marginBlockEnd: space.sm }}>
            <Text style={s.h1}>{t("community")}</Text>
            <Text style={[s.muted, { textAlign: "left" }]}>{t("communityIntro")}</Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
            >
              {[null, ...KINDS].map((k) => (
                <Pressable
                  key={k ?? "all"}
                  accessibilityRole="button"
                  accessibilityState={{ selected: kind === k }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setPosts(null);
                    setKind(k);
                  }}
                  style={{
                    minHeight: 40,
                    paddingHorizontal: 16,
                    borderRadius: 20,
                    justifyContent: "center",
                    backgroundColor: kind === k ? c.primary : c.surface2,
                  }}
                >
                  <Text style={{ color: kind === k ? "#fff" : c.text2, fontWeight: "600" }}>
                    {k ? `${ICON[k]} ${t(`kind_${k}`)}` : t("kind_all")}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
            <View
              style={{
                gap: 8,
                padding: space.md,
                borderRadius: 16,
                backgroundColor: c.surface,
                borderWidth: 1,
                borderColor: c.border,
              }}
            >
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ gap: 8 }}
              >
                {KINDS.map((k) => (
                  <Pressable
                    key={k}
                    onPress={() => setDraftKind(k)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: draftKind === k }}
                    style={{
                      paddingHorizontal: 12,
                      minHeight: 36,
                      justifyContent: "center",
                      borderRadius: 18,
                      backgroundColor: draftKind === k ? c.primary : c.surface2,
                    }}
                  >
                    <Text style={{ color: draftKind === k ? "#fff" : c.text2 }}>
                      {ICON[k]} {t(`kind_${k}`)}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
              <TextInput
                style={[s.input, { minHeight: 80, textAlignVertical: "top", paddingTop: 12 }]}
                value={draft}
                onChangeText={setDraft}
                placeholder={t("composePlaceholder")}
                placeholderTextColor={c.muted}
                accessibilityLabel={t("composePlaceholder")}
                multiline
                maxLength={600}
                onFocus={() => {
                  if (!session) gate(t("signInToPost"));
                }}
              />
              <Button
                label={busy ? "…" : t("post")}
                onPress={() => void submit()}
                disabled={busy || draft.trim().length === 0}
              />
            </View>
          </View>
        }
        ListEmptyComponent={
          failed ? (
            <Message
              title={t("errorTitle")}
              body={t("errorBody")}
              action={t("retry")}
              onAction={() => void load()}
            />
          ) : posts === null ? (
            <ActivityIndicator color={c.primary} />
          ) : (
            <Message title={t("communityEmpty")} />
          )
        }
        renderItem={({ item }) => (
          <View
            style={{
              gap: 8,
              padding: space.lg,
              borderRadius: 16,
              backgroundColor: c.surface,
              borderWidth: 1,
              borderColor: c.border,
            }}
          >
            <Text style={{ color: c.text, fontWeight: "700" }}>{item.name}</Text>
            <Text style={{ color: c.muted, fontSize: 12 }}>
              {ICON[item.kind]} {t(`kind_${item.kind}`)} · {fmt.format(new Date(item.createdAt))}
            </Text>
            <Text style={s.text}>{item.body}</Text>
            {item.titleSlug ? (
              <Pressable
                onPress={() =>
                  router.push({ pathname: "/title/[slug]", params: { slug: item.titleSlug! } })
                }
                style={{ minHeight: 44, justifyContent: "center" }}
              >
                <Text style={{ color: c.primary }}>🎬 {item.titleName}</Text>
              </Pressable>
            ) : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Pressable
                onPress={() => void like(item)}
                accessibilityRole="button"
                accessibilityState={{ selected: item.liked }}
                style={{
                  minHeight: 44,
                  paddingHorizontal: 16,
                  borderRadius: 22,
                  borderWidth: 1,
                  borderColor: item.liked ? c.primary : c.border,
                  backgroundColor: item.liked ? c.surface2 : "transparent",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Text>🙌</Text>
                <Text style={{ color: c.text }}>
                  {t(`like_${item.kind}`)} · {item.likes}
                </Text>
              </Pressable>
              {item.mine ? (
                <Pressable
                  onPress={() =>
                    Alert.alert(t("deletePost"), undefined, [
                      { text: t("notNow"), style: "cancel" },
                      {
                        text: t("delete"),
                        style: "destructive",
                        onPress: () => void deletePost(item.id).then(load),
                      },
                    ])
                  }
                  style={{
                    marginStart: "auto",
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: 8,
                  }}
                >
                  <Text style={{ color: c.danger }}>{t("delete")}</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => {
                    if (gate(t("signInToPost")))
                      setMenuFor((cur) => (cur === item.id ? null : item.id));
                  }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: menuFor === item.id }}
                  style={{
                    marginStart: "auto",
                    minHeight: 44,
                    justifyContent: "center",
                    paddingHorizontal: 8,
                  }}
                >
                  <Text style={{ color: c.muted }}>{t("safetyMenu")}</Text>
                </Pressable>
              )}
            </View>
            {menuFor === item.id ? (
              <View style={{ gap: 4, padding: 12, borderRadius: 12, backgroundColor: c.surface2 }}>
                <Text style={{ color: c.text2 }}>{t("safetyWhy")}</Text>
                {REPORT_REASONS.map((r) => (
                  <Pressable
                    key={r}
                    accessibilityRole="button"
                    onPress={() => void report(item, r)}
                    style={{ minHeight: 44, justifyContent: "center" }}
                  >
                    <Text style={{ color: c.text }}>{t(`reason_${r}`)}</Text>
                  </Pressable>
                ))}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => block(item)}
                  style={{ minHeight: 44, justifyContent: "center" }}
                >
                  <Text style={{ color: c.danger }}>{t("safetyBlock")}</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        )}
      />
    </KeyboardAvoidingView>
  );
}
