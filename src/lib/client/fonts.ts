import type { Project } from '../project'
import { textFont } from '../text'

/**
 * Loads the fonts of the project texts. A canvas draws with the loaded fonts only (else with a
 * fallback font), so call it before a render. The text gives the characters to load (for
 * example the accents, in an other font file).
 */
export async function loadFonts(project: Project) {
	if (typeof document === 'undefined' || !document.fonts) return
	const fonts = new Map<string, string>()
	for (const slot of project.layers.flatMap((layer) => layer.slots)) {
		if (!slot.text) continue
		const font = textFont({ ...slot.text, size: 16 }, 1)
		fonts.set(font, (fonts.get(font) ?? '') + slot.text.content)
	}
	await Promise.all(
		[...fonts].map(([font, text]) => document.fonts.load(font, text).catch(() => []))
	)
}
