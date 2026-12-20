import { error } from '@sveltejs/kit'
import { randomUUID } from 'node:crypto'
import { isId, sanitizeTemplate, STARTER_TEMPLATES, type Template } from '../project'
import { readBytes, storage } from './storage'

const templateKey = (id: string) => `templates/${id}.json`

/** Marker: the starter templates were saved once in this storage. */
const SEEDED_KEY = 'templates/seeded.json'
let seeded = false

/**
 * Saves the starter templates once, so that a new storage does not start empty.
 * The marker stays: deleted starter templates do not come back.
 */
async function seedTemplates() {
	if (seeded) return
	if (!(await storage().read(SEEDED_KEY, { fresh: true }))) {
		await Promise.all(STARTER_TEMPLATES.map((template) => writeTemplate(structuredClone(template))))
		const marker = JSON.stringify({ seededAt: new Date().toISOString() })
		await storage().write(SEEDED_KEY, new TextEncoder().encode(marker), 'application/json')
	}
	seeded = true
}

async function readTemplate(id: string): Promise<Template | null> {
	if (!isId(id)) return null
	const file = await storage().read(templateKey(id), { fresh: true })
	if (!file) return null
	return sanitizeTemplate(JSON.parse(new TextDecoder().decode(await readBytes(file))), id)
}

async function writeTemplate(template: Template) {
	const bytes = new TextEncoder().encode(JSON.stringify(template))
	await storage().write(templateKey(template.id), bytes, 'application/json')
}

async function templateIds() {
	return (await storage().list('templates/'))
		.map((entry) => /^templates\/([^/]+)\.json$/.exec(entry.key)?.[1])
		.filter((id): id is string => isId(id))
}

/** The saved templates, by name. */
export async function listTemplates(): Promise<Template[]> {
	await seedTemplates()
	const ids = await templateIds()
	const saved = await Promise.all(ids.map((id) => readTemplate(id).catch(() => null)))
	return saved
		.filter((template): template is Template => !!template)
		.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
}

export async function createTemplate(data: unknown): Promise<Template> {
	const id = randomUUID()
	const template = { ...sanitizeTemplate(data, id), updatedAt: new Date().toISOString() }
	await writeTemplate(template)
	return template
}

export async function updateTemplate(id: string, data: unknown): Promise<Template> {
	if (!(await readTemplate(id))) error(404, 'Modèle introuvable')
	const template = { ...sanitizeTemplate(data, id), updatedAt: new Date().toISOString() }
	await writeTemplate(template)
	return template
}

export async function deleteTemplate(id: string) {
	if (!isId(id)) error(404, 'Modèle introuvable')
	const ids = await templateIds()
	// There is always one layout at least: a new one is a copy of another one.
	if (ids.includes(id) && ids.length <= 1) {
		error(409, 'La dernière mise en page ne peut pas être supprimée')
	}
	await storage().delete([templateKey(id)])
}
