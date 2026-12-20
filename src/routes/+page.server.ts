import { listProjects } from '#lib/server/projects.ts'
import { storageMode } from '#lib/server/storage.ts'
import { authEnabled } from '#lib/server/auth.ts'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async () => ({
	projects: await listProjects(),
	storageMode: storageMode(),
	authEnabled: authEnabled()
})
