# Verification

## 0.1.8

Tested on Windows with Node.js 24 and Chrome for Testing. The browser checks used separate temporary profiles with external page requests blocked.

- All 40 Node tests passed. An imported text field with an icon value retains it in the saved design. Its HTML, React, WPF and Avalonia output matches an otherwise identical input with no icon.
- The browser runner reported 51 passes for each of the source editor, the portable HTML file and the extracted ZIP. New cases check draft deletion before a storage event arrives, conflicting edits in two tabs followed by Undo, saving and reopening a design file, identical edits from another tab and unsaved edits with local drafts off. A page can request a warning, but the browser controls whether it shows the dialog.
- WPF and Avalonia each rendered and exercised nine generated fixtures. The minimum-size inputs carried icon values. Both hosts checked the input padding and text editing. Native platform themes and font rendering can still vary.
- These checks did not cover Safari, Firefox or physical touchscreens.

## Earlier verification for 0.1.7

The 0.1.7 editor was checked locally on Windows with Node.js 24, Brave and Edge. The editor works offline.

### What ran

- 39 Node tests covered the document model, draft storage and four code exporters. They included group movement, Unicode, undo and redo, invalid inputs, literal strings, event wiring, and exclusions for hidden controls.
- 43 browser scenarios ran against the extracted portable ZIP and the source entry point. The tests block external HTTP requests. They exercised editing, grouping and visibility, file import and export, compiled React, web interactions, lens pixels, settings, search, confirmations and mobile controls. The palette test checks all 15 theme and accent combinations, keyboard focus, primary actions and unchanged artwork.
- Type sizing tests check that the Properties readout reflects the displayed size and that resizing a layer restores its requested type size. The HTML checks cover narrow controls at two viewport sizes, empty labels, percentage readouts and keyboard interaction.
- Holding an arrow moves a group in a single undo step. Browser checks cover draft writes, repeated keys, cancellation, blur, separate taps and stopping at the artboard edge.
- Layer search tests cover panel context, hidden and locked layers, selection from the keyboard, the mobile drawer, zoom bounds and unchanged draft and undo history.
- Draft tests cover unreadable and unsupported data, simultaneous changes, stale confirmations, downloads, loss of storage access and locked child layers. The two-tab test deliberately makes two edits compete for the same draft. Other tests verify that a failed revision update keeps both copies available and that resetting a mismatched revision does not change the stored document. Older versions and tools that edit browser storage directly do not follow the same coordination protocol.
- Alignment checks cover the six positions, odd dimensions, moving groups near an edge, locked and hidden layers, and switching between a panel and the artboard. Browser cases exercise keyboard focus, repeated alignment, undo, redo and saved coordinates. They check the resulting layer position in rendered HTML and React and in the exported XAML and AXAML text.
- The [walkthrough](demo.gif) was captured from the portable editor. It adds a switch, resizes and centers it in the panel, edits the label and icon, tests Preview and downloads HTML. The downloaded file runs in a fresh browser context with external page requests blocked. Its slider and switch both emitted `panebloom:change` events. The pointer and step labels were added to the recording.
- The alignment row fit all seven simulated viewport widths from 320 to 3,840 CSS pixels on one PC. At 1,600 pixels the automatic interface size was 90%. At 2,560 and 3,840 it was 85%. The default 720-pixel artboard kept its width on all three.
- Style tests exercise all 36 layer combinations, including protected targets, undo and redo, unchanged labels and control values, and no access to the system clipboard. Resizing checks include rounded ends on odd-sized buttons.
- Nine fixtures ran through each of the two .NET 10 test hosts, WPF and Avalonia 12.2.2. They include example designs, a blank canvas, an empty-label toggle, text containing literal XAML-like expressions, a restyled panel, compact controls with long labels and minimum-size controls with oversized fonts. The hosts measure labels, icons and slider thumbs. They also check the space reserved for percentages and switches. They exercise control values and check the button’s active label. Both projects compiled without warnings.
- The package script restricts the ZIP to the editor, original examples, getting-started notes and license. The single-file editor uses its own scripts, CSS, icons and artwork. No React runtime, .NET assemblies, browser executables, third-party UI source, fonts or Git metadata are included in the portable package.

### What remains outside the checks

The native preview tests use a WPF render target and Avalonia Headless. A real application's theme, input handling and device scaling can affect the final appearance. No screen recorder was connected. The browser checks did not test Safari, Firefox or physical touch devices. A native window's background is not captured for refraction.

For reproduction commands, see the [project README](../README.md) and [desktop test notes](../tests/desktop/README.md).
