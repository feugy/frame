import { uploadPresigned } from '@vercel/blob/client'
import { imageKey, type ImageAsset } from '../project'

/** Longest side of a stored image. Enough to zoom into a 2160 px export. */
const MAX_SIDE = 4096
const QUALITY = 0.92

export interface PreparedImage {
	blob: Blob
	width: number
	height: number
}

/**
 * Decodes the file, applies the EXIF orientation, limits its size and re-encodes it as JPEG.
 * Re-encoding also removes metadata such as the GPS position.
 */
export async function prepareImage(file: File): Promise<PreparedImage> {
	let bitmap: ImageBitmap
	try {
		bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
	} catch {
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
	ctx.fillStyle = '#ffffff'
	ctx.fillRect(0, 0, width, height)
	ctx.imageSmoothingQuality = 'high'
	ctx.drawImage(bitmap, 0, 0, width, height)
	bitmap.close()
	const blob = await new Promise<Blob>((resolve, reject) =>
		canvas.toBlob(
			(result) => (result ? resolve(result) : reject(new Error('Encodage impossible'))),
			'image/jpeg',
			QUALITY
		)
	)
	return { blob, width, height }
}

export async function uploadImage(
	projectId: string,
	file: File,
	mode: 'local' | 'blob'
): Promise<{ asset: ImageAsset; blob: Blob }> {
	const prepared = await prepareImage(file)
	const id = crypto.randomUUID()
	const key = imageKey(projectId, id)
	if (mode === 'blob') {
		await uploadPresigned(key, prepared.blob, {
			access: 'private',
			handleUploadUrl: '/api/upload',
			contentType: 'image/jpeg',
			multipart: prepared.blob.size > 8 * 1024 * 1024
		})
	} else {
		const response = await fetch('/api/upload', {
			method: 'PUT',
			headers: { 'content-type': 'image/jpeg', 'x-frame-key': key },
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
