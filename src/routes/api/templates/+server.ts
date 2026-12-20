import { error } from '@sveltejs/kit'
import { createTemplate, listTemplates } from '#lib/server/templates.ts'
import type { RequestHandler } from './$types'

const MAX_TEMPLATE_BYTES = 64 * 1024

export const GET: RequestHandler = async () => Response.json(await listTemplates())

export const POST: RequestHandler = async ({ request }) => {
	const text = await request.text()
	if (text.length > MAX_TEMPLATE_BYTES) error(413, 'Modèle trop volumineux')
	try {
		return Response.json(await createTemplate(JSON.parse(text)), { status: 201 })
	} catch {
		error(400, 'Modèle invalide')
	}
}
