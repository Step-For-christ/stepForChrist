# Step For Christ

The website at [stepforchrist.com](https://stepforchrist.com): straight answers to hard questions about Jesus, with the actual verses. It goes with the YouTube channel [@step-for-christ](https://www.youtube.com/@step-for-christ).

It’s a small static site made with [Astro](https://astro.build). Before every build, a script compares each Bible quote with the Berean Standard Bible and stops if a single word is off.

## Everyday commands

```bash
npm install          # once
npm run dev          # see the site at http://127.0.0.1:4390
npm run build        # verify verses, build HTML, Markdown, RSS and Hosting rules
npm run check        # only check the verses
npm run deploy       # build, then put the changes live (needs access to the Firebase project)
```

## Where things are

| To change | Edit |
| --- | --- |
| An answer, or add a new one | `src/content/questions/` |
| The seven days of First Steps | `src/data/days.js` |
| Channel links and YouTube video ids | `src/data/site.js` |
| What we believe, how AI is used | `src/pages/about.astro` |
| Colors and type | `src/styles/global.css` |
| How verses are checked | `scripts/check-verses.mjs` |

Once a Short is on YouTube, its video id can go in `src/data/site.js`. The site then plays it from YouTube instead of from `public/video/`.

## The channel folder

The scripts, thumbnails and full-size videos for YouTube are in a `channel/` folder that isn’t in this repository. It also has the tools that draw the site’s artwork. These commands only work on a computer that has that folder:

```bash
npm run guide        # remake the First Steps PDF
npm run art          # redraw thumbnails, channel art and link previews
npm run board        # redraw the brand board (after npm run art)
npm run short        # list the Shorts, or make one: npm run short under-oath
npm run kit          # rebuild the one-page channel kit
```

They also need `ffmpeg`, `uv`, and Chrome or Playwright’s Chromium.

## Where the live site is

The site is in the Firebase project `stepforchrist`, on the free plan. The domain is in Cloudflare, with three DNS records for the site:

| Type | Name | Value |
| --- | --- | --- |
| A | `stepforchrist.com` | `199.36.158.100` |
| TXT | `stepforchrist.com` | `hosting-site=stepforchrist` |
| CNAME | `www` | `stepforchrist.web.app` |

Leave all three on **DNS only** (the gray cloud). Firebase makes the security certificate and renews it. www goes to the plain address.

The MX records, and the TXT records that mention Zoho, SPF, DKIM or DMARC, are for contact@stepforchrist.com. The website doesn’t use them.

If a change goes wrong, open Hosting in the [Firebase console](https://console.firebase.google.com/project/stepforchrist/hosting/sites) and roll back to the version before it.

## What it needs

Node 24, and the Firebase command line tool for `npm run deploy`.

The Bible text is the [Berean Standard Bible](https://berean.bible), which is public domain. The fonts are open source.

## Release checks

Run `npm ci`, `npm run build`, `npm test` and `npm run test:hosting` with Node 24 and Firebase CLI 15.34.2. Pull requests and pushes to main run these checks with a demo project. The local channel folder is optional and never deployed.

Use `npm run deploy` from a clean reviewed checkout for an authorized release. This uses generated firebase.release.json, which assigns cache headers to existing fingerprints and advertises each Markdown alternate. Keep www and the apex DNS-only. Run `npm run test:live` to compare the release with production. The version file must match the published Git commit.

After a verified release, run `npm run indexnow -- / /questions/` with only the canonical paths that changed. The public proof file in public/ identifies this site to IndexNow. Submit the sitemap index in Search Console. Run the private Agent Readiness preview and check its summary.

Keep automatic Web Analytics injection disabled. Only the local choice control loads the public Cloudflare beacon, after opt-in. No analytics calls are needed for the guide to remember completed days. Test opt-in, opt-out, revocation and privacy signals on every release. Renew public/.well-known/security.txt before expiry.
