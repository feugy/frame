import { del, get, list, put } from '@vercel/blob'
import { mkdir, readdir, readFile, rm, stat, writeFile, rename } from 'node:fs/promises'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { randomUUID } from 'node:crypto'
import { BLOB_STORE_ID, FRAME_DATA_DIR, FRAME_STORAGE, VERCEL } from '$app/env/private'

export interface StoredFile {
	body: ReadableStream<Uint8Array> | Uint8Array
	contentType: string
}

export interface StoredEntry {
	key: string
	uploadedAt: Date
}

export interface Storage {
	readonly mode: 'local' | 'blob'
	read(key: string, options?: { fresh?: boolean }): Promise<StoredFile | null>
	write(key: string, bytes: Uint8Array, contentType: string): Promise<void>
	list(prefix: string): Promise<StoredEntry[]>
	delete(keys: string[]): Promise<void>
}

const CONTENT_TYPES: Record<string, string> = {
	'.json': 'application/json',
	'.jpg': 'image/jpeg',
	'.png': 'image/png',
	'.webp': 'image/webp'
}

class LocalStorage implements Storage {
	readonly mode = 'local' as const
	private readonly root: string
	constructor(root: string) {
		this.root = resolve(root)
	}
	private path(key: string) {
		const path = resolve(this.root, key)
		if (!path.startsWith(this.root + sep)) throw new Error('Invalid storage key')
		return path
	}
	async read(key: string): Promise<StoredFile | null> {
		try {
			const body = await readFile(this.path(key))
			const ext = key.slice(key.lastIndexOf('.'))
			return { body, contentType: CONTENT_TYPES[ext] ?? 'application/octet-stream' }
		} catch (cause) {
			if ((cause as NodeJS.ErrnoException).code === 'ENOENT') return null
			throw cause
		}
	}
	async write(key: string, bytes: Uint8Array) {
		const path = this.path(key)
		await mkdir(dirname(path), { recursive: true })
		const temporary = `${path}.${randomUUID()}.tmp`
		await writeFile(temporary, bytes)
		await rename(temporary, path)
	}
	async list(prefix: string): Promise<StoredEntry[]> {
		const entries: StoredEntry[] = []
		const walk = async (dir: string) => {
			let names: string[]
			try {
				names = await readdir(dir)
			} catch (cause) {
				if ((cause as NodeJS.ErrnoException).code === 'ENOENT') return
				throw cause
			}
			for (const name of names) {
				const path = join(dir, name)
				const info = await stat(path)
				if (info.isDirectory()) await walk(path)
				else if (!name.endsWith('.tmp')) {
					const key = relative(this.root, path).split(sep).join('/')
					if (key.startsWith(prefix)) entries.push({ key, uploadedAt: info.mtime })
				}
			}
		}
		const start = prefix.includes('/') ? prefix.slice(0, prefix.lastIndexOf('/')) : ''
		await walk(start ? this.path(start) : this.root)
		return entries
	}
	async delete(keys: string[]) {
		await Promise.all(keys.map((key) => rm(this.path(key), { force: true })))
	}
}

class BlobStorage implements Storage {
	readonly mode = 'blob' as const
	/** The SDK pairs the store id with the short-lived Vercel OIDC token. No static secret is used. */
	constructor(private readonly storeId?: string) {}
	async read(key: string, options?: { fresh?: boolean }): Promise<StoredFile | null> {
		const result = await get(key, {
			access: 'private',
			storeId: this.storeId,
			useCache: !options?.fresh
		})
		if (!result || result.statusCode !== 200 || !result.stream) return null
		return { body: result.stream, contentType: result.blob.contentType }
	}
	async write(key: string, bytes: Uint8Array, contentType: string) {
		await put(key, Buffer.from(bytes), {
			access: 'private',
			storeId: this.storeId,
			addRandomSuffix: false,
			allowOverwrite: true,
			contentType,
			cacheControlMaxAge: 60
		})
	}
	async list(prefix: string): Promise<StoredEntry[]> {
		const entries: StoredEntry[] = []
		let cursor: string | undefined
		do {
			const page = await list({ prefix, cursor, limit: 1000, storeId: this.storeId })
			for (const blob of page.blobs)
				entries.push({ key: blob.pathname, uploadedAt: blob.uploadedAt })
			cursor = page.hasMore ? page.cursor : undefined
		} while (cursor)
		return entries
	}
	async delete(keys: string[]) {
		for (let index = 0; index < keys.length; index += 500) {
			await del(keys.slice(index, index + 500), { storeId: this.storeId })
		}
	}
}

export function storageMode(): 'local' | 'blob' {
	if (FRAME_STORAGE) return FRAME_STORAGE
	return BLOB_STORE_ID || VERCEL ? 'blob' : 'local'
}

let instance: Storage | undefined

export function storage(): Storage {
	instance ??=
		storageMode() === 'blob'
			? new BlobStorage(BLOB_STORE_ID)
			: new LocalStorage(FRAME_DATA_DIR ?? '.frame-data')
	return instance
}

export async function readBytes(file: StoredFile): Promise<Uint8Array> {
	if (file.body instanceof Uint8Array) return file.body
	return new Uint8Array(await new Response(file.body).arrayBuffer())
}
