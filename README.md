# PaneBloom

PaneBloom is an offline, drag-and-drop UI builder. Design a control panel once, try its buttons and sliders, then export editable **HTML, React, WPF XAML or Avalonia AXAML**.

**[Download ZIP](https://github.com/ByteGath/PaneBloom/archive/refs/heads/main.zip)** · [Example designs](examples) · [Export formats](#using-the-output) · [MIT license](LICENSE)

Extract the whole ZIP and open `index.html` in Chrome or Edge. No account, server or installation required.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/editor.png">
  <img src="docs/demo.gif" alt="A Voice chat switch is added to the mixer, tested in Preview and used in the exported HTML file offline.">
</picture>

[Watch the 24-second MP4](https://github.com/ByteGath/PaneBloom/raw/refs/heads/main/docs/demo.mp4) · [Still image](docs/editor.png) · [Report a bug](https://github.com/ByteGath/PaneBloom/issues/new?template=bug_report.yml) · [Suggest a feature](https://github.com/ByteGath/PaneBloom/issues/new?template=feature_request.yml) · [Contribute a fix](CONTRIBUTING.md)

## First run

To follow the demo, open **Studio mixer** and remove **Monitor audio** from the layers list. The recording starts with that space free. Drag in a **Switch**, stretch it to match the sliders and click **Center horizontally** under **Layout**. Set the label to **Voice chat** and choose **Headphones** as its icon.

1. Click the mixer panel and move **Lens**. Select a slider and edit its label or starting level.
2. Drag a component onto the artboard. Drag the selection handles to resize it. Use the layers list to select, hide, lock or reorder an item.
3. Press **P** to try the controls. **Esc** takes you back to the design. Preview values reset when you leave. The studio example never records audio or starts another app.
4. Use **Save design** or **Ctrl+S** to keep an editable `.panebloom.json` file. Use **Export code** to get the finished view.

The flower opens the template gallery. The project name opens the file menu. The three [sample designs](examples) use only synthetic content. For a single-file build you can move by itself, see [Development](#development).

## Find a layer

Press **L** or click the magnifier beside **Layers**. Search by name, text or component type. In Studio mixer, try `slider` to see both volume controls under their panel, or `game slider` to find just one. Hidden and locked layers stay searchable.

Press **Enter** to select the first match, or use **↑** and **↓** to pick one first. **Esc** closes the search without changing the selection. Press **2** to zoom to the selected layer, including a panel’s visible children. Press **0** to fit the entire artboard.

## Align a layer

Select a layer and look under **Properties → Layout**. The first three buttons position it horizontally and the last three position it vertically. For example, choose **Center horizontally** and **Center vertically** to put a panel in the middle of the artboard.

A control inside a panel aligns to that panel. Moving a panel keeps its controls together and stops at the artboard boundary. The alignment buttons never resize a layer or change its text alignment. Undo works one move at a time.

Use the arrow keys to move a selection by one pixel. Hold **Shift** for larger steps. Holding a key makes one undoable move, even if it repeats many times. Tap the key separately for individual steps. Press **Esc** before releasing it to cancel the move.

## Reuse a style

1. Choose a layer, then click the eyedropper in **Properties** or press **Ctrl+Alt+C**.
2. Choose a second layer. Click the roller or press **Ctrl+Alt+V**. **Ctrl+Z** undoes the whole paste.

Only compatible properties transfer. A slider and a switch share accent colors and typography. A button and a text layer share typography, while the button keeps its background. Pasting never changes the label, icon, position, size of the layer, starting value or action.

The style stays in this tab until you copy another style or reload. PaneBloom leaves the system clipboard alone.

## Recover a local draft

If the open design is no longer saved, PaneBloom asks the browser to warn before a tab closes or reloads. This includes edits made with local drafts off. Browsers can suppress that prompt. Use **Ctrl+S** to download an editable copy of important work.

Click the save status at the bottom of Layers or open **Local draft** from the design menu. If autosave is paused, compare the canvas in this tab with the copy in browser storage.

- **Save design file** downloads the current canvas. **Download copy** keeps a separate copy of the stored data, even when the editor cannot read it.
- **Open draft** loads a readable stored copy into this tab. **Replace local draft** saves this tab's design over the copy you reviewed. If another tab changed it in the meantime, review the new copy first.
- If a draft is out of sync, save both copies, close other editor tabs and reopen the editor. If it still disagrees with the browser’s record, **Reset draft check** reconnects the record to the stored copy. It does not replace either design.
- If you see **Save not verified**, keep both downloads before reopening. One contains the design from before the save.

<details>
<summary>Compare the two copies</summary>

![The Local draft dialog with a separate thumbnail and download for each copy](docs/local-draft.png)

</details>

Deleting a panel that contains locked layers always asks for confirmation. You can undo the deletion.

## Settings

![PaneBloom Settings in Graphite with Iris switches, selection and interface size slider](docs/settings-graphite.png)

Open the gear or press **Ctrl+,**. Use **/** to search by setting or option. The editor and Settings start with **Graphite** and **Iris**. Change either in **Appearance** and both update together. Your artwork and exports keep their own colors.

Automatic sizing keeps tools at 100% below 1,600 CSS pixels of window width, 90% from 1,600 and 85% from 2,200. Set a fixed size from 75–125% if you prefer. The canvas starts at actual size and shrinks when needed. Press **0** to fit the available space or **1** for 100%.

Appearance, keyboard steps, snapping, layer grouping and export preferences are local to the browser. Restoring settings leaves the design and saved draft alone. Press **?** in Design mode for shortcuts.

## Using the output

| Target | How to use it |
| --- | --- |
| HTML | Open the page offline. Listen for `panebloom:change` on the document. The event’s `detail` carries `id` and `value`. |
| React | Import the default `PaneBloomView` component into a JSX project with React. Pass `onValueChange={(id, value) => handleChange(id, value)}` to receive changes. |
| WPF | Place the exported Viewbox in a WPF Window or UserControl. Connect named controls to your application logic. |
| Avalonia | Place the exported Viewbox in an Avalonia view with a control theme such as Fluent. Use the exported names to connect controls. |

The web exports include local interaction state. Toggle buttons can change labels, switches flip, text inputs accept editing and sliders change value. Native exports use platform controls. You provide application actions such as starting a recording.

If a layer is too small for the selected font, **Properties → Typography** shows the size used to fit it. The saved design keeps your original setting. Enlarge the layer to restore it. Long labels can still end in an ellipsis. Allow extra width when the entire label needs to be readable across different fonts and platforms.

## Scope of 0.1.8

- One design surface, up to 100 layers, with panels, text, inputs, buttons, sliders and switches. A panel can group controls one level deep.
- The canvas uses design pixels. Exports scale as a composition. They do not rearrange controls or introduce layout breakpoints.
- The original web lens displaces the built-in artwork around the panel edge. Built-in backgrounds never read screen contents. Native exports preserve vector artwork and translucent panels, with platform-specific control styling. They omit web refraction, backdrop blur and motion presets.
- The editor reopens its [JSON document format](docs/format.md). It does not parse arbitrary HTML, React or XAML into a design. Re-export to a separate file if you have edited generated code.

## Privacy

One draft is saved in browser storage when available and enabled. The draft stays in local storage. A separate revision number and content fingerprint in IndexedDB help detect competing saves across open tabs. The editor works without a network connection. It can differ between browsers and file locations. Keep a design file before moving the editor, updating an old copy or clearing browser data. Older versions do not participate in cross-tab coordination. Preview inputs stay in memory and are discarded when you leave Preview. Design values, including the starting text for an input, are part of exported code. Use sample values for demos.

Only open designs from sources you trust. Imported JSON is validated before replacing a project. Treat code and XAML from any other source as executable and review it before use.

## Contributing

**Issues and pull requests are welcome.** If a control behaves differently after export, [report the difference](https://github.com/ByteGath/PaneBloom/issues/new?template=bug_report.yml). A short set of steps using one of the samples is enough. For a missing feature, [tell us what you want to build](https://github.com/ByteGath/PaneBloom/issues/new?template=feature_request.yml).

Want to help? [Browse the issues](https://github.com/ByteGath/PaneBloom/issues) or [send a pull request](CONTRIBUTING.md). Small fixes, test cases, documentation and new examples all help. Please use made-up values in any files or screenshots you share.

## Development

Node.js 22 or newer builds the portable file with no additional packages. Python 3.10 or newer packages the examples and license.

```sh
node scripts/build.mjs
npm test
npm run package:local
```

The optional browser checks require the pinned development packages and a local Chromium or Chrome for Testing executable. Set `PANEBLOOM_BROWSER` to the executable path. Tests run headlessly with temporary profiles and block external page requests.

```sh
npm ci --ignore-scripts
npm run test:browser
npm run test:desktop
```

The [desktop checks](tests/desktop/README.md) use .NET 10, WPF on Windows, and Avalonia with a headless host. See [verification](docs/verification.md) for the coverage and limits of the first build.

[MIT license](LICENSE) · ByteGath
