import { getTranslations } from "next-intl/server";
import { LOCALES } from "@shomer/i18n";
import { saveProfileAction } from "@/lib/actions/profiles";
import type { ViewerProfile } from "@/lib/session";
import { AVATAR_IDS, Avatar } from "./Avatar";
import { Field, inputClass, SubmitButton } from "./forms";

const AGES = ["all", "7", "10", "13", "16"] as const;

export async function ProfileForm({
  locale,
  profile,
  needsNewPin,
  isEdit,
}: {
  locale: string;
  profile?: ViewerProfile;
  /** True when the account has no parental PIN yet (first kids profile creates it). */
  needsNewPin: boolean;
  isEdit: boolean;
}) {
  const t = await getTranslations({ locale });
  const checked = (v: boolean | undefined, dflt: boolean) => v ?? dflt;
  return (
    <form action={saveProfileAction} className="grid gap-5">
      <input type="hidden" name="locale" value={locale} />
      {profile ? <input type="hidden" name="id" value={profile.id} /> : null}

      <Field id="name" label={t("Profiles.name")}>
        <input
          id="name"
          name="name"
          required
          maxLength={40}
          defaultValue={profile?.name}
          className={inputClass}
        />
      </Field>

      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{t("Profiles.avatar")}</legend>
        <div className="flex flex-wrap gap-3">
          {AVATAR_IDS.map((a) => (
            <label key={a} className="flex cursor-pointer flex-col items-center gap-1 text-xs">
              <input
                type="radio"
                name="avatar"
                value={a}
                defaultChecked={(profile?.avatar ?? AVATAR_IDS[0]) === a}
                className="peer sr-only"
              />
              <span className="rounded-full p-1 peer-checked:outline-2 peer-checked:outline-offset-2 peer-checked:outline-primary peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary">
                <Avatar avatar={a} name={t(`Profiles.avatarOptions.${a}`)} size={48} />
              </span>
              <span className="text-text-2">{t(`Profiles.avatarOptions.${a}`)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <label className="flex min-h-11 items-start gap-3">
        <input
          type="checkbox"
          name="isKids"
          defaultChecked={profile?.isKids}
          className="mt-1 size-5"
        />
        <span>
          <span className="font-medium">{t("Profiles.kidsProfile")}</span>
          <span className="block text-sm text-text-2">{t("Profiles.kidsHelp")}</span>
        </span>
      </label>

      <label className="flex min-h-11 items-start gap-3">
        <input type="checkbox" name="guardian" className="mt-1 size-5" />
        <span className="text-sm">{t("Profiles.guardian")}</span>
      </label>

      {needsNewPin ? (
        <Field id="newPin" label={t("Profiles.pinCreate")} hint={t("Profiles.pinHelp")}>
          <input
            id="newPin"
            name="newPin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="\d{4,6}"
            minLength={4}
            maxLength={6}
            aria-describedby="newPin-hint"
            className={inputClass}
          />
        </Field>
      ) : null}

      {isEdit && profile?.isKids ? (
        <Field id="pin" label={t("Profiles.unlockTitle")} hint={t("Profiles.unlockBody")}>
          <input
            id="pin"
            name="pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            pattern="\d{4,6}"
            maxLength={6}
            aria-describedby="pin-hint"
            className={inputClass}
          />
        </Field>
      ) : null}

      <Field id="maxAge" label={t("Profiles.ageLimit")}>
        <select
          id="maxAge"
          name="maxAge"
          defaultValue={profile?.maxAgeRating ?? "16"}
          className={inputClass}
        >
          {AGES.map((a) => (
            <option key={a} value={a}>
              {a === "all" ? t("Title.ageAll") : t("Title.age", { rating: a })}
            </option>
          ))}
        </select>
      </Field>

      <Field id="uiLocale" label={t("Profiles.language")}>
        <select
          id="uiLocale"
          name="uiLocale"
          defaultValue={profile?.uiLocale ?? locale}
          className={inputClass}
        >
          {LOCALES.map((l) => (
            <option key={l.code} value={l.code} lang={l.code}>
              {l.nativeName}
            </option>
          ))}
        </select>
      </Field>

      {(["audio", "subtitles"] as const).map((k) => (
        <Field key={k} id={k} label={t(`Profiles.${k}`)}>
          <select
            id={k}
            name={k}
            defaultValue={(k === "audio" ? profile?.audioLocale : profile?.subtitleLocale) ?? ""}
            className={inputClass}
          >
            <option value="">{t("Profiles.noPreference")}</option>
            {LOCALES.map((l) => (
              <option key={l.code} value={l.code} lang={l.code}>
                {l.nativeName}
              </option>
            ))}
          </select>
        </Field>
      ))}

      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="autoplay"
          defaultChecked={checked(profile?.autoplay, true)}
          className="size-5"
        />
        <span>{t("Profiles.autoplay")}</span>
      </label>
      <label className="flex min-h-11 items-center gap-3">
        <input
          type="checkbox"
          name="dataSaver"
          defaultChecked={checked(profile?.dataSaver, false)}
          className="size-5"
        />
        <span>{t("Profiles.dataSaver")}</span>
      </label>

      <Field id="dailyLimit" label={t("Profiles.dailyLimit")} hint={t("Profiles.dailyLimitHint")}>
        <select
          id="dailyLimit"
          name="dailyLimit"
          defaultValue={profile?.dailyLimitMin ? String(profile.dailyLimitMin) : ""}
          className={inputClass}
        >
          <option value="">{t("Profiles.noLimit")}</option>
          {[30, 60, 90, 120, 180].map((m) => (
            <option key={m} value={m}>
              {t("Profiles.minutesPerDay", { n: m })}
            </option>
          ))}
        </select>
      </Field>

      <div>
        <SubmitButton>{isEdit ? t("Profiles.save") : t("Profiles.create")}</SubmitButton>
      </div>
    </form>
  );
}
