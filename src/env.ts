import { defineEnvVars } from '@sveltejs/kit/env'

const optional = (value: string | undefined) => value || undefined

export const variables = defineEnvVars({
	BLOB_READ_WRITE_TOKEN: {
		schema: optional,
		description: 'Vercel Blob read/write token. When set, projects are stored in Vercel Blob.'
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
