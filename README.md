# Frame

Frame is a web app to make image compositions (grids) for Instagram.

- Project list: the first card creates a project; the "⋯" menu of a project renames it (in place) or deletes it.
- Format 1:1 (1080 × 1080) or 4:5 (1080 × 1350).
- Two separate modes:
  - "Image" mode (`#image`): add, place and crop the images; edit the texts and colors of the areas. The grid does not change. The left panel shows the image list.
  - "Mise en page" mode (`#mise-en-page`): change the grid. The images are faded; the image of the selected area stands out. The left panel shows the template library.
  - A new project (and a project without images) opens in "Mise en page" mode: the layout comes first.
  - The URL anchor keeps the mode: it stays after a reload, and the browser back button goes to the previous mode.
- Grid of 1 to 6 columns and 1 to 6 rows. One image for each area. In "Mise en page" mode, click an area: the arrows on its 4 sides grow or shrink it by one cell in that direction. An area that it cuts keeps the rest of its cells; the freed cells become new empty areas. Each image stays with its area.
- Inner margin (gap), outer margin, image border, corner radius, background color and border color. Each slider has an editable value with its unit (px, %, °).
- Global rotation, zoom and position of the grid. The image edges cut the grid.
- The same "Transformation" actions for an image and for the grid: −90°, +90°, horizontal and vertical mirror, "Couvrir" (fill), "Ajuster" (show all), "Centrer". For the grid, a mirror changes the places of the areas; each image stays with its area and is not mirrored.
- Layout templates, shared by all projects: a click applies a template to the project (a copy: the project and the template are not linked). The "⋯" menu of a template renames it, saves the current layout in it ("Enregistrer"), duplicates or deletes it; "Annuler" in the message undoes a save or a delete. The template with the same layout as the project has a blue frame. A new storage starts with three starter templates ("Classique 3 × 3", "Portrait 3 × 4", "Carré 2 × 2"), saved once: deleted starter templates do not come back.
- The same image can be in several areas, each with its own crop: drag it from the image list to each area.
- Each area can have a plain color (seen where the image does not cover the area, and under the text) and a text over its image. The text edits on the composition: the + of the "Texte" group adds it, a click on the text (or a double-click on the area) edits it. The color picker of the "Fond" group is on its title line. "Texte" group: font, size (- / + buttons), bold, italic, color, letter spacing. "Paragraphe" group: line alignment, position of the text block (3 x 3 points), line height, distance to the edges of the area. 4 self-hosted fonts: Inter, Playfair Display, Caveat, Oswald. An area without image, with a color and a text, makes a text card.
- Crop each image: pan (drag), zoom (wheel, pinch or slider), rotate by any angle (slider, field, two fingers, Option + arrows), horizontal and vertical mirror, "Couvrir" (fill the area), "Ajuster" (show the whole image), "Centrer".
- Undo and redo.
- Save a project and open it again later. Projects of version 1 (fixed 3 × 3 grid) open as a 3 × 3 layout.
- Export as WebP (default), JPEG or PNG, 1080, 1440 or 2160 px wide: the "Exporter" button of the header opens the export settings, in both modes.

## Editor shortcuts

| Action                  | Shortcut                     |
| ----------------------- | ---------------------------- |
| Save                    | ⌘S                           |
| Undo, redo              | ⌘Z, ⇧⌘Z                      |
| Move the selected image | Arrows (Shift: larger steps) |
| Zoom the selected image | + and -, or the wheel        |
| Turn the selected image | Option + ← / → (Shift: 0.1°) |
| Move the grid           | Drag (layout mode)           |
| Zoom the grid           | Wheel or pinch (layout mode) |
| Turn the grid           | Two fingers (layout mode)    |
| Clear the selection     | Escape                       |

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
projects/<projectId>/images/<imageId>.jpg
templates/<templateId>.json              saved layout templates (shared by all projects)
templates/seeded.json                   marker: the starter templates were saved once
```

The browser decodes each image, applies the EXIF orientation, limits the longest side to 4096 px and encodes it as JPEG. This also removes the metadata (for example GPS data).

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
