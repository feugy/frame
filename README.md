# Frame

Frame is a web app to make image compositions (grids) for Instagram.

- Project list: the first card creates a project; the "⋯" menu of a project renames it (in place) or deletes it.
- Format 1:1 (1080 × 1080) or 4:5 (1080 × 1350).
- One editor, without modes. The left column shows the images, then the saved layouts ("Mises en page"); each panel takes the height of its content, a full panel takes the space that the other one leaves, two full panels share the height equally and their lists scroll, and the icon at the right of the "Images" title adds images.
  - No selected area: the right panel and the gestures (drag, wheel, pinch, two fingers) change the grid. The grid cells show.
  - A selected area (click): the right panel changes the area (image, text, paragraph, background), and the gestures change its image. A second click on the area, a click in the margin or Escape clears the selection.
- Grid of 1 to 6 columns and 1 to 6 rows. One image for each area. The selected area shows arrows on its 4 sides: they grow or shrink it by one cell in that direction. An area that it cuts keeps the rest of its cells; the freed cells become new empty areas. Each image stays with its area.
- Spacing (gap), margin, border width, corner radius, page background color and border color. Each slider has an editable value with its unit (px, %, °). The border color fills the border only (nothing when its width is 0).
- All colors (page background, border, area, text) have an opacity, 0 to 100 % (the native color picker has no opacity in Chrome and Firefox). Colors are saved as `#rrggbb` or `#rrggbbaa`. A transparent area shows the page background; a transparent page stays transparent in WebP and PNG, and becomes white in JPEG (and in the project preview). The editor shows a checkerboard under the transparent parts.
- Global rotation, zoom (10 % to 400 %) and position of the grid. The image edges cut the grid.
- The same "Transformation" actions for an image and for the grid: −90°, +90°, horizontal and vertical mirror, "Couvrir" (fill), "Ajuster" (show all), "Centrer". For the grid, a mirror changes the places of the areas; each image stays with its area and is not mirrored.
- Layers panel (left column, between the images and the layouts): the layers from the top one down. Each row has a handle (drag to change the order), an eye (show / hide), the name (click: active layer; double-click: rename), the opacity in %, a lock and a "⋯" menu (rename, duplicate, up, down, delete; not the last layer). The "+" adds a layer over the active one: "Image seule" (one area on the whole image, without margin nor border, on a transparent background) or a layout. Each layer has its own color (the first free one of 8 colors, given at its creation and saved with it): the row of the active layer has a frame of this color (its grid or one of its areas is selected). On the composition, a selected area has a line of its layer color, and the grid has none; without a selected area, the grid of the active layer has a dashed line of its color 2 px out of its visible part, as a slot (its grid cut by the image edges; on the image edge, the line goes out of the image). The hover and text lines take this color too. Every change can be undone. A click on the composition activates the top layer with a visible pixel under the pointer (hidden and locked layers do not count; the empty areas of the active layer count), and selects its area under the pointer. A locked or hidden active layer does not react to the gestures on the composition (drag, wheel, pinch, double-click); the panels still change it.
- Image list: the "⋯" menu of an image shows its name and size, downloads it ("Télécharger": the stored file, with the original name and the stored extension; a SVG downloads as WebP) or deletes it.
- Layout templates, shared by all projects: the "+" of the panel saves the grid of the active layer as a new template, whose name opens for edition; a click applies a template to the active layer (a copy: the project and the template are not linked). When no template has the layout of the project (the layout was changed), a dialog first asks to save it: "Oui" saves it as a new template ("Mise en page 1", "Mise en page 2"…), then applies the other one. The "⋯" menu of a template renames it, saves the current layout in it ("Enregistrer"), duplicates it (the copy opens for a new name) or deletes it (not the last one); "Annuler" in the message undoes a save or a delete. The template with the same layout as the project has a blue frame. A new storage starts with three starter templates ("Classique 3 × 3", "Portrait 3 × 4", "Carré 2 × 2"), saved once: deleted starter templates do not come back.
- The same image can be in several areas, each with its own crop: drag it from the image list to each area.
- Each area can have a plain color (seen where the image does not cover the area, and under the text) and a text over its image. The text edits on the composition: the + of the "Texte" group adds it, a click on the text (or a double-click on the area) edits it. The area color is a line of the "Case" group, under the image name (a paint bucket icon, the color, its opacity); without color, the area is transparent. "Texte" group: font, size (a field, numbers above 0 only), bold, italic, underline, line through, all capitals (the content keeps its case), color, letter spacing. A new text is not bold. "Paragraphe" group: line alignment, position of the text block (3 x 3 points), line height, distance to the edges of the area. 10 self-hosted fonts (Fontsource): Inter, Montserrat, Oswald, Bebas Neue, Playfair Display, Cormorant Garamond, Caveat, Dancing Script, Pacifico, Space Mono. The list (a custom listbox: a native select shows its open list without the font of the options) shows each font name in its font. An area without image, with a color and a text, makes a text card.
- Crop each image: pan (drag), zoom from 10 % to 800 % (wheel, pinch or slider; 100 % covers the area; under 100 %, the image can go out of its area, its center stays in it), rotate by any angle (slider, field, two fingers, Option + arrows), horizontal and vertical mirror, "Couvrir" (fill the area), "Ajuster" (show the whole image), "Centrer".
- Undo and redo.
- Save a project and open it again later. A project (version 3) has a format (1:1 or 4:5) and a stack of layers, from the bottom up. Each layer is a grid with its areas, style, background and transform, and has a name, a visibility, a lock and an opacity. The editor works on one layer at a time (the active layer). Projects of version 2 (one grid) open with one layer; projects of version 1 (fixed 3 × 3 grid) open as a 3 × 3 layer. Templates have no format: they take the format of the project.
- Export as WebP (default), JPEG or PNG, 1080, 1440 or 2160 px wide: the "Exporter" button of the header opens the export settings, in both modes.

## Editor shortcuts

| Action                  | Shortcut                      |
| ----------------------- | ----------------------------- |
| Save                    | ⌘S                            |
| Undo, redo              | ⌘Z, ⇧⌘Z                       |
| Move the selected image | Arrows (Shift: larger steps)  |
| Zoom the selected image | + and -, or the wheel         |
| Turn the selected image | Option + ← / → (Shift: 0.1°)  |
| Move the grid           | Drag (no selected area)       |
| Zoom the grid           | Wheel or pinch (no selection) |
| Turn the grid           | Two fingers (no selection)    |
| Clear the selection     | Escape                        |

## Stack

- SvelteKit 3, Svelte 5, Tailwind CSS 4, TypeScript.
- `@sveltejs/adapter-vercel` (Node.js 26, region `cdg1`).
- Storage: local directory in development, private Vercel Blob store in production.

## Development

Requires Node.js 26 (see `.node-version`) and pnpm 12.

```sh
pnpm install
pnpm dev
```

Without `BLOB_STORE_ID`, or with `FRAME_STORAGE=local`, the app writes data to `.frame-data/`.

Other commands:

| Command       | Purpose                     |
| ------------- | --------------------------- |
| `pnpm check`  | Type check                  |
| `pnpm test`   | Unit tests                  |
| `pnpm format` | Format the code with oxfmt  |
| `pnpm build`  | Production build for Vercel |

## Configuration

See `.env.example`.

| Variable                  | Purpose                                               |
| ------------------------- | ----------------------------------------------------- |
| `BLOB_STORE_ID`           | Vercel Blob store id. Enables Blob storage (OIDC).    |
| `BLOB_WEBHOOK_PUBLIC_KEY` | Public key for presigned browser uploads.             |
| `FRAME_STORAGE`           | Optional. Force `local` or `blob`.                    |
| `FRAME_DATA_DIR`          | Optional. Local storage directory.                    |
| `APP_PASSWORD`            | Optional. Password for the app. Use it in production. |

## Storage layout

```
projects/<projectId>/project.json        project data
projects/<projectId>/preview.jpg         480 px preview for the project list
projects/<projectId>/images/<imageId>.jpg|.webp|.png
templates/<templateId>.json              saved layout templates (shared by all projects)
templates/seeded.json                   marker: the starter templates were saved once
```

The browser decodes each image, applies the EXIF orientation, limits the longest side to 4096 px and encodes it as JPEG. An image with transparency (PNG, WebP, AVIF…) is encoded as WebP (PNG when the browser cannot encode WebP), so it keeps its transparency. A SVG becomes a WebP image with its longest side at 4096 px: it stays sharp, and the app never serves a SVG (a SVG can hold scripts). This also removes the metadata (for example GPS data).

In Blob mode, the server authenticates to Vercel Blob with OIDC: the SDK pairs `BLOB_STORE_ID` with the short-lived `VERCEL_OIDC_TOKEN`. No long-lived secret is necessary. The browser uploads the images directly to Vercel Blob with a presigned URL from `/api/upload` (`handleUploadPresigned`). Thus the size limit of Vercel functions does not apply. The app reads the private blobs through `/api/files/...`.

When you save a project, the server deletes the images that the project does not use any more and that are older than 30 minutes.

## Deploy to Vercel

1. Create a Vercel project from this directory (`vercel link`, or import the Git repository).
2. In the project, open Storage, create a Blob store with **private** access and connect it to the project with OIDC. Vercel adds `BLOB_STORE_ID` and `BLOB_WEBHOOK_PUBLIC_KEY`. Do not add a read-write token.
3. Add `APP_PASSWORD`.
4. Deploy (`vercel deploy --prod`, or push to the Git repository).

## Code map

| Path                                      | Content                                            |
| ----------------------------------------- | -------------------------------------------------- |
| `src/lib/project.ts`                      | Data model, templates, defaults, validation        |
| `src/lib/grid.ts`                         | Merge, split and resize of the grid areas          |
| `src/lib/layout.ts`                       | Grid geometry, global transform, crop math         |
| `src/lib/render.ts`                       | Canvas render, for the preview and the export      |
| `src/lib/client/editor.svelte.ts`         | Editor state, history, upload, save, export        |
| `src/lib/client/drag.svelte.ts`           | Pointer drag and drop (mouse and touch)            |
| `src/lib/components/`                     | Composer (canvas), Library, Inspector, LayoutPanel |
| `src/lib/server/storage.ts`               | Local and Vercel Blob storage                      |
| `src/lib/server/projects.ts`              | Project read, write, list, delete                  |
| `src/lib/server/templates.ts`             | Template read, write, list, delete                 |
| `src/routes/api/`                         | HTTP API                                           |
| `src/hooks.server.ts`, `src/routes/login` | Optional password protection                       |
