# Changelog

Notable changes to Oblitero. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project follows
[semantic versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.3.0] - 2026-12-06

### Added

- **Add text** can put several texts on a page from one dialog: Add another keeps the text where it is and starts the
  next one, Place adds them all, and one Undo takes them back.
- A reload brings back the work of the tab: the files, the changes, and what Undo and Redo hold. It is kept on the
  computer, in the storage of the extension; Clear deletes it, and so does closing the tab (at the next opening of
  Oblitero). The tab asks before leaving only when that copy could not be written.

## [0.2.2] - 2026-11-10

### Fixed

- Files dropped together could lose their pages when something else changed the document while a large file, or one
  asking for a password, was still loading.
- Two copies of a cropped page that differ only by their signatures or texts could get the same picture.
- The preview of the stamps follows the paper size, as the download does.
- Find goes on when a page cannot be read, and says which pages were not.
- Memory: the thumbnails that no page or undo can show again are freed.
- A PDF with no page is reported instead of ignored.
- Errors from the libraries are told in the language of the interface, with the detail in the console.

### Changed

- Changing the photo layout says when it clears the undo history, and the form dialog says that Undo does not revert the
  values.
- Crop says that what is outside the frame is hidden, not removed, unless the box is ticked.
- The password panel says that readers may ignore the print and copy restrictions, and that only the password protects
  the content.
- The third-party notices name qpdf, the libraries built into it and the bundled fonts, with their licences.

## [0.2.1] - 2026-11-09

### Added

- **About**, in the title bar: the version, the news of the 0.2 line, and links to write a review, report a problem,
  support Oblitero and find Obturo. A dot on it says there is news to read after an update from 0.1.
- **One request for a review**: after five downloads, one row in the title bar; a click opens the reviews and ends it,
  the cross ends it, an ignored request comes back once. The count is kept on this computer and never sent.

### Changed

- The support link moved from the title bar into About.
- **Password dialog**: the file named, a button to show the password, and a wrong password said in red.
- **Find and redact** ticks phone numbers by default.
- **Properties** sums up what the file carries and hides the empty rows; **Keep nothing** clears it all at once.
- The keyboard help of Redact, Crop, Draw and Place is folded; the download actions stay in view at the bottom of the
  result panel, and below 900 px wide the panel goes under the pages.
- A file opened without its password says so, in a red band, instead of being called unreadable.

### Fixed

- **Draw** showed a blank sheet instead of the page.
- The Redact button of Find and redact was in English in every language.

## [0.2.0] - 2026-11-08

### Added

- **Draw** rectangles, arrows and highlights on a page, written into its content.
- **Open password-protected PDFs** (RC4 and AES, by qpdf compiled to WebAssembly), **protect the result** with a password (AES-256) and **repair damaged files** from the pages that can still be read.
- **Reverse** the order of the selected pages, and **interleave** them one file at a time (the fronts and backs of a scan).
- **One PDF per file**: the same changes and settings on many files, in a ZIP with a report.
- **Drag with a finger or a pen**: a long press starts the drag of a page or a file row.
- **Crop** the selected pages, keeping or destroying what is outside, and put the result on **A4 or Letter** with a margin; links and comments move with the content.
- **Turn by any angle** and **mirror** the selected pages.
- **Bates numbers** that go on across the parts, and **stamps** (a framed text or an image) at a position.
- **Letterhead**: the first page of a PDF under or over every page, or a range, with an opacity.
- **Flatten** the form fields and comments into the pages, an option of Properties.
- **Bookmarks** of the files are kept in the result, under the name of each file when there are several (never with a redaction).

### Changed

- A file that the two PDF readers count differently is rebuilt from the pages both can read, instead of being refused.

### Fixed

- A horizontal swipe on a touchpad no longer leaves the page, and the work with it.
- The large view no longer closes by itself when it is drawn again.

## [0.1.0] - 2026-11-06

First release. One screen, in nine languages, with no account, no permission and no network request.

### Added

- **Files and pages**: PDF files and photos dropped together, a Files view and a Pages view over the same document;
  select, rotate, hide, reorder, insert, duplicate, add a blank page; undo and redo; everything from the keyboard.
- **Cut**: scissors between pages, cut every N pages, at the chapters, after blank pages or under a size, a ZIP of the parts.
- **Large view** of a page, by double click or V, and a size slider for the thumbnails.
- **Preview** of the result, and a before and after for the compression.
- **Redact**: rectangles drawn or placed with the keyboard, find and redact (e-mail, IBAN, card, phone, words). A
  redacted page becomes a picture, and the output is a new document without the metadata of the source. Links inside a
  document are removed from the result, so that none can carry a redacted or hidden page along.
- **Sign and add text**, **fill a form**, **numbers, header, footer and watermark** (text or image).
- **Photos to PDF** and **pages to images**, **extract text** in reading order, **hide blank pages**.
- **Compression** in three levels and a report of the **properties** a file carries.

[Unreleased]: https://github.com/kodetix-fr/oblitero/compare/v0.3.0...HEAD
[0.3.0]: https://github.com/kodetix-fr/oblitero/compare/v0.2.2...v0.3.0
[0.2.2]: https://github.com/kodetix-fr/oblitero/compare/v0.2.1...v0.2.2
[0.2.1]: https://github.com/kodetix-fr/oblitero/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/kodetix-fr/oblitero/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/kodetix-fr/oblitero/releases/tag/v0.1.0
