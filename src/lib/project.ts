/** Composition model shared by the client and the server. */

export const SLOT_COUNT = 6
export const MAX_IMAGES = 24
/** All style lengths are in pixels for a 1080 px wide composition. */
export const BASE_SIZE = 1080

export const BIG_POSITIONS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const
export type BigPosition = (typeof BIG_POSITIONS)[number]

/** Returns the angle in degrees in [-180, 180), rounded to 0.01°. */
export function normalizeAngle(degrees: number) {
	const angle = ((((degrees + 180) % 360) + 360) % 360) - 180
	return Math.round(angle * 100) / 100 || 0
}

export interface Crop {
	/** Scale relative to the "cover" scale. 1 = the image just fills the frame. */
	zoom: number
	/** Offset of the image center from the frame center, in frame widths. */
	x: number
	/** Offset of the image center from the frame center, in frame heights. */
	y: number
	/** Clockwise rotation of the image around its center, in degrees, in [-180, 180). */
	rotation: number
	/** Mirror of the image along its own horizontal axis. */
	flip: boolean
}

export interface Slot {
	imageId: string | null
	crop: Crop
}

export interface ImageAsset {
	id: string
	key: string
	name: string
	width: number
	height: number
}

export interface Style {
	padding: number
	gap: number
	borderWidth: number
	radius: number
	background: string
	borderColor: string
}

export interface Project {
	version: 1
	id: string
	name: string
	createdAt: string
	updatedAt: string
	big: BigPosition
	style: Style
	/** slots[0] is the 2x2 tile. slots[1..5] are the small tiles in reading order. */
	slots: Slot[]
	images: ImageAsset[]
}

export interface ProjectSummary {
	id: string
	name: string
	updatedAt: string
	hasPreview: boolean
}

export const STYLE_LIMITS = {
	padding: { min: 0, max: 120, step: 1 },
	gap: { min: 0, max: 80, step: 1 },
	borderWidth: { min: 0, max: 40, step: 1 },
	radius: { min: 0, max: 80, step: 1 }
} as const

export const ZOOM_MAX = 8

export const defaultCrop = (): Crop => ({ zoom: 1, x: 0, y: 0, rotation: 0, flip: false })

export const defaultStyle = (): Style => ({
	padding: 24,
	gap: 16,
	borderWidth: 8,
	radius: 0,
	background: '#ffffff',
	borderColor: '#f2efe9'
})

export function createProject(id: string, name = 'Sans titre'): Project {
	const now = new Date().toISOString()
	return {
		version: 1,
		id,
		name,
		createdAt: now,
		updatedAt: now,
		big: 'top-left',
		style: defaultStyle(),
		slots: Array.from({ length: SLOT_COUNT }, () => ({ imageId: null, crop: defaultCrop() })),
		images: []
	}
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COLOR = /^#[0-9a-f]{6}$/i

export const isId = (value: unknown): value is string =>
	typeof value === 'string' && UUID.test(value)

export const imageKey = (projectId: string, imageId: string) =>
	`projects/${projectId}/images/${imageId}.jpg`

export function isImageKey(value: unknown, projectId?: string): value is string {
	if (typeof value !== 'string') return false
	const match = /^projects\/([^/]+)\/images\/([^/]+)\.jpg$/.exec(value)
	return !!match && isId(match[1]) && isId(match[2]) && (!projectId || match[1] === projectId)
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

function num(value: unknown, fallback: number, min: number, max: number) {
	return typeof value === 'number' && Number.isFinite(value) ? clamp(value, min, max) : fallback
}

function str(value: unknown, fallback: string, max: number) {
	return typeof value === 'string' ? value.slice(0, max) : fallback
}

function color(value: unknown, fallback: string) {
	return typeof value === 'string' && COLOR.test(value) ? value.toLowerCase() : fallback
}

function sanitizeCrop(value: unknown): Crop {
	const raw = (value ?? {}) as Record<string, unknown>
	return {
		zoom: num(raw.zoom, 1, 0.01, ZOOM_MAX),
		x: num(raw.x, 0, -10, 10),
		y: num(raw.y, 0, -10, 10),
		rotation: normalizeAngle(num(raw.rotation, 0, -1e6, 1e6)),
		flip: raw.flip === true
	}
}

/** Validates untrusted project data. Throws when the data is not usable. */
export function sanitizeProject(value: unknown, id: string): Project {
	if (!value || typeof value !== 'object') throw new Error('Invalid project')
	const raw = value as Record<string, unknown>
	const base = createProject(id)
	const rawStyle = (raw.style ?? {}) as Record<string, unknown>
	const style: Style = {
		padding: num(rawStyle.padding, base.style.padding, 0, STYLE_LIMITS.padding.max),
		gap: num(rawStyle.gap, base.style.gap, 0, STYLE_LIMITS.gap.max),
		borderWidth: num(rawStyle.borderWidth, base.style.borderWidth, 0, STYLE_LIMITS.borderWidth.max),
		radius: num(rawStyle.radius, base.style.radius, 0, STYLE_LIMITS.radius.max),
		background: color(rawStyle.background, base.style.background),
		borderColor: color(rawStyle.borderColor, base.style.borderColor)
	}
	const seen = new Set<string>()
	const images: ImageAsset[] = []
	for (const item of Array.isArray(raw.images) ? raw.images.slice(0, MAX_IMAGES) : []) {
		const image = (item ?? {}) as Record<string, unknown>
		if (!isId(image.id) || seen.has(image.id) || !isImageKey(image.key, id)) continue
		const width = num(image.width, 0, 0, 100_000)
		const height = num(image.height, 0, 0, 100_000)
		if (!width || !height) continue
		seen.add(image.id)
		images.push({ id: image.id, key: image.key, name: str(image.name, '', 200), width, height })
	}
	const placed = new Set<string>()
	const rawSlots = Array.isArray(raw.slots) ? raw.slots : []
	const slots: Slot[] = Array.from({ length: SLOT_COUNT }, (_, index) => {
		const slot = (rawSlots[index] ?? {}) as Record<string, unknown>
		const imageId =
			isId(slot.imageId) && seen.has(slot.imageId) && !placed.has(slot.imageId)
				? slot.imageId
				: null
		if (imageId) placed.add(imageId)
		return { imageId, crop: imageId ? sanitizeCrop(slot.crop) : defaultCrop() }
	})
	return {
		version: 1,
		id,
		name: str(raw.name, base.name, 120).trim() || base.name,
		createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : base.createdAt,
		updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
		big: BIG_POSITIONS.includes(raw.big as BigPosition) ? (raw.big as BigPosition) : 'top-left',
		style,
		slots,
		images
	}
}
