import { useRouter } from "expo-router";
import { FlatList } from "react-native";
import type { Card } from "../lib/catalog";
import { Poster, Section } from "./ui";

export function Rail({ title, items }: { title: string; items: Card[] }) {
  const router = useRouter();
  if (items.length === 0) return null;
  return (
    <Section title={title}>
      <FlatList
        horizontal
        showsHorizontalScrollIndicator={false}
        data={items}
        keyExtractor={(i) => i.slug}
        renderItem={({ item }) => (
          <Poster
            card={item}
            onPress={() => router.push({ pathname: "/title/[slug]", params: { slug: item.slug } })}
          />
        )}
      />
    </Section>
  );
}
