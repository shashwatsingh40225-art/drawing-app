# Kin Reader

A personal reading room for DRM-free EPUBs and PDFs. Open the shelf, choose a book, and come back to the same place. Kin’s original ink drawings appear on the covers of two included samples, not over the text.

[See Reading room and Art collection on a phone](docs/reading-room/reading-and-art.webp) · [See the reading-room design and before/after screens](docs/reading-room/README.md) · [PDF controls and test cases](docs/reading-room/pdf-reading.md)

## Run the web app

Use a current Node 22 LTS release (22.13 or newer) or Node 24.

```sh
npm ci
npm run dev
```

Open the local address Vite prints. Both `/` and `/library` open the library. **No account, API key or running database is required for device reading.** Choose **Open sample** or **Add a book**. Local books belong to that browser profile and site; keep your original files.

- **EPUB:** move between chapters or screenfuls, change appearance, search, select a passage, save it, and return to its exact location. A section count is not a page count.
- **PDF:** follow outlines and in-document links, jump to a page, search selectable text, and return from a reference jump. Image-only scans do not gain an OCR text layer.
- **On the shelf:** resume the last book, search titles/authors/tags, filter by format, sort and edit book details.
- **Art collection:** choose **Art collection** in the header for the public Kin Archive and private My Art. Your existing uploads, collections and studio overview remain in the art area. The home screen still opens the reading room.
- **Sign-in:** a configured Supabase account has its own shelf, separate from the device shelf. Configuration is documented in `.env.example`. Never put a service-role key or a server-only API key in a browser-exposed `VITE_*` variable. Historical studio routes and existing cloud data are preserved.

## Verify a change

```sh
npm test
npm run build
npm run preview
```

The [CI workflow](.github/workflows/reader-checks.yml) includes the actual desktop and phone browser journey, plus native Android packaging. [Browser acceptance](scripts/verify-reading-room.py) imports real publications and runs with an unreachable cloud. [EPUB](scripts/qa/reader-passages.py) and [PDF](scripts/verify-pdf-reading.py) suites cover format-specific behavior. Hosted checks, local browser results, and physical-device tests are not interchangeable.

No production release, database change, or publication of a signed mobile build is necessary to review this branch.
