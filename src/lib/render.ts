import { innerRect, placement, type Rect, slotRects } from './layout'
import { BASE_SIZE, type Project, type Slot } from './project'

export type Drawable = HTMLImageElement | ImageBitmap | HTMLCanvasElement

export interface RenderOptions {
	/** Output size in pixels (square). */
	size: number
	/** Draw a placeholder in empty slots (editor only). */
	placeholders?: boolean
	/** Show the hidden part of this slot's image (crop context). */
	ghostSlot?: number | null
}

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
	if (slot.crop.flip) ctx.scale(-1, 1)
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
	const { size } = options
	const unit = size / BASE_SIZE
	const { style } = project
	const rects = slotRects(project.big, style, size)
	const assets = new Map(project.images.map((image) => [image.id, image]))

	ctx.save()
	ctx.imageSmoothingEnabled = true
	ctx.imageSmoothingQuality = 'high'
	ctx.fillStyle = style.background
	ctx.fillRect(0, 0, size, size)

	project.slots.forEach((slot, index) => {
		const rect = rects[index]
		const asset = slot.imageId ? assets.get(slot.imageId) : undefined
		const image = slot.imageId ? images.get(slot.imageId) : undefined
		const radius = style.radius * unit

		if (!asset) {
			if (!options.placeholders) return
			ctx.save()
			roundedPath(ctx, rect, radius)
			ctx.fillStyle = 'rgba(127, 127, 127, 0.12)'
			ctx.fill()
			ctx.setLineDash([8 * unit, 6 * unit])
			ctx.lineWidth = Math.max(1, 2 * unit)
			ctx.strokeStyle = 'rgba(127, 127, 127, 0.55)'
			ctx.stroke()
			ctx.restore()
			return
		}

		const frame = innerRect(rect, style, size)
		const border = frame.x - rect.x

		ctx.save()
		roundedPath(ctx, rect, radius)
		ctx.fillStyle = style.borderColor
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
	if (ghost !== null && ghostSlot && ghostImage && ghostAsset) {
		const frame = innerRect(rects[ghost], style, size)
		const border = frame.x - rects[ghost].x
		ctx.save()
		ctx.globalAlpha = 0.35
		drawImage(ctx, ghostImage, ghostSlot, ghostAsset, frame)
		ctx.restore()
		ctx.save()
		roundedPath(ctx, frame, style.radius * unit - border)
		ctx.clip()
		drawImage(ctx, ghostImage, ghostSlot, ghostAsset, frame)
		ctx.restore()
	}
	ctx.restore()
}

/** Renders the composition into a new canvas of the given size. */
export function renderToCanvas(
	project: Project,
	images: ReadonlyMap<string, Drawable>,
	size: number
): HTMLCanvasElement {
	const canvas = document.createElement('canvas')
	canvas.width = size
	canvas.height = size
	const ctx = canvas.getContext('2d')
	if (!ctx) throw new Error('Canvas is not available')
	renderComposition(ctx, project, images, { size })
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
