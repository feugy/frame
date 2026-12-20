import { listProjects, newProject } from '#lib/server/projects.ts'
import type { RequestHandler } from './$types'

export const GET: RequestHandler = async () => Response.json(await listProjects())

export const POST: RequestHandler = async ({ request }) => {
	const body = (await request.json().catch(() => ({}))) as { name?: unknown }
	const project = await newProject(typeof body.name === 'string' ? body.name : undefined)
	return Response.json(project, { status: 201 })
}
