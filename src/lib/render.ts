import { areaRects, canvasSize, gridTransform, innerRect, placement, type Rect } from './layout'
import { BASE_SIZE, type Project, type Slot } from './project'

export type Drawable = HTMLImageElement | ImageBitmap | HTMLCanvasElement

export interface RenderOptions {
	/** Output width in pixels. The height comes from the format. */
	width: number
	/** Draw a placeholder in empty slots (editor only). */
	placeholders?: boolean
	/** Show the hidden part of this slot's image (crop context). */
	ghostSlot?: number | null
	/** Draw the other slots faded, so that this slot stands out (editor only). */
	focusSlot?: number | null
	/** Fill each area with this plain color instead of its image (editor layout mode). */
	solid?: string | null
}

/** Opacity of the slots that are not in focus. */
const FADED = 0.3

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

function roundedPath(ctx: Context, rect: Rect, radius: number) {
	ctx.beginPath()
	const r = Math.max(0, Math.min(radius, rect.w / 2, rect.h / 2))
	if (r > 0) ctx.roundRect(rect.x, rect.y, rect.w, rect.h, r)
	else ctx.rect(rect.x, rect.y, rect.w, rect.h)
}

function drawImage(
	ctx: Context,
	image: Drawable,
	slot: Slot,
	asset: { width: number; height: number },
	frame: Rect
) {
	const place = placement(asset, slot.crop, frame)
	ctx.translate(frame.x + place.cx, frame.y + place.cy)
	ctx.rotate((slot.crop.rotation * Math.PI) / 180)
	if (slot.crop.flip || slot.crop.flipY)
		ctx.scale(slot.crop.flip ? -1 : 1, slot.crop.flipY ? -1 : 1)
	const w = asset.width * place.scale
	const h = asset.height * place.scale
	ctx.drawImage(image, -w / 2, -h / 2, w, h)
}

/** Draws the composition. The same code renders the editor preview and the export. */
export function renderComposition(
	ctx: Context,
	project: Project,
	images: ReadonlyMap<string, Drawable>,
	options: RenderOptions
) {
	const { layout } = project
	const { width, height } = canvasSize(layout, options.width)
	const unit = width / BASE_SIZE
	const rects = areaRects(layout, width)
	const assets = new Map(project.images.map((image) => [image.id, image]))
	const radius = layout.radius * unit
	const grid = gridTransform(layout, width)

	ctx.save()
	ctx.imageSmoothingEnabled = true
	ctx.imageSmoothingQuality = 'high'
	ctx.fillStyle = layout.background
	ctx.fillRect(0, 0, width, height)

	// Global transform: the grid turns and scales around its center. The image edges cut it.
	ctx.translate(grid.centerX, grid.centerY)
	ctx.rotate(grid.angle)
	ctx.scale(grid.zoom, grid.zoom)
	ctx.translate(-width / 2, -height / 2)

	const focus = options.focusSlot ?? null
	project.slots.forEach((slot, index) => {
		const rect = rects[index]
		if (!rect) return
		const alpha = focus === null || focus === index ? 1 : FADED
		const asset = slot.imageId ? assets.get(slot.imageId) : undefined
		const image = slot.imageId ? images.get(slot.imageId) : undefined

		if (options.solid) {
			// Layout mode: the structure only (border, radius and a plain fill).
			const frame = innerRect(rect, layout, width)
			const border = frame.x - rect.x
			ctx.save()
			ctx.globalAlpha = alpha
			roundedPath(ctx, rect, radius)
			ctx.fillStyle = layout.borderColor
			ctx.fill()
			roundedPath(ctx, frame, radius - border)
			ctx.fillStyle = options.solid
			ctx.fill()
			ctx.restore()
			return
		}

		if (!asset) {
			if (!options.placeholders) return
			ctx.save()
			ctx.globalAlpha = alpha
			roundedPath(ctx, rect, radius)
			ctx.fillStyle = 'rgba(127, 127, 127, 0.12)'
			ctx.fill()
			ctx.setLineDash([8 * unit, 6 * unit])
			ctx.lineWidth = Math.max(1, 2 * unit) / grid.zoom
			ctx.strokeStyle = 'rgba(127, 127, 127, 0.55)'
			ctx.stroke()
			ctx.restore()
			return
		}

		const frame = innerRect(rect, layout, width)
		const border = frame.x - rect.x

		ctx.save()
		ctx.globalAlpha = alpha
		roundedPath(ctx, rect, radius)
		ctx.fillStyle = layout.borderColor
		ctx.fill()
		roundedPath(ctx, frame, radius - border)
		ctx.clip()
		if (image) drawImage(ctx, image, slot, asset, frame)
		ctx.restore()
	})

	const ghost = options.ghostSlot ?? null
	const ghostSlot = ghost === null ? undefined : project.slots[ghost]
	const ghostImage = ghostSlot?.imageId ? images.get(ghostSlot.imageId) : undefined
	const ghostAsset = ghostSlot?.imageId ? assets.get(ghostSlot.imageId) : undefined
	if (!options.solid && ghost !== null && ghostSlot && ghostImage && ghostAsset && rects[ghost]) {
		const frame = innerRect(rects[ghost], layout, width)
		const border = frame.x - rects[ghost].x
		ctx.save()
		ctx.globalAlpha = 0.35
		drawImage(ctx, ghostImage, ghostSlot, ghostAsset, frame)
		ctx.restore()
		ctx.save()
		roundedPath(ctx, frame, radius - border)
		ctx.clip()
		drawImage(ctx, ghostImage, ghostSlot, ghostAsset, frame)
		ctx.restore()
	}
	ctx.restore()
}

/** Renders the composition into a new canvas of the given width. */
export function renderToCanvas(
	project: Project,
	images: ReadonlyMap<string, Drawable>,
	width: number
): HTMLCanvasElement {
	const size = canvasSize(project.layout, width)
	const canvas = document.createElement('canvas')
	canvas.width = size.width
	canvas.height = size.height
	const ctx = canvas.getContext('2d')
	if (!ctx) throw new Error('Canvas is not available')
	renderComposition(ctx, project, images, { width })
	return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
	return new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(blob) => (blob ? resolve(blob) : reject(new Error('Export failed'))),
			type,
			quality
		)
	)
}
