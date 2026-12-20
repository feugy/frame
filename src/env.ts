import { defineEnvVars } from '@sveltejs/kit/env'

const optional = (value: string | undefined) => value || undefined

export const variables = defineEnvVars({
	BLOB_STORE_ID: {
		schema: optional,
		description:
			'Vercel Blob store id. When set, projects are stored in Vercel Blob. The SDK authenticates with the short-lived VERCEL_OIDC_TOKEN.'
	},
	BLOB_WEBHOOK_PUBLIC_KEY: {
		schema: optional,
		description: 'Vercel Blob public key, required for presigned browser uploads.'
	},
	FRAME_STORAGE: {
		schema: (value) => {
			if (!value) return undefined
			if (value === 'local' || value === 'blob') return value
			throw new Error('FRAME_STORAGE must be "local" or "blob"')
		},
		description: 'Force the storage backend ("local" or "blob").'
	},
	FRAME_DATA_DIR: {
		schema: optional,
		description: 'Directory for local storage. Default: .frame-data'
	},
	APP_PASSWORD: {
		schema: optional,
		description: 'When set, the app requires this password.'
	},
	VERCEL: {
		schema: optional,
		description: 'Set by Vercel at runtime.'
	}
})
