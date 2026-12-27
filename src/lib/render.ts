import { isTransparent } from './color'
import { areaRects, canvasSize, gridTransform, innerRect, placement, type Rect } from './layout'
import {
	BASE_SIZE,
	type Format,
	hasContent,
	type ImageAsset,
	type Layer,
	type Project,
	type Slot,
	type SlotText
} from './project'
import { DECORATION_THICKNESS, layoutText, textFont, UNDERLINE_OFFSET } from './text'

export type Drawable = HTMLImageElement | ImageBitmap | HTMLCanvasElement

export interface RenderOptions {
	/** Output width in pixels. The height comes from the format. */
	width: number
	/** Id of the layer in edition: the options below apply to its slots only (editor only). */
	activeLayer?: string | null
	/** Draw a placeholder in empty slots (editor only). */
	placeholders?: boolean
	/** Show the hidden part of this slot's image (crop context). */
	ghostSlot?: number | null
	/** Draw the other slots and the other layers faded, so that this slot stands out. */
	focusSlot?: number | null
	/** Do not draw the text of this slot: the editor shows it in an editable field. */
	hiddenText?: number | null
}

/** Opacity of the slots that are not in focus. */
const FADED = 0.3

type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Adds a rectangle with round corners to the current path. */
function addRounded(ctx: Context, rect: Rect, radius: number) {
	const r = Math.max(0, Math.min(radius, rect.w / 2, rect.h / 2))
	if (r > 0) ctx.roundRect(rect.x, rect.y, rect.w, rect.h, r)
	else ctx.rect(rect.x, rect.y, rect.w, rect.h)
}

function roundedPath(ctx: Context, rect: Rect, radius: number) {
	ctx.beginPath()
	addRounded(ctx, rect, radius)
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

/** Draws the text of a slot. The caller clips to the frame. */
function drawText(ctx: Context, text: SlotText, frame: Rect, unit: number) {
	ctx.save()
	ctx.font = textFont(text, unit)
	if ('letterSpacing' in ctx) ctx.letterSpacing = `${text.letterSpacing * unit}px`
	ctx.fillStyle = text.color
	ctx.textAlign = 'left'
	// Same vertical place as CSS (the editable text): the font box (ascent + descent) is centered
	// in the line, so the baseline is (ascent - descent) / 2 under the middle of the line.
	ctx.textBaseline = 'alphabetic'
	const metrics = ctx.measureText('')
	const baseline = (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2
	// Underline and line through: the canvas does not draw them. Same place and thickness as the
	// CSS of the editable text (text-underline-offset, text-decoration-thickness); the line
	// through is at the middle of the x height.
	const size = text.size * unit
	const thickness = Math.max(1, size * DECORATION_THICKNESS)
	const middle = ctx.measureText('x').actualBoundingBoxAscent / 2
	for (const line of layoutText(text, frame, unit, (value) => ctx.measureText(value).width)) {
		const y = line.y + baseline
		ctx.fillText(line.text, line.x, y)
		if (!line.text || (!text.underline && !text.strike)) continue
		const width = ctx.measureText(line.text).width
		if (text.underline) ctx.fillRect(line.x, y + size * UNDERLINE_OFFSET, width, thickness)
		if (text.strike) ctx.fillRect(line.x, y - middle - thickness / 2, width, thickness)
	}
	ctx.restore()
}

/** Draws the composition: the layers from the bottom up. The same code renders the editor
 * preview and the export. */
export function renderComposition(
	ctx: Context,
	project: Project,
	images: ReadonlyMap<string, Drawable>,
	options: RenderOptions
) {
	const assets = new Map(project.images.map((image) => [image.id, image]))
	ctx.save()
	// The previous render goes: a transparent background leaves the pixels transparent (WebP, PNG).
	ctx.setTransform(1, 0, 0, 1, 0, 0)
	ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
	ctx.restore()
	const focus = options.focusSlot ?? null
	for (const layer of project.layers) {
		if (!layer.visible || layer.opacity <= 0) continue
		const active = layer.id === options.activeLayer
		// A slot in focus fades the other layers too.
		const opacity = layer.opacity * (!active && focus !== null ? FADED : 1)
		const draw = (target: Context) =>
			renderLayer(
				target,
				layer,
				project.format,
				assets,
				images,
				active ? options : { width: options.width }
			)
		if (opacity >= 1) {
			draw(ctx)
			continue
		}
		// The layer opacity applies to the whole layer: draw it apart, then with its opacity.
		const apart = new OffscreenCanvas(ctx.canvas.width, ctx.canvas.height)
		const apartContext = apart.getContext('2d')
		if (!apartContext) continue
		apartContext.setTransform(ctx.getTransform())
		draw(apartContext)
		ctx.save()
		ctx.setTransform(1, 0, 0, 1, 0, 0)
		ctx.globalAlpha = opacity
		ctx.drawImage(apart, 0, 0)
		ctx.restore()
	}
}

/** Draws a layer: its background, then its grid. */
function renderLayer(
	ctx: Context,
	layer: Layer,
	format: Format,
	assets: ReadonlyMap<string, ImageAsset>,
	images: ReadonlyMap<string, Drawable>,
	options: RenderOptions
) {
	const { layout, slots } = layer
	const { width, height } = canvasSize(format, options.width)
	const unit = width / BASE_SIZE
	const rects = areaRects(layout, format, width)
	const radius = layout.radius * unit
	const grid = gridTransform(layout, format, width)

	ctx.save()
	ctx.imageSmoothingEnabled = true
	ctx.imageSmoothingQuality = 'high'
	if (!isTransparent(layout.background)) {
		ctx.fillStyle = layout.background
		ctx.fillRect(0, 0, width, height)
	}

	// Global transform: the grid turns and scales around its center. The image edges cut it.
	ctx.translate(grid.centerX, grid.centerY)
	ctx.rotate(grid.angle)
	ctx.scale(grid.zoom, grid.zoom)
	ctx.translate(-width / 2, -height / 2)

	const focus = options.focusSlot ?? null
	slots.forEach((slot, index) => {
		const rect = rects[index]
		if (!rect) return
		const alpha = focus !== null && focus !== index ? FADED : 1
		const asset = slot.imageId ? assets.get(slot.imageId) : undefined
		const image = slot.imageId ? images.get(slot.imageId) : undefined

		if (!hasContent(slot) || (slot.imageId && !asset && !slot.fill && !slot.text)) {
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
		// The border color fills the border only: the ring between the area and its frame.
		if (border > 0 && !isTransparent(layout.borderColor)) {
			ctx.beginPath()
			addRounded(ctx, rect, radius)
			addRounded(ctx, frame, radius - border)
			ctx.fillStyle = layout.borderColor
			ctx.fill('evenodd')
		}
		roundedPath(ctx, frame, radius - border)
		ctx.clip()
		if (slot.fill) {
			ctx.fillStyle = slot.fill
			ctx.fillRect(frame.x, frame.y, frame.w, frame.h)
		}
		if (image && asset) {
			ctx.save()
			drawImage(ctx, image, slot, asset, frame)
			ctx.restore()
		}
		if (slot.text && options.hiddenText !== index) drawText(ctx, slot.text, frame, unit)
		ctx.restore()
	})

	const ghost = options.ghostSlot ?? null
	const ghostSlot = ghost === null ? undefined : slots[ghost]
	const ghostImage = ghostSlot?.imageId ? images.get(ghostSlot.imageId) : undefined
	const ghostAsset = ghostSlot?.imageId ? assets.get(ghostSlot.imageId) : undefined
	if (ghost !== null && ghostSlot && ghostImage && ghostAsset && rects[ghost]) {
		const frame = innerRect(rects[ghost], layout, width)
		const border = frame.x - rects[ghost].x
		ctx.save()
		ctx.globalAlpha = 0.35
		drawImage(ctx, ghostImage, ghostSlot, ghostAsset, frame)
		ctx.restore()
		ctx.save()
		roundedPath(ctx, frame, radius - border)
		ctx.clip()
		ctx.save()
		drawImage(ctx, ghostImage, ghostSlot, ghostAsset, frame)
		ctx.restore()
		// The text stays over the image while the crop changes.
		if (ghostSlot.text && options.hiddenText !== ghost) drawText(ctx, ghostSlot.text, frame, unit)
		ctx.restore()
	}
	ctx.restore()
}

/** Width of the drawing that finds the layer under a point. */
const HIT_WIDTH = 270

/**
 * The top layer with a visible pixel at a point (x and y from 0 to 1 of the image), or null.
 * Hidden, locked and fully transparent layers do not count. The empty areas of the active layer
 * count: the editor shows them.
 */
export function layerAt(
	project: Project,
	images: ReadonlyMap<string, Drawable>,
	point: { x: number; y: number },
	activeLayer: string | null
): string | null {
	const size = canvasSize(project.format, HIT_WIDTH)
	const canvas = new OffscreenCanvas(size.width, size.height)
	const ctx = canvas.getContext('2d', { willReadFrequently: true })
	if (!ctx) return null
	const assets = new Map(project.images.map((image) => [image.id, image]))
	const x = Math.min(size.width - 1, Math.max(0, Math.floor(point.x * size.width)))
	const y = Math.min(size.height - 1, Math.max(0, Math.floor(point.y * size.height)))
	for (const layer of [...project.layers].reverse()) {
		if (!layer.visible || layer.locked || layer.opacity <= 0) continue
		ctx.clearRect(0, 0, size.width, size.height)
		const placeholders = layer.id === activeLayer
		renderLayer(ctx, layer, project.format, assets, images, { width: HIT_WIDTH, placeholders })
		if (ctx.getImageData(x, y, 1, 1).data[3] > 0) return layer.id
	}
	return null
}

/**
 * Renders the composition into a new canvas of the given width. With a background color, the
 * transparent parts show it (for JPEG, which has no transparency).
 */
export function renderToCanvas(
	project: Project,
	images: ReadonlyMap<string, Drawable>,
	width: number,
	background?: string
): HTMLCanvasElement {
	const size = canvasSize(project.format, width)
	const canvas = document.createElement('canvas')
	canvas.width = size.width
	canvas.height = size.height
	const ctx = canvas.getContext('2d')
	if (!ctx) throw new Error('Canvas is not available')
	renderComposition(ctx, project, images, { width })
	if (background) {
		// Under the composition: it shows through the transparent parts only.
		ctx.globalCompositeOperation = 'destination-over'
		ctx.fillStyle = background
		ctx.fillRect(0, 0, size.width, size.height)
	}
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
