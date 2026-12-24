import { uploadPresigned } from '@vercel/blob/client'
import { IMAGE_TYPES, type ImageAsset, type ImageExtension, imageKey } from '../project'

/** Longest side of a stored image. Enough to zoom into a 2160 px export. */
const MAX_SIDE = 4096
const QUALITY = 0.92

export interface PreparedImage {
	blob: Blob
	extension: ImageExtension
	width: number
	height: number
}

function encode(canvas: HTMLCanvasElement, type: string, quality?: number) {
	return new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(result) => (result ? resolve(result) : reject(new Error('Encodage impossible'))),
			type,
			quality
		)
	)
}

/** True when a pixel of the canvas is not fully opaque. */
function hasTransparency(ctx: CanvasRenderingContext2D, width: number, height: number) {
	const data = ctx.getImageData(0, 0, width, height).data
	for (let index = 3; index < data.length; index += 4) if (data[index] < 255) return true
	return false
}

const isSvg = (file: File) => file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)

/** A positive length in pixels ("120", "120px"), or null (percent, em, missing). */
function svgLength(value: string | null) {
	const match = value && /^\s*([\d.]+)\s*(px)?\s*$/.exec(value)
	const length = match ? Number(match[1]) : NaN
	return length > 0 ? length : null
}

/**
 * Draws a SVG as an image with its longest side at MAX_SIDE: a vector image stays sharp at any
 * size. The SVG gets this size in pixels (Firefox does not draw a SVG without size). It is not
 * stored as SVG: a SVG can hold scripts, and an image element does not run them.
 */
async function svgImage(
	file: File
): Promise<{ image: HTMLImageElement; width: number; height: number }> {
	const svg = new DOMParser().parseFromString(await file.text(), 'image/svg+xml').documentElement
	if (svg.nodeName !== 'svg') throw new Error(`SVG invalide : ${file.name}`)
	const box = (svg.getAttribute('viewBox') ?? '').split(/[\s,]+/).map(Number)
	const width = svgLength(svg.getAttribute('width')) ?? (box[2] > 0 ? box[2] : 1)
	const height = svgLength(svg.getAttribute('height')) ?? (box[3] > 0 ? box[3] : 1)
	const scale = MAX_SIDE / Math.max(width, height)
	const size = { width: Math.round(width * scale), height: Math.round(height * scale) }
	// Without viewBox, the drawing keeps its size: the viewBox scales it to the new size.
	if (!svg.getAttribute('viewBox')) svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
	svg.setAttribute('width', String(size.width))
	svg.setAttribute('height', String(size.height))
	const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' })
	const url = URL.createObjectURL(blob)
	try {
		return { image: await loadImage(url), ...size }
	} catch {
		throw new Error(`SVG illisible : ${file.name}`)
	} finally {
		URL.revokeObjectURL(url)
	}
}

/**
 * Decodes the file, applies the EXIF orientation, limits its size and re-encodes it: JPEG, or WebP
 * when the image has transparency (PNG when the browser cannot encode WebP). A SVG becomes an image.
 * Re-encoding also removes metadata such as the GPS position.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
	let bitmap:
		| ImageBitmap
		| { width: number; height: number; image: HTMLImageElement; close(): void }
	try {
		if (isSvg(file)) {
			const svg = await svgImage(file)
			bitmap = { ...svg, close: () => {} }
		} else {
			bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
		}
	} catch (cause) {
		if (cause instanceof Error && /SVG/.test(cause.message)) throw cause
		throw new Error(`Format non pris en charge : ${file.name}`)
	}
	const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
	const width = Math.max(1, Math.round(bitmap.width * scale))
	const height = Math.max(1, Math.round(bitmap.height * scale))
	const canvas = document.createElement('canvas')
	canvas.width = width
	canvas.height = height
	const ctx = canvas.getContext('2d')
	if (!ctx) throw new Error('Canvas indisponible')
	ctx.imageSmoothingQuality = 'high'
	ctx.drawImage('image' in bitmap ? bitmap.image : bitmap, 0, 0, width, height)
	bitmap.close()
	// A JPEG file has no transparency: no need to read its pixels.
	if (file.type !== 'image/jpeg' && hasTransparency(ctx, width, height)) {
		const webp = await encode(canvas, IMAGE_TYPES.webp, QUALITY)
		if (webp.type === IMAGE_TYPES.webp) return { blob: webp, extension: 'webp', width, height }
		return { blob: await encode(canvas, IMAGE_TYPES.png), extension: 'png', width, height }
	}
	// Opaque image: JPEG, on white (the pixels are opaque, the white does not show).
	ctx.globalCompositeOperation = 'destination-over'
	ctx.fillStyle = '#ffffff'
	ctx.fillRect(0, 0, width, height)
	return { blob: await encode(canvas, IMAGE_TYPES.jpg, QUALITY), extension: 'jpg', width, height }
}

export async function uploadImage(
	projectId: string,
	file: File,
	mode: 'local' | 'blob'
): Promise<{ asset: ImageAsset; blob: Blob }> {
	const prepared = await prepareImage(file)
	const id = crypto.randomUUID()
	const key = imageKey(projectId, id, prepared.extension)
	const contentType = IMAGE_TYPES[prepared.extension]
	if (mode === 'blob') {
		await uploadPresigned(key, prepared.blob, {
			access: 'private',
			handleUploadUrl: '/api/upload',
			contentType,
			multipart: prepared.blob.size > 8 * 1024 * 1024
		})
	} else {
		const response = await fetch('/api/upload', {
			method: 'PUT',
			headers: { 'content-type': contentType, 'x-frame-key': key },
			body: prepared.blob
		})
		if (!response.ok) throw new Error(`Upload impossible (${response.status})`)
	}
	return {
		asset: {
			id,
			key,
			name: file.name.slice(0, 200),
			width: prepared.width,
			height: prepared.height
		},
		blob: prepared.blob
	}
}

export const fileUrl = (key: string) => `/api/files/${key}`

export function loadImage(src: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new Image()
		image.decoding = 'async'
		image.onload = () => resolve(image)
		image.onerror = () => reject(new Error(`Image indisponible : ${src}`))
		image.src = src
	})
}
