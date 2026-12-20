import { error } from '@sveltejs/kit'
import { isImageKey } from '#lib/project.ts'
import { storage } from '#lib/server/storage.ts'
import type { RequestHandler } from './$types'

const PREVIEW = /^projects\/[0-9a-f-]{36}\/preview\.jpg$/i

export const GET: RequestHandler = async ({ params }) => {
	const key = params.path
	const image = isImageKey(key)
	if (!image && !PREVIEW.test(key)) error(404, 'Fichier introuvable')
	const file = await storage().read(key, { fresh: !image })
	if (!file) error(404, 'Fichier introuvable')
	return new Response(file.body as BodyInit, {
		headers: {
			'content-type': file.contentType,
			// Image keys are unique and never overwritten. Previews change on each save.
			'cache-control': image ? 'private, max-age=31536000, immutable' : 'private, no-cache',
			'x-content-type-options': 'nosniff'
		}
	})
}
