# Verification for 0.1.0

Tested locally on Windows with Node.js 24, Chrome Headless Shell 151, the .NET 10 SDK, WPF and Avalonia 12.2.2. The release has no GitHub or hosting requirement.

## What ran

- 19 Node tests covered the document model and four code exporters. They included group movement, Unicode, undo and redo, invalid inputs, literal strings, event wiring, and exclusions for hidden controls.
- 13 browser scenarios ran against the extracted portable ZIP and the source entry point. The tests block external HTTP requests. They exercised editing, grouping and visibility, file import and export, compiled React, web interactions, lens pixels, settings, search, confirmations and mobile controls. The palette test checks all 15 theme and accent combinations, keyboard focus, primary actions and unchanged artwork.
- The [walkthrough](demo.gif) was captured from the portable editor. It adds and resizes a switch, edits the label and icon, tests Preview and downloads HTML. The downloaded file runs in a fresh browser context with external page requests blocked. Its slider and switch both emitted `panebloom:change` events. The pointer and step labels were added to the recording.
- The display sweep used browser viewports from 320 to 3,840 CSS pixels wide. At 1,920 pixels the automatic interface size was 90%. At 2,560 and 3,840 it was 85%. The default 720-pixel artboard kept its width on all three. This used viewport emulation on one PC.
- The native checks ran six fixtures through each of the two .NET test hosts. They include example designs, a blank canvas, an empty-label toggle and text containing literal XAML-like expressions. The hosts load and arrange native controls and exercise their values. Both projects compiled without warnings.
- The package script restricts the ZIP to the editor, original examples, getting-started notes and license. The single-file editor uses its own scripts, CSS, icons and artwork. No React runtime, .NET assemblies, browser executables, third-party UI source, fonts or Git metadata are included in the portable package.

## What remains outside the checks

The native preview tests use a WPF render target and Avalonia Headless. A real application's theme, input handling and device scaling can affect the final appearance. No screen recorder was connected. The browser checks did not test Safari, Firefox or physical touch devices. A native window's background is not captured for refraction.

For reproduction commands, see the [project README](../README.md) and [desktop test notes](../tests/desktop/README.md).
