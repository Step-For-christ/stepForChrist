# Working on Step For Christ

This repository builds the public Astro site at https://stepforchrist.com/. Public guidance for readers and assistants belongs in public/agents.md. Keep this file in the repository root.

## Before editing

- Check git status and compare the current branch to the remote. Preserve concurrent edits. Stage exact public files.
- Leave private channel media, unpublished work, local settings, tokens, generated Hosting files and unrelated Scripture cache files out of commits and the publishing directory.
- src/data/bible and public/bible/files come from scripts/import-bibles.mjs. Never edit them by hand, and keep the LSV credit and license on every page that shows it.
- src/data/interlinear comes from scripts/import-interlinear.mjs, which also lists the verses the LSV starts at a different word. Run it after every new Bible text. Keep the STEPBible credit on the LSV interlinear, and never commit STEPBible's own files.
- Use the Literal Standard Version for quotations on the site, word for word, brackets included. The videos quote the Berean Standard Bible, so their captions and transcripts do too. Explain LSV wording a newcomer could misread, such as “slander” for blasphemy. Keep Scripture in serif, commentary in sans and the words of Jesus in red. Give objections a fair reading. Cite primary sources and identify interpretation. Never invent publication or review dates.

## Changes and checks

- Use Node 24 and npm ci. Run npm run check, npm run build, npm test and npm run test:hosting with Firebase CLI 15.34.2. CI uses a demo project and has no deployment credentials.
- Every public page needs a unique title, description, single H1, canonical URL, useful internal links and a valid social card. Use the shared Base layout. Check mobile widths, keyboard focus and reduced motion.
- Keep transcripts and captions aligned. Build scripts derive Markdown, the feed, text indexes, the release SHA and exact Hosting cache rules from the finished pages.
- Analytics is optional. Never count guide checkmarks or send personal data, query strings or fragments. Verify both opt-out and opt-in. Keep Cloudflare auto-injection off.
- Keep crawler permissions consistent with the owner's choices. Renew the security contact file before its stated expiry.

Keep the Cloudflare Worker in edge/ separate from Hosting. Review README.md before changing it. Verify that negotiated Markdown does not leak into HTML requests and that video and PDF range responses match the release files.

## Publishing

Check current GitHub main, the live build and deployment history before releasing. Hosting is a manual release from a reviewed, clean checkout. npm run deploy tests the build and deploys only the stepforchrist Hosting site. Check npm run test:live, the guide, the watch pages and the live version after publication. Use the previous Hosting release if rollback is needed. Submit only changed, canonical public URLs using the IndexNow script after the release passes. Keep scanner receipts and raw reports private.
