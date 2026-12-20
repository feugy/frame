import { error } from '@sveltejs/kit'
import { deleteProject, loadProject, renameProject, saveProject } from '#lib/server/projects.ts'
import type { RequestHandler } from './$types'

const MAX_PROJECT_BYTES = 256 * 1024

export const GET: RequestHandler = async ({ params }) => Response.json(await loadProject(params.id))

export const PUT: RequestHandler = async ({ params, request }) => {
	const text = await request.text()
	if (text.length > MAX_PROJECT_BYTES) error(413, 'Projet trop volumineux')
	let data: unknown
	try {
		data = JSON.parse(text)
	} catch {
		error(400, 'JSON invalide')
	}
	try {
		return Response.json(await saveProject(params.id, data))
	} catch (cause) {
		if (cause instanceof Error && cause.message === 'Invalid project') error(400, 'Projet invalide')
		throw cause
	}
}

/** Renames the project: `{ "name": "…" }`. */
export const PATCH: RequestHandler = async ({ params, request }) => {
	let data: { name?: unknown }
	try {
		data = await request.json()
	} catch {
		error(400, 'JSON invalide')
	}
	return Response.json(await renameProject(params.id, data?.name))
}

export const DELETE: RequestHandler = async ({ params }) => {
	await deleteProject(params.id)
	return new Response(null, { status: 204 })
}
