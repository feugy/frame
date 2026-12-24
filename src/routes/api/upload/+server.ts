import { error } from '@sveltejs/kit'
import { issueSignedToken } from '@vercel/blob'
import { handleUploadPresigned, type HandleUploadPresignedBody } from '@vercel/blob/client'
import { BLOB_STORE_ID, BLOB_WEBHOOK_PUBLIC_KEY } from '$app/env/private'
import { imageType, isImageKey } from '#lib/project.ts'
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
	const type = imageType(key)
	if (!type || request.headers.get('content-type') !== type) error(415, `${type} attendu`)
	if (!(await readProject(projectOf(key)))) error(404, 'Projet introuvable')
	const bytes = new Uint8Array(await request.arrayBuffer())
	if (!bytes.byteLength || bytes.byteLength > MAX_IMAGE_BYTES) error(413, 'Image trop volumineuse')
	await storage().write(key, bytes, type)
	return Response.json({ pathname: key })
}

/**
 * Blob mode: the browser asks for a presigned URL, then uploads directly to Vercel Blob.
 * The signed token comes from the short-lived Vercel OIDC token, not from a static secret.
 * The hooks check the user session before this route runs.
 */
export const POST: RequestHandler = async ({ request }) => {
	if (storage().mode !== 'blob') error(405, 'Upload Blob indisponible')
	const body = (await request.json()) as HandleUploadPresignedBody
	try {
		const result = await handleUploadPresigned({
			request,
			body,
			webhookPublicKey: BLOB_WEBHOOK_PUBLIC_KEY,
			getSignedToken: async (pathname) => {
				if (!isImageKey(pathname)) throw new Error('Invalid path')
				if (!(await readProject(projectOf(pathname)))) throw new Error('Unknown project')
				const validUntil = Date.now() + 10 * 60_000
				const constraints = {
					// The type of the key extension (JPEG, or WebP / PNG with transparency).
					allowedContentTypes: [imageType(pathname) ?? 'image/jpeg'],
					maximumSizeInBytes: MAX_IMAGE_BYTES,
					validUntil
				}
				const token = await issueSignedToken({
					...constraints,
					pathname,
					operations: ['put'],
					storeId: BLOB_STORE_ID
				})
				return {
					token,
					urlOptions: { ...constraints, addRandomSuffix: false, allowOverwrite: false }
				}
			}
		})
		return Response.json(result)
	} catch (cause) {
		console.error('Presigned upload failed', cause)
		error(400, "L'upload n'a pas pu être autorisé")
	}
}
