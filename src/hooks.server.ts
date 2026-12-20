import type { Handle } from '@sveltejs/kit/hooks'
import { authEnabled, isValidSession, SESSION_COOKIE } from '#lib/server/auth.ts'

export const handle: Handle = async ({ event, resolve }) => {
	if (!authEnabled() || event.url.pathname === '/login') return resolve(event)
	if (isValidSession(event.cookies.get(SESSION_COOKIE))) return resolve(event)
	if (event.url.pathname.startsWith('/api/')) {
		return new Response('Unauthorized', { status: 401 })
	}
	const next = encodeURIComponent(event.url.pathname + event.url.search)
	return new Response(null, { status: 303, headers: { location: `/login?next=${next}` } })
}
