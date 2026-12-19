# Kin Reader: one shelf, one place to return to

The previous front door said **“Your private art home.”** Its library was behind sign-in; its demo “books” pointed at artwork JPEGs. This change makes the product a reader without deleting anyone’s art or moving a database. The public landing route and the installed app’s `/library` route are the same shelf. Reading remains the launch destination. The **Art collection** link in the header leads to the public Kin Archive and private My Art, including the restored studio overview. Historical studio URLs still resolve.

[Before · desktop](before-entry.webp) · [After · desktop](shelf-1280.webp) · [After · phone](shelf-390.webp) · [Inside an EPUB](epub-phone.webp) · [A PDF search result](pdf-result.webp)

![Kin's reading room](shelf-1280.webp)

## Research that changed the design

These are product documentation and award-jury observations, not hands-on benchmarks of competing apps. The last column is our own design decision. No competitor screenshots, cover art, layouts, or copy were imported.

| Reference | What the source demonstrates | What Kin does differently or borrows |
| --- | --- | --- |
| [Apple Books · iPad reading guide with UI images](https://support.apple.com/guide/ipad/read-books-ipadc8494b6b/ipados) | Current reading and library organization are distinct. Covers open books. Going back after a navigation jump is different from turning a page backward. | A single featured book uses actual last-read time. Search and format filters sit immediately below; opening a cover skips the details page. A temporary held place survives exploration without adding a permanent bookmark. |
| [Libby · reading interface](https://help.libbyapp.com/en-us/6063.htm) | Reading controls can be called up without permanently framing the text. | Keep chrome off the page until wanted. Kin retains discoverable controls and keyboard paths; it does not require someone to know a gesture. |
| [Readwise Reader · long-form mode](https://docs.readwise.io/reader/guides/workflows/longform-reading) and [notes](https://docs.readwise.io/reader/docs/faqs/highlights-tags-notes) | Appearance deserves priority for long books, while a workflow-heavy tool can overwhelm leisure reading. Keyboard annotation is a credible power-user need. | One Tools entry; direct page turns, bookmarks, a precise saved excerpt, and a way back from search. No feed, dashboard of lifetime minutes or AI recap on the front door. |
| [Kobo · web reader features](https://help.kobo.com/hc/en-us/articles/35996239522967-Kobo-Web-Reader-Navigation-Reading-Features) and [typography controls](https://help.kobo.com/hc/en-us/articles/360017865293-Adjust-page-margins-line-spacing-and-more-on-the-Kobo-Books-app-iOS-Android) | Annotations are reachable from text selection; reading appearance is adaptable. | Save an excerpt at the EPUB's actual text range and restore the mark on reopening. EPUB admits typography controls; do not pretend a fixed PDF page is reflowable prose. |
| [Acrobat · searching PDFs](https://helpx.adobe.com/acrobat/using/searching-pdfs.html) and [PDF Expert · scanned text](https://support.readdle.com/pdfexpert/en_US/scan-ocr/convert-scanned-documents-into-text-ocr) | A result should lead to its specific occurrence, not merely a page. Scans may have no text layer. | Search text locally, show a meaningful excerpt, move to and highlight the occurrence. Tell the reader when a document has no searchable text rather than misleadingly saying a word is absent. No OCR claim. |
| [Thorium Reader · desktop reading](https://support.thoriumreader.com/hc/en-us/articles/26749951794460-Reading-Desktop) | Search and navigation can be keyboard-operated. Reflowable EPUBs and fixed-layout work have different capabilities. | Test both formats from the actual shelf. Use **Section** for EPUB spine position, **Page** for PDFs. No promise of DAISY, DRM, narrated books, or parity with Thorium's assistive-technology coverage. |
| [Crouton · Apple Design Award 2024, Interaction](https://developer.apple.com/design/awards/2024/) | The jury praised placing each next recipe action where needed so attention stays on the task, not the interface. | One prominent read action, one import button, secondary edits at book details. Import uses a useful filename default, not a mandatory cataloging chore. |
| [Art of Fauna and Speechify · Apple Design Awards 2025, Inclusivity](https://developer.apple.com/design/awards/2025/) | Art of Fauna pairs hand-drawn identity with nonvisual ways to engage. Speechify was recognized for reducing cognitive load and supporting accessible reading. | Keep Kin's own ink illustrations on covers, not in the reading margins. Keep equivalent text outside decorative artwork, predictable keyboard order, named inputs, visible focus and reduced-motion behavior. These measures are not a VoiceOver or TTS certification. |
| [Denim · 2025 Delight and Fun finalist](https://developer.apple.com/design/awards/2025/) | Cover art, depth and smooth transitions can give a collection personality. | Our jackets use the studio's own layered-feather bird and top-hatted crane with simple bookcloth and warm foil. Unillustrated imports receive a consistent typographic binding rather than a false publisher cover; no page-turn animation delays navigation. |

## What to try, in one sitting

1. From **/**, open **The Quiet Hours** without an account. Open the controls, move to another section, bookmark it, and return to your library. The featured action now resumes the book. Confirm it still resumes after refresh.
2. Select a short EPUB passage. Save it, close the book, then find it from Bookmarks. Try changing the reading appearance. Use a contents/search jump and return to the held place without polluting your bookmarks.
3. Open **A Field Guide to Looking**, find a word such as **light**, choose a hit, then return. Explore the author's outline, jump directly to a page, rotate or resize. A scan with no text should not claim to be searchable.
4. Add your own unprotected EPUB or PDF (up to 25 MB). Author, description and tags are optional. Search for it or filter to its format. Try a nonexistent title, clear the filter, open Details, change metadata, then cancel a removal.
5. Keyboard-only: use **/** on the shelf, tab to a book, enter to read, escape from the tools/dialog. Repeat on a narrow viewport and with reduced motion.

## Proof and boundaries

- The PDF and three-section EPUB are original, deterministic, real publications in [public/reading-room](../../public/reading-room), with a [generator](../../scripts/build-reading-samples.py). No guest file or credential is checked in.
- Library screenshots are from the application at 1280×840 and 390×844. The baseline screenshot is from original revision `e51124a` at the same desktop size. Text uses locally served, licensed Fraunces and Inter Latin subsets (system fallbacks for unsupported glyphs).
- Local bookshelf, progress and reader tools work without Supabase, including with a configured but unreachable endpoint. Local contents are tied to this browser and origin, not an account or backup. Clearing site data can remove local books. Cold launching a web page without connectivity is not guaranteed: this is not a new service worker.
- No migrations, Supabase restart, production deployment, account registration, or real upload to cloud was performed. Authenticated sync and actual iOS/Android devices require separate verification. No claim of flawless EPUB publisher CSS, screen-reader certification or “best reader” based on a fixture.
- Use `npm ci`, `npm test`, and `npm run build`. The [reader checks workflow](../../.github/workflows/reader-checks.yml) and [desktop/phone smoke suite](../../scripts/verify-reading-room.py) document how to reproduce the browser checks. [EPUB passage checks](../../scripts/qa/reader-passages.py) and [PDF checks](../../scripts/verify-pdf-reading.py) cover deeper reading behavior.
- In the measured Vite build, initial JS fell from about **589 KB to 235 KB gzip** after deferring the reader engine. Opening a book still loads that engine: this is an entry-load improvement, not a claim that total book-reading bytes dropped by 60%.

## Deliberate next bets, not shipped claims

| Opportunity | Why not bolt it on here | Test before claiming it works |
| --- | --- | --- |
| Read-aloud with synchronized highlighting | Native voice availability, language, EPUB ordering and privacy vary. A play button alone is not an accessible narration system. | Screen readers and readers with dyslexia should be able to pause, seek, leave and resume at the same sentence, including on a real phone. |
| OCR for image-only PDFs | OCR of books is expensive, language-sensitive and may disclose documents if sent to a service. | Measure useful word accuracy and layout on consented scans; require explicit opt-in before any remote processing. |
| Cross-device notes and conflicts | A pause or missing project cannot prove production row policies, storage permissions or conflict handling. | Once the owner resumes Supabase: test two real devices, one offline edit, a re-login and an account switch using synthetic books. No real-user data should appear on the wrong shelf. |
| True offline cold start and portable export | Saved bytes in one browser are not a backup; a service worker and archive format have separate recovery/update risks. | Airplane-mode cold launch after install, full-device-storage behavior, and a round trip into a fresh browser without position loss. |

A stronger next validation than a design rating: ask three readers who did not build this to open a sample, resume their own book the following day, and retrieve a marked passage. Observe wrong turns and lost places. No usability study is claimed here.
