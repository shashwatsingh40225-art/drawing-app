# PDF reading: product decisions and replay

**Try it from the library.** Open *A Field Guide to Looking*. Show the reading controls, choose **Tools → Search book** and search for `Borrow a shadow`. Choose the page 3 result; the phrase itself should be highlighted. **Back to my place** returns to the page you were on. In **Tools → Contents & pages**, open the author’s *Memory: Look away* entry or type a page number. The sample and these operations need no account.

| Reference | What the source establishes | What Kin does, and does not do |
| --- | --- | --- |
| [Adobe Acrobat: Searching PDFs](https://helpx.adobe.com/in/acrobat/using/searching-pdfs.html) | Search results can take you directly to the particular occurrence, shown in context. | An occurrence is a page **and offsets in its text runs**. Selecting it highlights those exact words, not just the containing page. No editing tools compete for space. |
| [Apple Preview: Find text](https://support.apple.com/en-in/guide/preview/prvw2014/mac) | Page order is a useful, familiar way of traversing results. | Keep results in the book’s order and show the surrounding passage. The first 80 matches are shown; there is no ranking that sends you back and forth through the book. |
| [Readdle PDF Expert: Scanned documents](https://support.readdle.com/pdfexpert/en_US/scan-ocr/convert-scanned-documents-into-text-ocr) | Searching an image-only page requires recognizing its text first. | A scan with no usable text reports that explicitly. Kin does **not** claim OCR, send the book to a recognition service, or invent a match. |
| [Readwise Reader: Searching](https://docs.readwise.io/reader/docs/faqs/searching) | Readwise falls back to on-device document search offline. | Kin’s PDF find is narrower: only the currently open book. Its existing PDF worker provides the text; the book is not fetched again or indexed in a cloud service. This is not a claim that a fresh offline browser can boot the whole web app. |
| [2024 Apple Design Awards: Crouton, Interaction](https://developer.apple.com/design/awards/2024/) | Apple singled out a different-category app for appropriate, low-friction controls during a task. | The reader leaves the book central. Find, the author’s contents, direct page entry and a bounded group of neighboring page numbers share one drawer. No permanent toolbar of editing commands. |

### Automated replay

Use the existing CI test environment (Python Playwright + Chromium):

```sh
npm test
python scripts/verify-pdf-reading.py --base-url http://127.0.0.1:4173
```

Without `--base-url` the smoke test builds its own temporary production bundle and serves it on loopback. It imports two original, synthetic PDF fixtures from the normal **Add a book** dialog. The 1200 × 820 and 390 × 844 cases exercise the inline internal link, return to the earlier place, keyboard find, two matching occurrences, exact highlighted text, native outline, fitting an unusually wide page on both axes, direct page entry, resume after reload, and the image-only state. All nonlocal browser requests are blocked. The fixed fixtures can be regenerated separately with `--regenerate-fixtures` and ReportLab; ordinary CI needs no PDF-generation package.

This does not test live cloud sync, OCR, assistive hardware, or physical devices. There is no change to Supabase in this PDF slice.
