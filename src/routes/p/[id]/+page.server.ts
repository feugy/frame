import { loadProject } from '#lib/server/projects.ts'
import { storageMode } from '#lib/server/storage.ts'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async ({ params }) => ({
	project: await loadProject(params.id),
	storageMode: storageMode()
})
