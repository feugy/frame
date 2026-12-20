import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import { APP_PASSWORD } from '$app/env/private'

export const SESSION_COOKIE = 'frame_session'
export const SESSION_MAX_AGE = 60 * 60 * 24 * 30

export const authEnabled = () => !!APP_PASSWORD

export function sessionToken() {
	return createHmac('sha256', APP_PASSWORD ?? '')
		.update('frame-session-v1')
		.digest('hex')
}

const digest = (value: string) => createHash('sha256').update(value).digest()

export function isValidSession(value: string | undefined) {
	return !!value && timingSafeEqual(digest(value), digest(sessionToken()))
}

export function isValidPassword(value: string) {
	return !!APP_PASSWORD && timingSafeEqual(digest(value), digest(APP_PASSWORD))
}
