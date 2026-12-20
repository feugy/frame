import { error } from '@sveltejs/kit'
import { randomUUID } from 'node:crypto'
import {
	createProject,
	isId,
	isImageKey,
	sanitizeProject,
	type Project,
	type ProjectSummary
} from '../project'
import { readBytes, storage } from './storage'

const projectKey = (id: string) => `projects/${id}/project.json`
export const previewKey = (id: string) => `projects/${id}/preview.jpg`

/** Orphan images younger than this are kept: an upload can finish after a save started. */
const ORPHAN_GRACE_MS = 30 * 60_000

export function assertId(id: string) {
	if (!isId(id)) error(404, 'Projet introuvable')
}

export async function readProject(id: string): Promise<Project | null> {
	if (!isId(id)) return null
	const file = await storage().read(projectKey(id), { fresh: true })
	if (!file) return null
	const text = new TextDecoder().decode(await readBytes(file))
	return sanitizeProject(JSON.parse(text), id)
}

export async function loadProject(id: string): Promise<Project> {
	assertId(id)
	const project = await readProject(id)
	if (!project) error(404, 'Projet introuvable')
	return project
}

async function writeProject(project: Project) {
	const bytes = new TextEncoder().encode(JSON.stringify(project))
	await storage().write(projectKey(project.id), bytes, 'application/json')
}

export async function newProject(name?: string): Promise<Project> {
	const project = createProject(randomUUID(), name?.trim() || undefined)
	await writeProject(project)
	return project
}

export async function saveProject(id: string, data: unknown): Promise<Project> {
	const existing = await loadProject(id)
	const project = sanitizeProject(data, id)
	project.createdAt = existing.createdAt
	project.updatedAt = new Date().toISOString()
	await writeProject(project)
	await removeOrphanImages(project)
	return project
}

/** Changes the name only. It does not remove the orphan images (an editor can have new uploads). */
export async function renameProject(id: string, name: unknown): Promise<Project> {
	const project = await loadProject(id)
	const clean = typeof name === 'string' ? name.trim().slice(0, 120) : ''
	if (!clean) error(400, 'Nom invalide')
	project.name = clean
	project.updatedAt = new Date().toISOString()
	await writeProject(project)
	return project
}

async function removeOrphanImages(project: Project) {
	const used = new Set(project.images.map((image) => image.key))
	const limit = Date.now() - ORPHAN_GRACE_MS
	const orphans = (await storage().list(`projects/${project.id}/images/`))
		.filter((entry) => isImageKey(entry.key, project.id) && !used.has(entry.key))
		.filter((entry) => entry.uploadedAt.getTime() < limit)
		.map((entry) => entry.key)
	if (orphans.length) await storage().delete(orphans)
}

export async function deleteProject(id: string) {
	assertId(id)
	const keys = (await storage().list(`projects/${id}/`)).map((entry) => entry.key)
	if (keys.length) await storage().delete(keys)
}

export async function listProjects(): Promise<ProjectSummary[]> {
	const entries = await storage().list('projects/')
	const previews = new Set(entries.filter((e) => e.key.endsWith('/preview.jpg')).map((e) => e.key))
	const ids = entries
		.map((entry) => /^projects\/([^/]+)\/project\.json$/.exec(entry.key)?.[1])
		.filter((id): id is string => isId(id))
	const projects = await Promise.all(
		ids.map(async (id) => {
			try {
				return await readProject(id)
			} catch {
				return null
			}
		})
	)
	return projects
		.filter((project): project is Project => !!project)
		.map((project) => ({
			id: project.id,
			name: project.name,
			updatedAt: project.updatedAt,
			hasPreview: previews.has(previewKey(project.id)),
			format: project.layout.format
		}))
		.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}
