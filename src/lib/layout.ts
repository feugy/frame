import { BASE_SIZE, type BigPosition, type Crop, type Style, ZOOM_MAX } from './project'

export interface Rect {
	x: number
	y: number
	w: number
	h: number
}

const BIG_ORIGIN: Record<BigPosition, [number, number]> = {
	'top-left': [0, 0],
	'top-right': [1, 0],
	'bottom-left': [0, 1],
	'bottom-right': [1, 1]
}

/**
 * Returns the outer rectangle of the 6 slots for a square composition of `size` pixels.
 * Index 0 is the 2x2 tile. Indexes 1 to 5 are the small tiles in reading order.
 */
export function slotRects(big: BigPosition, style: Style, size = BASE_SIZE): Rect[] {
	const unit = size / BASE_SIZE
	const padding = style.padding * unit
	const gap = style.gap * unit
	const cell = (size - 2 * padding - 2 * gap) / 3
	const at = (index: number) => padding + index * (cell + gap)
	const [bigCol, bigRow] = BIG_ORIGIN[big]
	const rects: Rect[] = [{ x: at(bigCol), y: at(bigRow), w: 2 * cell + gap, h: 2 * cell + gap }]
	for (let row = 0; row < 3; row++) {
		for (let col = 0; col < 3; col++) {
			const insideBig = col >= bigCol && col <= bigCol + 1 && row >= bigRow && row <= bigRow + 1
			if (!insideBig) rects.push({ x: at(col), y: at(row), w: cell, h: cell })
		}
	}
	return rects
}

/** The image area of a slot: the slot rectangle without the border. */
export function innerRect(rect: Rect, style: Style, size = BASE_SIZE): Rect {
	const border = Math.min(style.borderWidth * (size / BASE_SIZE), rect.w / 2 - 1, rect.h / 2 - 1)
	return { x: rect.x + border, y: rect.y + border, w: rect.w - 2 * border, h: rect.h - 2 * border }
}

export interface Placement {
	/** Center of the image, relative to the frame origin. */
	cx: number
	cy: number
	/** Pixels per source pixel. */
	scale: number
	/** Bounding box of the transformed image. */
	width: number
	height: number
}

function rotatedSize(image: { width: number; height: number }, crop: Crop) {
	return crop.rotation % 180 === 0
		? { width: image.width, height: image.height }
		: { width: image.height, height: image.width }
}

function coverScale(image: { width: number; height: number }, crop: Crop, frame: Rect) {
	const size = rotatedSize(image, crop)
	return Math.max(frame.w / size.width, frame.h / size.height)
}

/** Smallest zoom: the whole image is visible in the frame ("contain"). */
export function minZoom(image: { width: number; height: number }, crop: Crop, frame: Rect) {
	const size = rotatedSize(image, crop)
	const contain = Math.min(frame.w / size.width, frame.h / size.height)
	return contain / coverScale(image, crop, frame)
}

/** Limits the crop so that the image never leaves the frame partially empty. */
export function clampCrop(
	image: { width: number; height: number },
	crop: Crop,
	frame: Rect = { x: 0, y: 0, w: 1, h: 1 }
): Crop {
	const zoom = Math.min(ZOOM_MAX, Math.max(minZoom(image, crop, frame), crop.zoom))
	const size = rotatedSize(image, crop)
	const scale = coverScale(image, crop, frame) * zoom
	const maxX = Math.abs(size.width * scale - frame.w) / 2 / frame.w
	const maxY = Math.abs(size.height * scale - frame.h) / 2 / frame.h
	return {
		...crop,
		zoom,
		x: Math.min(maxX, Math.max(-maxX, crop.x)),
		y: Math.min(maxY, Math.max(-maxY, crop.y))
	}
}

export function placement(
	image: { width: number; height: number },
	crop: Crop,
	frame: Rect
): Placement {
	const size = rotatedSize(image, crop)
	const scale = coverScale(image, crop, frame) * crop.zoom
	return {
		cx: frame.w / 2 + crop.x * frame.w,
		cy: frame.h / 2 + crop.y * frame.h,
		scale,
		width: size.width * scale,
		height: size.height * scale
	}
}
