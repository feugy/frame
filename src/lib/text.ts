import type { Rect } from './layout'
import { FONTS, type SlotText } from './project'

/** Width of a string, in pixels, with the current font (for example `ctx.measureText`). */
export type Measure = (text: string) => number

/** The text as it shows: in capitals with the uppercase style. */
export function shownContent(text: SlotText) {
	return text.uppercase ? text.content.toLocaleUpperCase('fr') : text.content
}

/** Under the baseline (underline) and thickness of the text lines, as parts of the font size. */
export const UNDERLINE_OFFSET = 0.12
export const DECORATION_THICKNESS = 0.06

/** CSS font of a text, for a canvas context. `unit` converts base units to pixels. */
export function textFont(text: SlotText, unit: number) {
	const style = text.italic ? 'italic ' : ''
	const weight = text.bold ? 700 : 400
	return `${style}${weight} ${text.size * unit}px ${FONTS[text.font].family}`
}

/** Cuts a word that is wider than the width into parts that fit (one character at least). */
function cutWord(word: string, width: number, measure: Measure): string[] {
	const parts: string[] = []
	let part = ''
	for (const char of word) {
		if (part && measure(part + char) > width) {
			parts.push(part)
			part = char
		} else part += char
	}
	if (part) parts.push(part)
	return parts
}

/**
 * Splits a text into lines that fit the width. The line breaks of the text stay. Lines break
 * between words; a word wider than the width is cut. Empty lines stay (they make space).
 */
export function wrapText(content: string, width: number, measure: Measure): string[] {
	const lines: string[] = []
	for (const paragraph of content.split(/\r?\n/)) {
		const words = paragraph.split(/\s+/).filter(Boolean)
		if (words.length === 0) {
			lines.push('')
			continue
		}
		let line = ''
		for (const word of words) {
			const candidate = line ? `${line} ${word}` : word
			if (measure(candidate) <= width) {
				line = candidate
				continue
			}
			if (line) lines.push(line)
			const parts = measure(word) > width ? cutWord(word, width, measure) : [word]
			lines.push(...parts.slice(0, -1))
			line = parts.at(-1) ?? ''
		}
		lines.push(line)
	}
	return lines
}

export interface TextLine {
	text: string
	/** Left edge of the line. */
	x: number
	/** Vertical middle of the line (draw with `textBaseline = 'middle'`). */
	y: number
}

/**
 * Places the lines of a text in a frame. The lines align in the text block (`align`), and the
 * block takes its place in the frame, inside the padding (`anchor` and `valign`).
 */
export function layoutText(
	text: SlotText,
	frame: Rect,
	unit: number,
	measure: Measure
): TextLine[] {
	const padding = Math.min(text.padding * unit, frame.w / 2, frame.h / 2)
	const box = {
		x: frame.x + padding,
		y: frame.y + padding,
		w: frame.w - 2 * padding,
		h: frame.h - 2 * padding
	}
	const lines = wrapText(shownContent(text), Math.max(1, box.w), measure)
	const lineHeight = text.size * unit * text.lineHeight
	const widths = lines.map((line) => measure(line))
	const blockWidth = Math.max(0, ...widths)
	const height = lines.length * lineHeight
	const left =
		text.anchor === 'left'
			? box.x
			: text.anchor === 'right'
				? box.x + box.w - blockWidth
				: box.x + (box.w - blockWidth) / 2
	const top =
		text.valign === 'top'
			? box.y
			: text.valign === 'bottom'
				? box.y + box.h - height
				: box.y + (box.h - height) / 2
	return lines.map((line, index) => {
		const width = widths[index]
		const x =
			text.align === 'left'
				? left
				: text.align === 'right'
					? left + blockWidth - width
					: left + (blockWidth - width) / 2
		return { text: line, x, y: top + (index + 0.5) * lineHeight }
	})
}

/** The box of the text lines in the frame (for example to find a click on the text). */
export function textBounds(
	text: SlotText,
	frame: Rect,
	unit: number,
	measure: Measure
): Rect | null {
	const lines = layoutText(text, frame, unit, measure).filter((line) => line.text)
	if (lines.length === 0) return null
	const half = (text.size * unit * text.lineHeight) / 2
	const left = Math.min(...lines.map((line) => line.x))
	const right = Math.max(...lines.map((line) => line.x + measure(line.text)))
	const top = lines[0].y - half
	const bottom = lines.at(-1)!.y + half
	return { x: left, y: top, w: right - left, h: bottom - top }
}
