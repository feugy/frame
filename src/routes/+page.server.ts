import { listProjects } from '#lib/server/projects.ts'
import { authEnabled } from '#lib/server/auth.ts'
import type { PageServerLoad } from './$types'

export const load: PageServerLoad = async () => ({
	projects: await listProjects(),
	authEnabled: authEnabled()
})
