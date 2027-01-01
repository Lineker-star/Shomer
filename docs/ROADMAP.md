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

Batch 2 also found and fixed: visit statistics were recorded on Kids profiles, although the site promises they are not.

## Needs the owner (code cannot solve these)

| #   | Item                                                                                                         | Why it matters                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| O1  | **Backups have failed every night since 21 December.** Add the backup secrets in GitHub (docs/OPERATIONS.md) | A mistake or an attack would lose all data                                                                                                   |
| O2  | **Search engines are blocked**: the live site runs as `staging`, so robots.txt refuses everyone              | Nobody can find Shomerr on Google                                                                                                            |
| O3  | **The GitHub repository is public**                                                                          | Anyone can read and copy the source. No secret files are tracked                                                                             |
| O4  | 35 of the 37 published titles are demo titles that play a test clip                                          | Visitors meet fake content; replace it before promoting the site                                                                             |
| O5  | No payment provider; all prices are placeholders                                                             | No income is possible                                                                                                                        |
| O6  | Legal pages are drafts for a lawyer to review, with gaps to fill in                                          | Required by the stores and by payment providers                                                                                              |
| O7  | Separate production database                                                                                 | Development, tests and live users share one database. Once separate, add the test project's keys as GitHub secrets to switch on the CI tests |
| O8  | `security.txt` still says `security@example.com`                                                             | Security reports reach nobody                                                                                                                |
| O9  | Keys for Web Push, Turnstile, Sentry                                                                         | No browser push, no bot protection, no error alerts                                                                                          |
| O10 | Test the app on real Android phones                                                                          | It has never been verified on a device                                                                                                       |

## Missing features, in suggested order

### Batch 2: reach and trust

- [x] Scheduled jobs on time: the database now calls the app every 5 minutes (GitHub stays as an hourly fallback)
- [x] CI: outdated browser tests repaired; the header bug they revealed (sideways scroll in most languages) is fixed. GitHub has no Supabase secrets, so the database and browser tests are skipped there with a warning and must be run locally until O7 is done
- [x] Full draft legal pages in English, French and Arabic, plus community guidelines. Items only the owner can supply are marked “To be completed”
- [x] Viewer screens and the app translated into the nine remaining languages (machine drafts: a native speaker should review them). Admin and partner screens stay in English there
- [x] Resumable upload: large files go up in 8 MB parts and continue after a lost connection, a reload or a restart

### Batch 3: catalogue management

- [x] Cast, crew and artist editor (Admin > Cast and artists, plus "Cast and credits" on each title), with artist photos
- [x] Trailers: uploaded on the title's admin page, played on the public title page without an account
- [x] Publish at a chosen date, for titles and episodes, with an optional "Coming soon" listing. The database publishes every minute; if something is missing the reason is shown and it tries again
- [x] Edit, describe, renumber, schedule and delete episodes; renumber and delete seasons
- [x] Explore filters: spoken language, captions, theme, country, year, length, downloadable
- [x] Home page order, campaigns (dates, languages, countries) and a release calendar

Batch 3 also found and fixed four older faults:

- Approve and reject did nothing in Kids review and for caption drafts (the browser dropped the pressed button's value)
- Staff could not upload their own cover image: storage refused it, and removed images stayed behind
- The visitor's country was never known on the live site, so country rules and "popular in your country" did not work
- The admin title page scrolled sideways on phones

### Batch 4: playback quality

- [ ] Several qualities for uploaded films. Originals play as uploaded, so Data Saver, the quality menu and the plan quality limit do nothing for them. The converter exists (`services/transcoder`); it needs somewhere to run and a way to switch a title from the original to the converted version (L)
- [ ] Several audio languages for uploaded films (M)
- [x] Caption size, colour and background, remembered on each device
- [ ] Player controls inside full screen: today full screen shows only the video, with taps and keyboard shortcuts (S)
- [ ] Automatic caption drafts and a caption editor (L; free with Whisper on the converter's machine, or a paid speech service)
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
