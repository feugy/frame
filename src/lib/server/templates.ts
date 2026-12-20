import { error } from '@sveltejs/kit'
import { randomUUID } from 'node:crypto'
import { BUILTIN_TEMPLATES, isId, sanitizeTemplate, type Template } from '../project'
import { readBytes, storage } from './storage'

const templateKey = (id: string) => `templates/${id}.json`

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

/** Built-in templates first, then the saved templates by name. */
export async function listTemplates(): Promise<Template[]> {
	const ids = (await storage().list('templates/'))
		.map((entry) => /^templates\/([^/]+)\.json$/.exec(entry.key)?.[1])
		.filter((id): id is string => isId(id))
	const saved = await Promise.all(ids.map((id) => readTemplate(id).catch(() => null)))
	return [
		...structuredClone(BUILTIN_TEMPLATES as Template[]),
		...saved
			.filter((template): template is Template => !!template)
			.sort((a, b) => a.name.localeCompare(b.name, 'fr'))
	]
}

export async function createTemplate(data: unknown): Promise<Template> {
	const id = randomUUID()
	const template = { ...sanitizeTemplate(data, id), updatedAt: new Date().toISOString() }
	await writeTemplate(template)
	return template
}

export async function updateTemplate(id: string, data: unknown): Promise<Template> {
	if (!isId(id)) error(403, 'Les modèles intégrés ne peuvent pas changer')
	if (!(await readTemplate(id))) error(404, 'Modèle introuvable')
	const template = { ...sanitizeTemplate(data, id), updatedAt: new Date().toISOString() }
	await writeTemplate(template)
	return template
}

export async function deleteTemplate(id: string) {
	if (!isId(id)) error(403, 'Les modèles intégrés ne peuvent pas être supprimés')
	await storage().delete([templateKey(id)])
}
