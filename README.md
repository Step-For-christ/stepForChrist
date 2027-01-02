# Step For Christ

The website at [stepforchrist.com](https://stepforchrist.com): straight answers to hard questions about Jesus, with the actual verses. It goes with the YouTube channel [@step-for-christ](https://www.youtube.com/@step-for-christ).

It’s a small static site made with [Astro](https://astro.build). Before every build, a script compares each Bible quote with the Literal Standard Version and stops if a single word is off.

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
| The Bible reader and downloads | `src/pages/bible/`, `src/data/bibles.js` |

Once a Short is on YouTube, its video id can go in `src/data/site.js`. The site then plays it from YouTube instead of from `public/video/`.

## The Bible reader

Every chapter of both Bibles is a page: `/bible/bsb/john/3/`, `/bible/lsv/john/3/`. The text is in `src/data/bible/` and the downloads are in `public/bible/files/`. Don’t edit either by hand. To take in a publisher’s corrections, run `node scripts/import-bibles.mjs --files`. It compares every verse with the publisher’s own plain text and writes nothing for a Bible that differs. After new LSV text, run `node scripts/passages.mjs` and `npm run guide` too, because the seven readings and the PDF come from it.

Add `interlinear/` to a chapter’s address to see the Hebrew, Aramaic or Greek behind it. Those words are in `src/data/interlinear/` and come from `node scripts/import-interlinear.mjs`. Run it after every new Bible text. It stops if a verse has no words or an English phrase can’t be found. The BSB words are public domain. The LSV page uses STEPBible’s words under CC BY 4.0, so keep the credit, and don’t commit STEPBible’s own files.

The Worker in `edge/` caches `/bible/files/` at Cloudflare, because the free Firebase plan limits how much it sends each day. Deploy the Worker before a release that adds large downloads.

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

Only the apex A record is proxied by Cloudflare. Keep the Firebase ownership TXT and the www CNAME unchanged and DNS-only. Firebase redirects www to the apex. The Worker serves the public files over HTTPS from `stepforchrist.web.app`, which has its own Firebase-managed certificate. Cloudflare terminates TLS for the apex. The Firebase console may report that the custom apex points elsewhere while it is proxied. Before switching back to DNS-only, check the custom-domain certificate directly at the Firebase address.

The MX records, and the TXT records that mention Zoho, SPF, DKIM or DMARC, are for contact@stepforchrist.com. The website doesn’t use them.

If a change goes wrong, open Hosting in the [Firebase console](https://console.firebase.google.com/project/stepforchrist/hosting/sites) and roll back to the version before it.

## What it needs

Node 24, and the Firebase command line tool for `npm run deploy`.

Quotations on the site are from the [Literal Standard Version](https://www.lsvbible.com), copyright © 2020 Covenant Press, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). We skip words only where you see …, leave out the || that marks poetry lines, and color the words of Jesus. The videos quote the [Berean Standard Bible](https://berean.bible), which is public domain. The reader offers both. The fonts are open source.

## Release checks

Run `npm ci`, `npm run build`, `npm test` and `npm run test:hosting` with Node 24 and Firebase CLI 15.34.2. Pull requests and pushes to main run these checks with a demo project. The local channel folder is optional and never deployed.

Use `npm run deploy` from a clean reviewed checkout for an authorized release. This uses generated firebase.release.json, which assigns cache headers to existing fingerprints and advertises each Markdown alternate. Run `npm run test:live` to compare the release with production. The version file must match the published Git commit.

After a verified release, run `npm run indexnow -- / /questions/` with only the canonical paths that changed. The public proof file in public/ identifies this site to IndexNow. Submit the sitemap index in Search Console. Run the private Agent Readiness preview and check its summary.

Keep automatic Web Analytics injection disabled. Only the local choice control loads the public Cloudflare beacon, after opt-in. No analytics calls are needed for the guide to remember completed days. Test opt-in, opt-out, revocation and privacy signals on every release. Renew public/.well-known/security.txt before expiry.

## Markdown negotiation

The Cloudflare Worker in `edge/worker.mjs` is separate from the Firebase release. Its only route is `stepforchrist.com/*`. HTML remains the default. GET and HEAD with a positive explicit Markdown preference use the corresponding published file. Both variants advertise `Vary: Accept`. Direct .md files stay noindex. Do not enable automatic analytics injection, HTML modifications or shared caching of the negotiated responses.

A new article under questions or watch needs only a Hosting release. Keep the path mapping and sitemap tests in sync when adding other top-level pages. For Worker changes, use the existing Cloudflare account on the free plan, check for newer versions and routes, and stage the module from a clean checkout without live routes first. Test a temporary workers.dev preview by setting `SFC_PREVIEW` to its HTTPS origin and running `node tests/edge-live.mjs` against a matching dist. Disable preview URLs afterward. The permanent configuration is in `edge/wrangler.jsonc`. Never include the channel folder, tokens or analytics logs.

Verify the active Firebase version, production HTML and Markdown, the privacy controls, both video ranges and the printable guide. Run the unlisted Cloudflare readiness scan after the checks pass. If a later Worker change fails, restore the previous Worker version. For initial removal, verify Firebase answers correctly with a valid certificate using `curl --resolve stepforchrist.com:443:199.36.158.100 https://stepforchrist.com/version.txt`. Restore the apex A record to DNS-only, allow existing DNS answers to expire, then remove only the new Worker route. Preserve all verification and mail records.
