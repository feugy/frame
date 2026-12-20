import { error } from '@sveltejs/kit'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { BLOB_READ_WRITE_TOKEN } from '$app/env/private'
import { isImageKey } from '#lib/project.ts'
import { readProject } from '#lib/server/projects.ts'
import { storage } from '#lib/server/storage.ts'
import type { RequestHandler } from './$types'

const MAX_IMAGE_BYTES = 25 * 1024 * 1024

const projectOf = (key: string) => key.split('/')[1]

/** Local mode: the browser sends the file to this route. */
export const PUT: RequestHandler = async ({ request }) => {
	if (storage().mode !== 'local') error(405, 'Upload direct indisponible')
	const key = request.headers.get('x-frame-key')
	if (!isImageKey(key)) error(400, 'Chemin invalide')
	if (request.headers.get('content-type') !== 'image/jpeg') error(415, 'JPEG attendu')
	if (!(await readProject(projectOf(key)))) error(404, 'Projet introuvable')
	const bytes = new Uint8Array(await request.arrayBuffer())
	if (!bytes.byteLength || bytes.byteLength > MAX_IMAGE_BYTES) error(413, 'Image trop volumineuse')
	await storage().write(key, bytes, 'image/jpeg')
	return Response.json({ pathname: key })
}

/** Blob mode: the browser asks for a client token, then uploads directly to Vercel Blob. */
export const POST: RequestHandler = async ({ request }) => {
	if (storage().mode !== 'blob') error(405, 'Upload Blob indisponible')
	const body = (await request.json()) as HandleUploadBody
	try {
		const result = await handleUpload({
			request,
			body,
			token: BLOB_READ_WRITE_TOKEN,
			onBeforeGenerateToken: async (pathname) => {
				if (!isImageKey(pathname)) throw new Error('Invalid path')
				if (!(await readProject(projectOf(pathname)))) throw new Error('Unknown project')
				return {
					allowedContentTypes: ['image/jpeg'],
					maximumSizeInBytes: MAX_IMAGE_BYTES,
					validUntil: Date.now() + 10 * 60_000,
					addRandomSuffix: false,
					allowOverwrite: false
				}
			}
		})
		return Response.json(result)
	} catch {
		error(400, "L'upload n'a pas pu être autorisé")
	}
}
