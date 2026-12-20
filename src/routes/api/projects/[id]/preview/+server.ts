import { error } from '@sveltejs/kit'
import { loadProject, previewKey } from '#lib/server/projects.ts'
import { storage } from '#lib/server/storage.ts'
import type { RequestHandler } from './$types'

const MAX_PREVIEW_BYTES = 1024 * 1024

export const PUT: RequestHandler = async ({ params, request }) => {
	if (request.headers.get('content-type') !== 'image/jpeg') error(415, 'JPEG attendu')
	await loadProject(params.id)
	const bytes = new Uint8Array(await request.arrayBuffer())
	if (!bytes.byteLength || bytes.byteLength > MAX_PREVIEW_BYTES) error(413, 'Aperçu invalide')
	await storage().write(previewKey(params.id), bytes, 'image/jpeg')
	return new Response(null, { status: 204 })
}
