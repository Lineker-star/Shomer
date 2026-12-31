# Inventory and roadmap

Audit of 31 December 2026: SPEC.md compared with the code, the live site, the live database and the CI history. "Verified" means it was run, not only read. Sizes: S = a few files, M = one feature, L = several features or a new service.

## Fixed in this audit (batch 1)

| Problem found                                                                            | Effect                                                                       | State                                   |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------- |
| Episode video upload queried a column that does not exist                                | No episode video could ever be uploaded                                      | Fixed, verified with real storage       |
| No admin control published an episode                                                    | Series and kids series could not be watched, except seeded demos             | Fixed: publish/unpublish per episode    |
| The page reloaded itself on every first visit (service worker)                           | New visitors lost what they were typing or submitting                        | Fixed, regression test                  |
| Account forms lost their result on slow connections                                      | Changes were saved but nothing was shown (4 of 6 on simulated 3G, live site) | Fixed, regression test                  |
| Captions could not be uploaded (only sample ones)                                        | No real title could have subtitles                                           | Fixed: .vtt / .srt upload, 19 languages |
| No report, block or moderation for community content                                     | Safety gap, and a likely Google Play rejection                               | Fixed: web, app and Admin > Moderation  |
| Discussion comments sent straight to the database skipped the link, rate and Kids checks | Spam and Kids-profile posting possible                                       | Fixed in the database                   |
| Password reset used Supabase's rate-limited mailer                                       | Reset emails unreliable                                                      | Fixed: 6-digit code through Resend      |
| No intro/credits times in the admin                                                      | "Skip intro" never appeared on real episodes                                 | Fixed                                   |
| Buttons gave no sign of working                                                          | Slow connections looked broken                                               | Fixed: spinner, second tap ignored      |

## Needs the owner (code cannot solve these)

| #   | Item                                                                                                         | Why it matters                                                   |
| --- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| O1  | **Backups have failed every night since 21 December.** Add the backup secrets in GitHub (docs/OPERATIONS.md) | A mistake or an attack would lose all data                       |
| O2  | **Search engines are blocked**: the live site runs as `staging`, so robots.txt refuses everyone              | Nobody can find Shomerr on Google                                |
| O3  | **The GitHub repository is public**                                                                          | Anyone can read and copy the source. No secret files are tracked |
| O4  | 35 of the 37 published titles are demo titles that play a test clip                                          | Visitors meet fake content; replace it before promoting the site |
| O5  | No payment provider; all prices are placeholders                                                             | No income is possible                                            |
| O6  | Legal pages are one-paragraph drafts                                                                         | Required by the stores and by payment providers                  |
| O7  | Separate production database                                                                                 | Development, tests and live users share one database             |
| O8  | `security.txt` still says `security@example.com`                                                             | Security reports reach nobody                                    |
| O9  | Keys for Web Push, Turnstile, Sentry                                                                         | No browser push, no bot protection, no error alerts              |
| O10 | Test the app on real Android phones                                                                          | It has never been verified on a device                           |

## Missing features, in suggested order

### Batch 2: reach and trust

- [ ] Scheduled jobs on time: they run every 4 to 7 hours on GitHub instead of every 10 minutes, so reminders, push and payment checks are late (S)
- [ ] CI is red on `main`: find the cause and make it green (S)
- [ ] Full draft legal pages, plus community guidelines, for a lawyer to review (M)
- [ ] The nine languages at 4 % (es, pt, de, ru, zh-Hans, zh-Hant, sw, hi, it) fall back to English. Translate the viewer screens, or hide them until ready (L)
- [ ] Resumable upload: one dropped connection restarts a 2 GB file (M)

### Batch 3: catalogue management

- [ ] Cast, crew and artist editor: the tables and public pages exist, the admin screens do not (M)
- [ ] Trailers: upload and play on the title page; the type exists, nothing plays it (M)
- [ ] Publish at a chosen date: titles can have an availability window, but nothing publishes them automatically (S)
- [ ] Edit or delete seasons and episodes, and episode descriptions (S)
- [ ] Explore filters from the spec that are missing: language, subtitles, theme, country, year, duration, downloadable (M)
- [ ] Rail order, campaigns and release calendar (M)

### Batch 4: playback quality

- [ ] Several qualities for uploaded films. Originals play as uploaded, so Data Saver, the quality menu and the plan quality limit do nothing for them (L, needs a converter that is always on)
- [ ] Several audio languages for uploaded films (M)
- [ ] Caption size, colour and background (S)
- [ ] Automatic caption drafts and a caption editor (L, needs a paid speech service)
- [ ] Seek previews for uploaded films (M)

### Batch 5: engagement

- [ ] Replies in the community, and notifications for them (M)
- [ ] Email for support replies, renewals and new episodes, with unsubscribe (M)
- [ ] Live inbox updates (S)
- [ ] Profile photo upload (S)
- [ ] First-run interests, and ratings feeding recommendations (M)
- [ ] App: title discussions, playlists, ratings and a support screen (M)

### Later

- [ ] iPhone build (needs an Apple account), smart-TV app, offline DRM, creator donations, A/B tests (L each)
