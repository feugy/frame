import { error, isHttpError } from '@sveltejs/kit'
import { deleteTemplate, updateTemplate } from '#lib/server/templates.ts'
import type { RequestHandler } from './$types'

const MAX_TEMPLATE_BYTES = 64 * 1024

export const PUT: RequestHandler = async ({ params, request }) => {
	const text = await request.text()
	if (text.length > MAX_TEMPLATE_BYTES) error(413, 'Modèle trop volumineux')
	let data: unknown
	try {
		data = JSON.parse(text)
	} catch {
		error(400, 'JSON invalide')
	}
	try {
		return Response.json(await updateTemplate(params.id, data))
	} catch (cause) {
		if (isHttpError(cause)) throw cause
		error(400, 'Modèle invalide')
	}
}

export const DELETE: RequestHandler = async ({ params }) => {
	await deleteTemplate(params.id)
	return new Response(null, { status: 204 })
}
