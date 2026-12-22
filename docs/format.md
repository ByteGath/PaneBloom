# PaneBloom document v1

A .panebloom.json file stores a single artboard. All dimensions use design pixels. Coordinates are absolute from the top left of the artboard. Web and desktop hosts scale the whole composition uniformly. Use the same source dimensions for each target.

The root has format "panebloom", version 1, name, width, height, background and nodes. Width and height are integers in 240–2400. Background is "iris", "lagoon", "ember", "midnight" or "paper". Each node has the fields below, even when a control ignores a field.

| Field | Meaning |
| --- | --- |
| id | Unique ASCII identifier starting with a letter, then letters, digits or underscores, up to 40 characters |
| type | panel, text, button, slider, switch or input |
| name | Nonempty layer name, up to 64 characters |
| parent | Empty string for a root node or the id of a preceding panel. Panels are always root nodes |
| x, y, w, h | Integers. The node is contained in the artboard. Grouping does not clip children |
| text | Text content, control label, or initial text in an input |
| altText | Alternate button label when pressed, or placeholder for an empty input |
| icon | none, mixer, gamepad, mic, volume, headphones, record, play, moon, sun, bolt, check or star |
| fill, color, borderColor | Six-digit CSS hex with a leading #. Fill is the background or track accent. Color is the text color |
| opacity, borderOpacity | Integers from 0 to 100. Opacity only affects fill |
| radius, blur, border, shadow | Corner radius in pixels, backdrop blur 0–48, outline width 0–4 and shadow intensity 0–100 |
| lens | 0–100. A panel can bend the sample artwork near the rim. The default is 0 if omitted. |
| size, weight, align | Font size 10–80 px, weight 400, 500, 600 or 700 and alignment left, center or right |
| motion | none, lift, glow or press |
| value | Slider value 0–100, integer |
| on | Initial boolean value of a switch or toggle button |
| hidden, locked | Editor flags. Hidden nodes and children of hidden panels are omitted on export |

The nodes array is in paint order, back to front. Each panel precedes its contiguous children. Children move with their panel. Locked controls remain interactive in Preview. Each design can contain up to 100 nodes. Labels are plain text, never code, file paths or network resources.

## Code interface

Scripts use strict-mode closures attaching to globalThis.PB. Each script can be loaded in Node for testing. The editor supplies a validated document with hidden layers removed to each exporter. PB.nativeExport(doc, target) returns one complete XAML string for "wpf" or "avalonia". PB.webExport(doc, target) returns one string for "html" or "react". PB.iconPath(icon) supplies a trusted SVG path in a 24 × 24 view box, designed for a round line stroke. Record uses a filled red circle. PB.stops(background) returns an array of three opaque six-digit hex colors suitable for a diagonal native gradient fallback.
