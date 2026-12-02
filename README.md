# CV Builder

Build a clean, ATS-friendly CV from your LinkedIn profile, keep it within a page limit, and export it to PDF.

- **LinkedIn as the source of truth.** Import the profile PDF from LinkedIn's "Save to PDF", or LinkedIn's full data export (zip or CSVs). Re-importing later updates everything you have not touched and keeps your edits, your order, hidden items and deletions. Every edited field has a "Revert to LinkedIn" link.
- **Page limit with automatic fitting.** Pick 1, 2 or 3 pages. Font size, line spacing and margins are tuned automatically to use the space well while staying within the limit, and the CV is tightened to save a page when the last one would be nearly empty.
- **What you see is what you export.** The preview is made of real pages, and the PDF is printed from those exact pages.
- **Easy editing.** Click anything in the preview to jump to it. Drag ⠿ to reorder sections, items and skills. Hide items without deleting them. Undo/redo.
- **AI proofreading and rephrasing** (Claude): fix grammar, spelling and tense (present tense for ongoing roles, past tense for finished ones) per field or for the whole CV with a reviewable diff, and rephrase (more concise, more impactful, more formal, bullets, or your own instruction). It never invents facts.
- **English and French versions.** Switch EN / FR in the top bar: each language is its own CV, so they never mix. The other version is created by translating the current one with AI (headings, dates and language levels are converted without AI). If an import mixes both languages, the app flags the parts in the wrong language and offers to translate them.
- **Ready-made styles.** Modern, Classic, Compact, Elegant and Minimal, with accent colours. A4 or US Letter.
- **ATS-friendly.** Single column in reading order, real selectable text, standard headings, no images or tables; an "ATS check" tab flags missing contact details, non-standard headings, missing dates and emojis.

## Run it

Requires Node.js 20+.

```bash
npm install
export ANTHROPIC_API_KEY=sk-ant-...   # optional, enables AI proofreading/rephrasing
npm run dev                          # http://localhost:5173
```

`npm start` builds and serves the production version on http://localhost:4173. Your CV is saved in the browser (localStorage); use **More → Save CV file** to keep a copy.

The API key stays on the local server (`/api/ai`); the browser never sees it. Set `CV_AI_MODEL` to use a different Claude model (default `claude-opus-5-5`).

## Online version (GitHub Pages)

Every push to `main` deploys to https://lehmstedt.github.io/cv-builder/ (see `.github/workflows/pages.yml`).

## AI without an API key

AI features work in three ways, picked automatically:

1. **Copy & paste with your Claude chat (default, no key).** Each AI action shows a ready-made request: click **Copy & open Claude**, paste it into a new chat on claude.ai, then paste Claude's answer back and click **Apply**. The answer goes through the same review as the automatic modes. This uses your Claude subscription.
2. **Your own API key in the browser** (optional): **AI key** in the top bar. Stored only in that browser, sent only to api.anthropic.com, billed to your API account.
3. **Local server key**: run the app locally with `ANTHROPIC_API_KEY` set.

Import, editing and PDF export never need AI.

## Getting your LinkedIn data

LinkedIn has no public API to read your full profile, so the app uses LinkedIn's own exports. Either works:

- **Profile PDF** (quickest): on your profile, **Resources/More → Save to PDF**, then drop `Profile.pdf` into **Import LinkedIn**. English and French profiles are supported. If a section comes out wrong and AI is enabled, tick "Read the PDF with AI".
- **Data export** (most complete):

1. LinkedIn → **Settings → Data privacy → Get a copy of your data**.
2. Choose the profile files (Profile, Positions, Education, Skills, Languages, Certifications, Projects…) or everything.
3. When the email arrives, download the zip and drop it into **Import LinkedIn**. The file is read in your browser.

Alternatively, paste the text of your profile (or of LinkedIn's "Save to PDF") and the AI structures it without changing your wording.

## Exporting to PDF

**Export PDF** opens the browser's print dialog with the page size preset; choose **Save as PDF**. Chrome/Edge give the best results. The file is named after you (e.g. `Alex-Martin-CV.pdf`).

## Development

```bash
npm test      # unit tests (LinkedIn import, re-import merge, pagination/fit)
npm run lint
npm run build
```

Code map: `src/lib/linkedin.ts` (export parsing), `src/lib/merge.ts` (re-import), `src/lib/paginate.ts` (pagination and auto-fit), `src/components/cvBlocks.tsx` + `src/cv.css` (the document and themes), `src/components/Preview.tsx` (measurement and pages), `server/ai.ts` (Claude calls).
