# Phuck QR 1.5.0

## New
- **Quick looks.** Eight one-click styles — Classic, Arcade, Bubblegum, Slime, Cyber, Sunset, Comic, Grape. Each one is tested to scan clean.
- **Fix it for me.** Appears only when a design won't scan or is tight. It makes the smallest changes it can, re-checks after each one, and says what it changed. It keeps your colours where it can (it deepens them rather than throwing them out).
- **Decode reads like a person.** Wi-Fi codes show the network and password, contact cards show name, company, phone and email, events show what and when.
- **Batch Stop button**, and the ZIP keeps whatever was finished.
- **Double-click a `.phuckqr` file** in Finder to open it in the Mac app.
- About a quarter of the size: the single-file app went from 3.5 MB to about 0.85 MB.

## Fixed
- Keyboard shortcuts (⌘⇧S, ⌘P) could export a code that had failed the scan check. Every export now goes through the same check.
- Turning on Private session deleted every saved project without asking. It now just stops writing anything new and switches itself off when the app closes.
- A project file from someone else could switch your activity history on or change your Office/Home mode. It now only carries the design.
- Broken or hand-edited settings could crash the app on launch. Bad values now fall back to the defaults.
- Long captions ran off the edge of the code. They now shrink to fit in every frame.
- Captions didn't appear at all with the "Rounded plate" frame.
- Non-square logos were squashed into a square. They keep their shape now, in PNG, SVG and PDF.
- PDF captions with accents or curly quotes came out garbled ("CafÃ©"). They print correctly now.
- Office mode still printed "PHUCK QR" in PDF footers and batch file names.
- Corner eyes the same colour as the background weren't counted in the contrast check.
- Contact cards with only a company name had no display name.
- Calendar events broke if the time included seconds, and an end time before the start was kept.
- Batch CSV: quoted cells with line breaks, Excel's byte-order mark, a lone `url` header line and `url,name` column order are all handled. The manifest can't be turned into spreadsheet formulas by a payload starting with `=`.
- Batch rows of different heights overlapped on the contact sheet.
- Dropping a file outside a drop zone replaced the whole app with that file.
- Choosing the same file twice in a row did nothing.
- The export buttons flickered on every keystroke.
- A `$` in the source could silently break the build of the single-file app.

## Mac app
- Added Edit and Window menus. Copy, Paste, Select All and ⌘W now work, and ⌘V can paste an image to decode.
- "Choose image…", the decode picker, CSV picker and project picker now open a real Open panel (they did nothing before).
- Copy image and Copy payload go straight to the Mac clipboard.
- Saving over an existing file now works (the old one goes to the Trash).
- The title bar follows Office mode.
