// Adds more FICTIONAL demo titles and generates ORIGINAL gradient artwork for every demo title and artist.
// Idempotent. Everything is flagged is_demo. Needs apps/web/.env.local (service role, never printed).
import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
const require = createRequire(new URL("../apps/web/package.json", import.meta.url));
process.loadEnvFile(new URL("../apps/web/.env.local", import.meta.url));
const { createClient } = require("@supabase/supabase-js");
const sharp = require("sharp");
const { encode } = require("blurhash");
const db = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: { persistSession: false },
  },
);
const ok = (r, what) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data;
};

// ------------------------------------------------------------------ extra fictional content
const ARTISTS = [
  ["demo-sunrise-gospel-choir", "choir", "Sunrise Gospel Choir (demo)", "GH"],
  ["demo-kora-and-light", "band", "Kora & Light (demo)", "SN"],
  ["demo-harbor-street-worship", "band", "Harbor Street Worship (demo)", "AU"],
  ["demo-voces-del-sur", "choir", "Voces del Sur (demo)", "MX"],
];
// [slug, type, original, locale, year, seconds, age, genres, themes, countries, en, enTag, enSyn, fr, frTag, frSyn, free, artist]
const TITLES = [
  [
    "demo-the-baobab-promise",
    "film",
    "The Baobab Promise",
    "en",
    2025,
    6000,
    "10",
    ["drama", "family"],
    ["hope", "family"],
    ["SN"],
    "The Baobab Promise",
    "Under an old tree, a village keeps its word",
    "A fictional drama about two families and a promise made under a baobab.",
    "La Promesse du baobab",
    "Sous un vieil arbre, un village tient parole",
    "Un drame fictif sur deux familles et une promesse faite sous un baobab.",
    false,
  ],
  [
    "demo-sunrise-over-accra",
    "film",
    "Sunrise Over Accra",
    "en",
    2025,
    5640,
    "all",
    ["family", "drama"],
    ["gratitude", "community"],
    ["GH"],
    "Sunrise Over Accra",
    "Every morning is a second chance",
    "A fictional family film about a market seller who starts each day with thanks.",
    "Lever de soleil sur Accra",
    "Chaque matin est une seconde chance",
    "Un film familial fictif : une vendeuse du marché commence chaque jour par un merci.",
    true,
  ],
  [
    "demo-the-fishermans-song",
    "film",
    "The Fisherman's Song",
    "en",
    2024,
    5520,
    "all",
    ["drama", "testimony"],
    ["faith", "courage"],
    ["KE"],
    "The Fisherman's Song",
    "A storm, a hymn, and a boat that came home",
    "A fictional testimony drama on Lake Victoria.",
    "Le Chant du pêcheur",
    "Une tempête, un cantique et une barque rentrée au port",
    "Un drame-témoignage fictif sur le lac Victoria.",
    false,
  ],
  [
    "demo-letters-from-lima",
    "film",
    "Cartas desde Lima",
    "es",
    2023,
    5760,
    "10",
    ["drama", "family"],
    ["forgiveness", "family"],
    ["PE"],
    "Letters from Lima",
    "Forty letters, one open door",
    "A fictional story of a daughter who writes home every week for a year.",
    "Lettres de Lima",
    "Quarante lettres, une porte ouverte",
    "Une histoire fictive : une fille écrit chaque semaine à sa famille pendant un an.",
    false,
  ],
  [
    "demo-the-last-bell-of-kyoto",
    "film",
    "The Last Bell of Kyoto",
    "en",
    2022,
    5280,
    "13",
    ["drama", "adventure"],
    ["courage", "hope"],
    ["JP"],
    "The Last Bell of Kyoto",
    "One bell, one night, one decision",
    "A fictional drama about a temple bell-keeper who finds a surprising faith.",
    "La Dernière Cloche de Kyoto",
    "Une cloche, une nuit, une décision",
    "Un drame fictif : un gardien de cloche découvre une foi inattendue.",
    false,
  ],
  [
    "demo-northern-lights-nativity",
    "film",
    "Northern Lights Nativity",
    "en",
    2024,
    4980,
    "all",
    ["family", "drama"],
    ["hope", "gratitude"],
    ["NO"],
    "Northern Lights Nativity",
    "A Christmas story under the aurora",
    "A fictional family film set in a small fjord village at Christmas.",
    "Nativité sous l'aurore",
    "Une histoire de Noël sous l'aurore boréale",
    "Un film familial fictif dans un petit village de fjord à Noël.",
    true,
  ],
  [
    "demo-walking-with-the-shepherds",
    "documentary",
    "Walking with the Shepherds",
    "en",
    2024,
    3300,
    "all",
    ["documentary", "teaching"],
    ["faith", "community"],
    ["ET"],
    "Walking with the Shepherds",
    "A year with the highland flocks",
    "A fictional documentary following shepherds in the Ethiopian highlands.",
    "Marcher avec les bergers",
    "Une année avec les troupeaux des hautes terres",
    "Un documentaire fictif auprès de bergers des hautes terres éthiopiennes.",
    false,
  ],
  [
    "demo-the-seed-and-the-sower",
    "teaching",
    "The Seed and the Sower",
    "en",
    2023,
    2400,
    "all",
    ["teaching", "bible-stories"],
    ["faith", "hope"],
    ["ZA"],
    "The Seed and the Sower",
    "A short teaching series opener",
    "A fictional teaching on a well-known parable.",
    "Le Semeur et la semence",
    "Ouverture d'une courte série d'enseignements",
    "Un enseignement fictif sur une parabole bien connue.",
    true,
  ],
  [
    "demo-noahs-big-boat",
    "kids_film",
    "Noah's Big Boat",
    "en",
    2024,
    2700,
    "all",
    ["animation", "bible-stories"],
    ["courage", "family"],
    ["US"],
    "Noah's Big Boat",
    "A rainy-day adventure for little ones",
    "A fictional animated story for children about a very big boat.",
    "Le Grand Bateau de Noé",
    "Une aventure pour les petits les jours de pluie",
    "Une histoire animée fictive pour enfants autour d'un très grand bateau.",
    true,
  ],
];
const MUSIC = [
  [
    "demo-mv-sunrise-hallelujah",
    "Sunrise Hallelujah",
    "en",
    "GH",
    "demo-sunrise-gospel-choir",
    ["gospel", "choir"],
    "Choir gospel (demo)",
    "Gospel de chorale (démo)",
    2025,
    255,
  ],
  [
    "demo-mv-grace-like-rain",
    "Grace Like Rain",
    "en",
    "GH",
    "demo-sunrise-gospel-choir",
    ["gospel", "live"],
    "Live gospel (demo)",
    "Gospel live (démo)",
    2024,
    270,
  ],
  [
    "demo-mv-kora-prayer",
    "Kora Prayer",
    "fr",
    "SN",
    "demo-kora-and-light",
    ["acoustic", "worship"],
    "Kora worship (demo)",
    "Louange à la kora (démo)",
    2025,
    240,
  ],
  [
    "demo-mv-light-on-the-river",
    "Light on the River",
    "en",
    "SN",
    "demo-kora-and-light",
    ["worship", "praise"],
    "Afro-folk worship (demo)",
    "Louange afro-folk (démo)",
    2023,
    262,
  ],
  [
    "demo-mv-harbor-lights",
    "Harbor Lights",
    "en",
    "AU",
    "demo-harbor-street-worship",
    ["worship", "live"],
    "Live worship (demo)",
    "Louange live (démo)",
    2025,
    285,
  ],
  [
    "demo-mv-still-waters",
    "Still Waters",
    "en",
    "AU",
    "demo-harbor-street-worship",
    ["acoustic", "worship"],
    "Acoustic worship (demo)",
    "Adoration acoustique (démo)",
    2022,
    230,
  ],
  [
    "demo-mv-canto-al-amanecer",
    "Canto al Amanecer",
    "es",
    "MX",
    "demo-voces-del-sur",
    ["choir", "praise"],
    "Latin choir (demo)",
    "Chorale latine (démo)",
    2024,
    248,
  ],
  [
    "demo-mv-pueblo-de-luz",
    "Pueblo de Luz",
    "es",
    "MX",
    "demo-voces-del-sur",
    ["choir", "hymns"],
    "Choral hymn (demo)",
    "Cantique choral (démo)",
    2023,
    236,
  ],
];

async function ensureCountries() {
  const rows = [
    ["SN", "Senegal", "West Africa"],
    ["AU", "Australia", "Oceania"],
    ["MX", "Mexico", "North America"],
    ["PE", "Peru", "South America"],
    ["JP", "Japan", "Asia"],
    ["NO", "Norway", "Europe"],
    ["ET", "Ethiopia", "East Africa"],
  ];
  ok(
    await db.from("countries").upsert(
      rows.map(([code, name, region]) => ({ code, name, region })),
      { onConflict: "code", ignoreDuplicates: true },
    ),
    "countries",
  );
}
async function ensureArtists() {
  for (const [slug, kind, name, cc] of ARTISTS) {
    const ex = ok(await db.from("artists").select("id").eq("slug", slug).maybeSingle(), "artist");
    if (ex) continue;
    const a = ok(
      await db
        .from("artists")
        .insert({ slug, kind, name, country_code: cc, is_demo: true })
        .select("id")
        .single(),
      "artist insert",
    );
    ok(
      await db.from("artist_translations").insert([
        {
          artist_id: a.id,
          locale: "en",
          name,
          bio: "A fictional demo ensemble used to test the music experience.",
          source: "original",
        },
        {
          artist_id: a.id,
          locale: "fr",
          name,
          bio: "Un ensemble fictif de démonstration pour tester l'expérience musicale.",
          source: "machine",
        },
      ]),
      "artist tr",
    );
  }
}

async function addTitle(t) {
  const [
    slug,
    type,
    original,
    locale,
    year,
    dur,
    age,
    genres,
    themes,
    countries,
    en,
    enTag,
    enSyn,
    fr,
    frTag,
    frSyn,
    free,
    artistSlug,
  ] = t;
  const ex = ok(
    await db.from("titles").select("id").eq("slug", slug).maybeSingle(),
    "title lookup",
  );
  if (ex) return;
  const kids = type === "kids_film" || type === "kids_series";
  const row = ok(
    await db
      .from("titles")
      .insert({
        type,
        slug,
        original_title: original,
        original_locale: locale,
        year,
        duration_s: dur,
        age_rating: age,
        is_kids_safe: kids,
        kids_review_status: kids ? "approved" : "none",
        is_free: Boolean(free),
        is_demo: true,
        advisories: [],
      })
      .select("id")
      .single(),
    "title insert",
  );
  const id = row.id;
  ok(
    await db.from("title_translations").insert([
      {
        title_id: id,
        locale: "en",
        title: en,
        tagline: enTag,
        synopsis: "DEMO - fictional title. " + enSyn,
        source: locale === "en" ? "original" : "machine",
      },
      {
        title_id: id,
        locale: "fr",
        title: fr,
        tagline: frTag,
        synopsis: "DEMO - titre fictif. " + frSyn,
        source: locale === "fr" ? "original" : "machine",
      },
    ]),
    "tr",
  );
  const g = ok(await db.from("genres").select("id,slug").in("slug", genres), "genres");
  if (g.length)
    ok(
      await db.from("title_genres").insert(g.map((x) => ({ title_id: id, genre_id: x.id }))),
      "tg",
    );
  const th = ok(await db.from("themes").select("id,slug").in("slug", themes), "themes");
  if (th.length)
    ok(
      await db.from("title_themes").insert(th.map((x) => ({ title_id: id, theme_id: x.id }))),
      "tt",
    );
  ok(
    await db
      .from("title_countries")
      .insert(countries.map((c) => ({ title_id: id, country_code: c }))),
    "tc",
  );
  ok(
    await db.from("title_audio_tracks").insert({ title_id: id, locale, is_original: true }),
    "audio",
  );
  ok(
    await db.from("rights_records").insert({
      title_id: id,
      holder: "Demo Rights Holder Ltd",
      contract_ref: "DEMO-" + slug,
      evidence_path: "demo/no-evidence.txt",
      allow_stream: true,
      allow_download: true,
      allow_trailer: true,
      allow_audio_only: type === "music_video",
      allow_kids: kids,
      territories_mode: "worldwide_except",
      territories: [],
      starts_at: new Date(Date.now() - 86_400_000).toISOString(),
      status: "approved",
      notes: "Fictional demo record. Not a real licence.",
    }),
    "rights",
  );
  ok(
    await db.from("access_rules").insert({ title_id: id, requirement: free ? "free" : "plan" }),
    "access",
  );
  ok(
    await db.from("video_assets").insert({
      title_id: id,
      kind: "main",
      provider: "mock",
      provider_asset_id: "mock-" + slug,
      status: "ready",
      duration_s: dur,
    }),
    "asset",
  );
  if (artistSlug) {
    const a = ok(await db.from("artists").select("id").eq("slug", artistSlug).single(), "artist");
    ok(
      await db.from("title_credits").insert({ title_id: id, artist_id: a.id, role: "performer" }),
      "credit",
    );
  }
  ok(await db.from("titles").update({ status: "published" }).eq("id", id), "publish " + slug);
}

// ------------------------------------------------------------------ artwork
// Brand palette: navy → indigo → bright purple (dark enough stops that white title text stays readable).
const PALETTES = [
  ["#0b1f4d", "#4c1d95", "#8b5cf6"],
  ["#1e3a8a", "#6d28d9", "#a78bfa"],
  ["#0f172a", "#3730a3", "#7c3aed"],
  ["#172554", "#5b21b6", "#c4b5fd"],
  ["#1e1b4b", "#4338ca", "#60a5fa"],
  ["#0b1f4d", "#7c3aed", "#38bdf8"],
  ["#1d4ed8", "#4c1d95", "#a78bfa"],
  ["#1e293b", "#4f46e5", "#8b5cf6"],
  ["#312e81", "#6d28d9", "#818cf8"],
];
/** `pnpm seed:demo -- --refresh-art` replaces the artwork of every demo title and artist with the current palette. */
const REFRESH = process.argv.includes("--refresh-art");
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const esc = (s) =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const wrap = (text, max) => {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    if ((cur + " " + w).trim().length > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  return lines.slice(0, 4);
};
/** Original abstract art: layered gradient, glowing orbs, light rays and the title. */
function svg(slug, title, kicker, w, h, round = false) {
  const h0 = hash(slug);
  const [a, b, c] = PALETTES[h0 % PALETTES.length];
  const orbs = [0, 1, 2, 3]
    .map((i) => {
      const r = (0.16 + ((h0 >> (i * 3)) % 20) / 100) * Math.min(w, h);
      const cx = ((((h0 >> (i * 5 + 1)) % 90) + 5) / 100) * w;
      const cy = ((((h0 >> (i * 4 + 2)) % 90) + 5) / 100) * h;
      return `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${r.toFixed(0)}" fill="${[c, "#fff", b, c][i]}" opacity="${[0.35, 0.18, 0.3, 0.22][i]}" filter="url(#bl)"/>`;
    })
    .join("");
  const rays = Array.from({ length: 7 }, (_, i) => {
    const ang = -60 + i * 20 + (h0 % 11);
    return `<rect x="${w * 0.5 - 6}" y="${h * -0.2}" width="12" height="${h * 1.5}" fill="#fff" opacity="0.07" transform="rotate(${ang} ${w * 0.5} ${h * 0.35})"/>`;
  }).join("");
  const fs = Math.round(Math.min(w, h) * (round ? 0.11 : 0.085));
  const lines = wrap(title, round ? 16 : 14);
  const text = lines
    .map(
      (l, i) =>
        `<text x="${w / 2}" y="${h * (round ? 0.5 : 0.7) + i * fs * 1.15}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="800" font-size="${fs}" fill="#fff" stroke="rgba(0,0,0,.25)" stroke-width="2" paint-order="stroke">${esc(l)}</text>`,
    )
    .join("");
  const sub = `<text x="${w / 2}" y="${h * 0.09}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="${Math.round(fs * 0.45)}" letter-spacing="6" fill="#fff" opacity=".85">${esc(kicker.toUpperCase())}</text>`;
  const clip = round
    ? `<clipPath id="cp"><circle cx="${w / 2}" cy="${h / 2}" r="${w / 2}"/></clipPath>`
    : "";
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>
<radialGradient id="v" cx=".5" cy=".4" r=".8"><stop offset=".5" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></radialGradient>
<filter id="bl"><feGaussianBlur stdDeviation="${Math.round(Math.min(w, h) * 0.04)}"/></filter>${clip}</defs>
<g ${round ? 'clip-path="url(#cp)"' : ""}><rect width="${w}" height="${h}" fill="url(#g)"/>${orbs}${rays}<rect width="${w}" height="${h}" fill="url(#v)"/>${sub}${text}</g></svg>`);
}

async function upload(prefix, buffer) {
  const variants = {};
  for (const width of [160, 320, 640, 1280]) {
    const out = await sharp(buffer)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    const key = `${prefix}/${width}.webp`;
    ok(
      await db.storage
        .from("artwork")
        .upload(key, out, { contentType: "image/webp", upsert: true, cacheControl: "31536000" }),
      "upload",
    );
    variants[String(width)] = key;
  }
  const { data, info } = await sharp(buffer)
    .resize(32, 32, { fit: "inside" })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    variants,
    blurhash: encode(new Uint8ClampedArray(data), info.width, info.height, 4, 3),
    key: `${prefix}/1280.webp`,
  };
}

async function artworkFor(ownerCol, id, kind, slug, title, kicker, w, h, round) {
  const has = ok(
    await db.from("artwork").select("id").eq(ownerCol, id).eq("kind", kind).limit(1),
    "has",
  );
  if (has.length && !REFRESH) return false;
  if (has.length) {
    const old = ok(
      await db.from("artwork").select("id,variants").eq(ownerCol, id).eq("kind", kind),
      "old",
    );
    for (const o of old) {
      const keys = Object.values(o.variants ?? {});
      if (keys.length) await db.storage.from("artwork").remove(keys);
      ok(await db.from("artwork").delete().eq("id", o.id), "delete old artwork");
    }
  }
  const png = await sharp(svg(slug, title, kicker, w, h, round))
    .png()
    .toBuffer();
  const up = await upload(`${id}/${kind}-${randomUUID().slice(0, 8)}`, png);
  ok(
    await db.from("artwork").insert({
      [ownerCol]: id,
      kind,
      r2_key: up.key,
      variants: up.variants,
      blurhash: up.blurhash,
    }),
    "artwork insert",
  );
  return true;
}

await ensureCountries();
await ensureArtists();
for (const t of TITLES) await addTitle(t);
for (const [slug, original, locale, cc, artist, genres, enTag, frTag, year, dur] of MUSIC) {
  await addTitle([
    slug,
    "music_video",
    original,
    locale,
    year,
    dur,
    "all",
    genres,
    ["hope"],
    [cc],
    original,
    enTag,
    "A fictional demo music video.",
    original,
    frTag,
    "Un clip de démonstration fictif.",
    false,
    artist,
  ]);
}

const titles = ok(
  await db
    .from("titles")
    .select("id,slug,type,title_translations(locale,title)")
    .eq("is_demo", true),
  "titles",
);
let made = 0;
for (const t of titles) {
  const name = t.title_translations.find((x) => x.locale === "en")?.title ?? t.slug;
  const music = t.type === "music_video";
  const kicker = music
    ? "Music"
    : t.type.startsWith("kids")
      ? "Kids"
      : t.type === "series"
        ? "Series"
        : t.type === "documentary"
          ? "Documentary"
          : "Film";
  if (
    await artworkFor(
      "title_id",
      t.id,
      "poster",
      t.slug,
      name,
      kicker,
      music ? 1000 : 800,
      music ? 1000 : 1200,
    )
  )
    made++;
  if (
    !music &&
    (await artworkFor("title_id", t.id, "backdrop", t.slug + "-b", name, kicker, 1600, 900))
  )
    made++;
}
const artists = ok(await db.from("artists").select("id,slug,name").eq("is_demo", true), "artists");
for (const a of artists)
  if (
    await artworkFor(
      "artist_id",
      a.id,
      "poster",
      a.slug,
      a.name.replace(" (demo)", ""),
      "Artist",
      800,
      800,
      true,
    )
  )
    made++;
console.log(`titles: ${titles.length}, artworks created: ${made}`);
