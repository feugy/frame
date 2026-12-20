import { loadProject } from '#lib/server/projects.ts'
import { storageMode } from '#lib/server/storage.ts'
import { listTemplates } from '#lib/server/templates.ts'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ params }) => {
	const [project, templates] = await Promise.all([loadProject(params.id), listTemplates()])
	return { project, templates, storageMode: storageMode() }
}
