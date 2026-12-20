# Frame

Frame is a web app to make square 3 × 3 image compositions for Instagram.

- 6 images: 1 large image on 2 × 2 cells and 5 small images on 1 cell each.
- The large image can go in each of the 4 corners.
- Gap, outer margin, image border, corner radius, background color and border color.
- Drag an image to an other cell to swap the images.
- Crop each image: pan (drag), zoom (wheel, pinch or slider), rotate by any angle (slider, field, two fingers, Option + arrows), mirror, fill or fit.
- Undo and redo.
- Save a project and open it again later.
- Export as JPEG, PNG or WebP, 1080, 1440 or 2160 px.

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

| Path                                      | Content                                       |
| ----------------------------------------- | --------------------------------------------- |
| `src/lib/project.ts`                      | Data model, defaults, validation              |
| `src/lib/layout.ts`                       | Grid geometry and crop math                   |
| `src/lib/render.ts`                       | Canvas render, for the preview and the export |
| `src/lib/client/editor.svelte.ts`         | Editor state, history, upload, save, export   |
| `src/lib/client/drag.svelte.ts`           | Pointer drag and drop (mouse and touch)       |
| `src/lib/components/`                     | Composer (canvas), Library, Inspector         |
| `src/lib/server/storage.ts`               | Local and Vercel Blob storage                 |
| `src/lib/server/projects.ts`              | Project read, write, list, delete             |
| `src/routes/api/`                         | HTTP API                                      |
| `src/hooks.server.ts`, `src/routes/login` | Optional password protection                  |
