import { fail, redirect } from '@sveltejs/kit'
import { dev } from '$app/env'
import {
	authEnabled,
	isValidPassword,
	SESSION_COOKIE,
	SESSION_MAX_AGE,
	sessionToken
} from '#lib/server/auth.ts'
import type { Actions, PageServerLoad } from './$types'

const safeNext = (value: string | null) =>
	value && value.startsWith('/') && !value.startsWith('//') ? value : '/'

export const load: PageServerLoad = async () => {
	if (!authEnabled()) redirect(303, '/')
}

export const actions: Actions = {
	login: async ({ request, cookies, url }) => {
		const form = await request.formData()
		const password = String(form.get('password') ?? '')
		if (!isValidPassword(password)) return fail(401, { invalid: true })
		cookies.set(SESSION_COOKIE, sessionToken(), {
			path: '/',
			httpOnly: true,
			sameSite: 'lax',
			secure: !dev,
			maxAge: SESSION_MAX_AGE
		})
		redirect(303, safeNext(url.searchParams.get('next')))
	},
	logout: async ({ cookies }) => {
		cookies.delete(SESSION_COOKIE, { path: '/' })
		redirect(303, '/login')
	}
}
