import { useAuth } from "../lib/auth";
import { listMyList } from "../lib/catalog";
import { t } from "../lib/i18n";
import { Rail } from "./Rail";
import { useCatalog } from "./useCatalog";

export function MyListRail() {
  const { profile } = useAuth();
  const { state } = useCatalog(
    (v) => (profile ? listMyList(profile.id, v) : Promise.resolve([])),
    [],
  );
  if (state.status !== "ready") return null;
  return <Rail title={t("myList")} items={state.data} />;
}
