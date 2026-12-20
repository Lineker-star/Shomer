"use client";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useState } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  ContentRail,
  DataSaverToggle,
  DataTable,
  DownloadItem,
  Dialog,
  EmptyState,
  EpisodeList,
  ErrorState,
  FilterDrawer,
  HeroBanner,
  LoadingState,
  MusicMiniPlayer,
  OfflineBanner,
  PinPad,
  PlanCard,
  PlayerShell,
  ProfilePicker,
  SearchBox,
  SelectField,
  Skeleton,
  StatCard,
  TestModeBadge,
  TextField,
  TitleCard,
  ToastProvider,
  UploadQueue,
  useToast,
  type SortState,
} from "@shomer/ui";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { LogoMark, Wordmark } from "@/components/Logo";

interface Row {
  id: string;
  title: string;
  status: string;
}

function ToastButton({ label, text }: { label: string; text: string }) {
  const toast = useToast();
  return (
    <Button variant="secondary" onClick={() => toast(text)}>
      {label}
    </Button>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-4">
      <h2 className="border-b border-border pb-2 text-fluid-lg font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export function Gallery() {
  const locale = useLocale();
  const t = useTranslations();
  const [dialog, setDialog] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [dataSaver, setDataSaver] = useState(false);
  const [sort, setSort] = useState<SortState>({ key: "title", dir: "asc" });
  const [query, setQuery] = useState("");
  const [retried, setRetried] = useState(0);

  const sample = t("Gallery.sampleTitle");
  const titles = [sample, `${sample} II`, `${sample} III`];
  const suggestions = query
    ? titles.filter((x) => x.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale)))
    : [];
  const onQuery = useCallback((q: string) => setQuery(q), []);

  const rows: Row[] = [
    { id: "1", title: sample, status: t("Transfer.ready") },
    { id: "2", title: `${sample} II`, status: t("Transfer.processing") },
    { id: "3", title: `${sample} III`, status: t("Transfer.failed") },
  ];
  const sorted = [...rows].sort((a, b) => {
    const k = (sort?.key ?? "title") as keyof Row;
    const r = a[k].localeCompare(b[k], locale);
    return sort?.dir === "desc" ? -r : r;
  });

  const card = (variant: "film" | "series" | "episode" | "music" | "kids", i: number) => (
    <TitleCard
      key={`${variant}-${i}`}
      variant={variant}
      title={`${sample} ${i}`}
      subtitle={t("Gallery.sampleTagline")}
      badges={
        <>
          {i === 1 ? <Badge tone="primary">{t("Badges.new")}</Badge> : null}
          {variant === "kids" ? <Badge tone="kids">{t("Badges.kids")}</Badge> : null}
          {i === 3 ? <Badge tone="success">{t("Badges.free")}</Badge> : null}
        </>
      }
      progress={i === 2 ? 45 : undefined}
      progressLabel={t("Badges.continue")}
      lockedLabel={i === 4 ? t("Badges.comingSoon") : undefined}
    />
  );

  const slides = [1, 2].map((n) => ({
    id: String(n),
    title: `${sample}${n === 2 ? " II" : ""}`,
    tagline: t("Gallery.sampleTagline"),
    badge: <Badge tone="primary">{t("Badges.featured")}</Badge>,
    actions: (
      <Button disabled reason={t("Common.requiresConfiguration")}>
        {t("Common.play")}
      </Button>
    ),
  }));

  return (
    <ToastProvider dismissLabel={t("Common.close")}>
      <main className="mx-auto grid max-w-6xl gap-12 px-4 py-8 sm:px-6">
        <header className="grid gap-4">
          <div className="flex items-center gap-3">
            <LogoMark size={40} title={t("Brand.logoLabel")} />
            <Wordmark className="text-fluid-base" />
            <TestModeBadge label={t("Common.testMode")} />
          </div>
          <h1 className="text-fluid-xl font-semibold">{t("Gallery.title")}</h1>
          <p className="max-w-prose text-text-2">{t("Gallery.intro")}</p>
          <LanguageSwitcher />
        </header>

        <Section title={t("Gallery.sectionButtons")}>
          <div className="flex flex-wrap items-center gap-3">
            <Button>{t("Common.play")}</Button>
            <Button variant="secondary">{t("Common.download")}</Button>
            <Button variant="ghost">{t("Common.seeAll")}</Button>
            <Button variant="danger">{t("Common.cancel")}</Button>
            <Button loading>{t("Common.loading")}</Button>
            <Button disabled reason={t("Common.requiresConfiguration")}>
              {t("Common.resume")}
            </Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone="primary">{t("Badges.new")}</Badge>
            <Badge tone="primary">{t("Badges.featured")}</Badge>
            <Badge>{t("Badges.continue")}</Badge>
            <Badge>{t("Badges.comingSoon")}</Badge>
            <Badge tone="kids">{t("Badges.kids")}</Badge>
            <Badge tone="success">{t("Badges.free")}</Badge>
            <Badge>{t("Badges.downloadable")}</Badge>
          </div>
          <DataSaverToggle
            label={t("Player.dataSaver")}
            usageLabel={t("Player.dataUse", { mb: dataSaver ? 300 : 900 })}
            checked={dataSaver}
            onChange={setDataSaver}
          />
        </Section>

        <Section title={t("Gallery.sectionCards")}>
          <HeroBanner
            slides={slides}
            label={t("Badges.featured")}
            pauseLabel={t("Common.pause")}
            playLabel={t("Common.play")}
            prevLabel={t("Common.previous")}
            nextLabel={t("Common.next")}
          />
          <ContentRail
            title={t("Nav.films")}
            prevLabel={t("Common.previous")}
            nextLabel={t("Common.next")}
            scrollLabel={t("Nav.films")}
            items={[1, 2, 3, 4, 5, 6].map((i) => card("film", i))}
          />
          <ContentRail
            title={t("Nav.kids")}
            prevLabel={t("Common.previous")}
            nextLabel={t("Common.next")}
            scrollLabel={t("Nav.kids")}
            items={[1, 2, 3].map((i) => card("kids", i))}
          />
          <ContentRail
            title={t("Nav.music")}
            prevLabel={t("Common.previous")}
            nextLabel={t("Common.next")}
            scrollLabel={t("Nav.music")}
            items={[1, 2, 3].map((i) => card("music", i))}
          />
          <div className="grid gap-6 lg:grid-cols-2">
            <EpisodeList
              label={t("Nav.series")}
              episodes={[1, 2, 3].map((n) => ({
                id: String(n),
                number: n,
                title: t("Gallery.episode", { n }),
                durationLabel: new Intl.NumberFormat(locale, {
                  style: "unit",
                  unit: "minute",
                }).format(25 + n),
                progress: n === 1 ? 100 : n === 2 ? 40 : undefined,
                progressLabel: t("Badges.continue"),
                current: n === 2,
              }))}
            />
            <div className="grid gap-4">
              <PlayerShell
                title={sample}
                labels={{
                  region: t("Player.label"),
                  subtitles: t("Player.subtitles"),
                  quality: t("Player.quality"),
                  fullscreen: t("Player.fullscreen"),
                  play: t("Common.play"),
                  disabledReason: t("Player.playbackLater"),
                }}
              />
              <MusicMiniPlayer
                title={sample}
                artist={t("Gallery.sampleTagline")}
                playing={playing}
                progress={35}
                onToggle={() => setPlaying((p) => !p)}
                labels={{
                  region: t("Gallery.nowPlaying"),
                  play: t("Common.play"),
                  pause: t("Common.pause"),
                  previous: t("Common.previous"),
                  next: t("Common.next"),
                  progress: t("Badges.continue"),
                  disabledReason: t("Player.playbackLater"),
                }}
              />
            </div>
          </div>
        </Section>

        <Section title={t("Gallery.sectionFeedback")}>
          <LoadingState label={t("Common.loading")} />
          <Skeleton className="h-8 w-48" />
          <EmptyState title={t("Common.emptyTitle")} body={t("Common.emptyBody")} />
          <ErrorState
            title={t("Common.errorTitle")}
            body={retried > 0 ? `${t("Common.errorBody")} (${retried})` : t("Common.errorBody")}
            retryLabel={t("Common.retry")}
            onRetry={() => setRetried((n) => n + 1)}
          />
          <OfflineBanner title={t("Common.offline")} hint={t("Common.offlineHint")} forceVisible />
        </Section>

        <Section title={t("Gallery.sectionOverlays")}>
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setDialog(true)}>
              {t("Gallery.openDialog")}
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(true)}>
              {t("Common.confirm")}
            </Button>
            <Button variant="secondary" onClick={() => setDrawer(true)}>
              {t("Gallery.openFilters")}
            </Button>
            <ToastButton label={t("Gallery.showToast")} text={t("Gallery.toastText")} />
          </div>
          <Dialog
            open={dialog}
            onClose={() => setDialog(false)}
            title={t("Gallery.dialogTitle")}
            closeLabel={t("Common.close")}
          >
            <p>{t("Gallery.dialogBody")}</p>
          </Dialog>
          <ConfirmDialog
            open={confirm}
            danger
            title={t("Gallery.dialogTitle")}
            body={t("Gallery.dialogBody")}
            confirmLabel={t("Common.confirm")}
            cancelLabel={t("Common.cancel")}
            onConfirm={() => setConfirm(false)}
            onCancel={() => setConfirm(false)}
          />
          <FilterDrawer
            open={drawer}
            onClose={() => setDrawer(false)}
            title={t("Common.filters")}
            closeLabel={t("Common.close")}
            applyLabel={t("Common.apply")}
            clearLabel={t("Common.clear")}
            onApply={() => setDrawer(false)}
            onClear={() => setDrawer(false)}
          >
            <SelectField
              id="filter-region"
              label={t("Gallery.filterRegion")}
              options={[
                { value: "all", label: t("Gallery.statusAll") },
                { value: "af", label: "Africa" },
                { value: "eu", label: "Europe" },
              ]}
            />
          </FilterDrawer>
        </Section>

        <Section title={t("Gallery.sectionAccount")}>
          <ProfilePicker
            label={t("Nav.profile")}
            kidsLabel={t("Badges.kids")}
            profiles={[
              { id: "1", name: t("Gallery.profileName", { n: 1 }) },
              { id: "2", name: t("Gallery.profileName", { n: 2 }) },
              { id: "3", name: t("Badges.kids"), isKids: true },
            ]}
          />
          <PinPad
            labels={{
              title: t("Pin.title"),
              digit: (n) => t("Pin.digit", { n }),
              delete: t("Pin.delete"),
              submit: t("Pin.submit"),
            }}
          />
          <div className="grid gap-4 md:grid-cols-3">
            {(
              [
                ["Free", 0, "XAF", 1, 1, 0],
                ["Standard", 2000, "XAF", 2, 1, 5],
                ["Family", 699, "EUR", 5, 3, 20],
              ] as const
            ).map(([name, price, currency, profiles, streams, downloads]) => (
              <PlanCard
                key={name}
                name={name}
                priceMinor={price}
                currency={currency}
                locale={locale}
                perMonthLabel={(p) => t("Plan.perMonth", { price: p })}
                features={[
                  t("Plan.profiles", { count: profiles }),
                  t("Plan.streams", { count: streams }),
                  t("Plan.downloads", { count: downloads }),
                ]}
                current={name === "Free"}
                currentLabel={t("Plan.current")}
                ctaLabel={t("Plan.choose")}
                disabledReason={t("Common.requiresConfiguration")}
              />
            ))}
          </div>
          <DownloadItem
            title={sample}
            statusLabel={t("Transfer.downloading")}
            progress={62}
            progressLabel={t("Transfer.downloading")}
            detail="480p"
            actions={<Button variant="secondary">{t("Common.pause")}</Button>}
          />
        </Section>

        <Section title={t("Gallery.sectionAdmin")}>
          <div className="max-w-md">
            <SearchBox
              label={t("Common.search")}
              placeholder={t("Common.searchPlaceholder")}
              suggestions={suggestions}
              onQueryChange={onQuery}
              noResultsLabel={(q) => t("Common.noResults", { query: q })}
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard
              label={t("Gallery.statTitles")}
              value={new Intl.NumberFormat(locale).format(18)}
            />
            <StatCard
              label={t("Gallery.statJobs")}
              value={new Intl.NumberFormat(locale).format(2)}
            />
            <StatCard label={t("Gallery.statusLabel")} value={t("Transfer.ready")} />
          </div>
          <DataTable<Row>
            caption={t("Gallery.statTitles")}
            columns={[
              { key: "title", header: t("Gallery.columnTitle"), sortable: true },
              { key: "status", header: t("Gallery.columnStatus"), sortable: true },
            ]}
            rows={sorted}
            sort={sort}
            onSort={(key) =>
              setSort((s) => ({ key, dir: s?.key === key && s.dir === "asc" ? "desc" : "asc" }))
            }
            emptyLabel={t("Table.noRows")}
            sortLabel={(h) => `${t("Common.search")}: ${h}`}
          />
          <div className="grid max-w-md gap-4">
            <TextField id="display-name" label={t("Gallery.newsletterLabel")} defaultValue="" />
            <TextField
              id="display-name-error"
              label={t("Gallery.newsletterLabel")}
              error={t("Common.errorBody")}
              defaultValue=""
            />
          </div>
          <UploadQueue
            label={t("Transfer.uploading")}
            items={[
              {
                id: "1",
                name: "master-film.mp4",
                statusLabel: t("Transfer.uploading"),
                progress: 72,
              },
              { id: "2", name: "trailer.mp4", statusLabel: t("Transfer.queued"), progress: 0 },
              { id: "3", name: "episode-01.mov", statusLabel: t("Transfer.ready"), progress: 100 },
            ]}
          />
        </Section>
      </main>
    </ToastProvider>
  );
}
