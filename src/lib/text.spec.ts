import { describe, expect, it } from 'vitest'
import { defaultText } from './project'
import { layoutText, textBounds, textFont, wrapText } from './text'

/** Each character is 10 px wide. */
const measure = (text: string) => text.length * 10

describe('wrapText', () => {
	it('breaks the lines between words', () => {
		expect(wrapText('un deux trois quatre', 100, measure)).toEqual(['un deux', 'trois', 'quatre'])
	})

	it('keeps the line breaks of the text, and the empty lines', () => {
		expect(wrapText('Été\n\n2026', 100, measure)).toEqual(['Été', '', '2026'])
	})

	it('cuts a word that is wider than the width', () => {
		expect(wrapText('abcdefghijkl xy', 50, measure)).toEqual(['abcde', 'fghij', 'kl xy'])
	})
})

describe('layoutText', () => {
	const frame = { x: 0, y: 0, w: 400, h: 300 }

	it('lays out the text in capitals with the uppercase style', () => {
		const text = { ...defaultText(), content: 'Été à Noël', size: 20, padding: 0, uppercase: true }
		expect(layoutText(text, frame, 1, measure).map((line) => line.text)).toEqual(['ÉTÉ À NOËL'])
		expect(text.content).toBe('Été à Noël')
	})

	it('centers the text in the frame', () => {
		const text = { ...defaultText(), content: 'abc', size: 20, lineHeight: 1.5, padding: 0 }
		expect(layoutText(text, frame, 1, measure)).toEqual([{ text: 'abc', x: 185, y: 150 }])
	})

	it('places the block at the top left and at the bottom right, inside the padding', () => {
		const base = { ...defaultText(), content: 'ab\ncd', size: 20, lineHeight: 1, padding: 10 }
		const topLeft = layoutText({ ...base, anchor: 'left', valign: 'top' }, frame, 1, measure)
		expect(topLeft).toEqual([
			{ text: 'ab', x: 10, y: 20 },
			{ text: 'cd', x: 10, y: 40 }
		])
		const bottomRight = layoutText(
			{ ...base, anchor: 'right', valign: 'bottom' },
			frame,
			1,
			measure
		)
		expect(bottomRight.at(-1)).toEqual({ text: 'cd', x: 370, y: 280 })
	})

	it('aligns the lines in the block, and places the block apart from the line alignment', () => {
		// Lines of 60 px and 20 px: the block is 60 px wide.
		const base = { ...defaultText(), content: 'abcdef\nab', size: 20, lineHeight: 1, padding: 0 }
		const leftBlock = { ...base, anchor: 'left' as const }
		expect(layoutText({ ...leftBlock, align: 'left' }, frame, 1, measure).map((l) => l.x)).toEqual([
			0, 0
		])
		expect(layoutText({ ...leftBlock, align: 'right' }, frame, 1, measure).map((l) => l.x)).toEqual(
			[0, 40]
		)
		expect(
			layoutText({ ...leftBlock, align: 'center' }, frame, 1, measure).map((l) => l.x)
		).toEqual([0, 20])
		const rightBlock = { ...base, anchor: 'right' as const, align: 'left' as const }
		expect(layoutText(rightBlock, frame, 1, measure).map((l) => l.x)).toEqual([340, 340])
	})

	it('scales the size and the padding with the output width', () => {
		const text = {
			...defaultText(),
			content: 'a',
			size: 20,
			lineHeight: 1,
			padding: 10,
			valign: 'top' as const
		}
		expect(layoutText(text, frame, 2, measure)[0].y).toBe(20 + 20)
	})
})

describe('textFont', () => {
	it('gives the style, the weight, the size in pixels and the font family', () => {
		const text = { ...defaultText(), size: 50, bold: true, italic: true, font: 'serif' as const }
		expect(textFont(text, 2)).toBe('italic 700 100px "Playfair Display Variable", Georgia, serif')
	})
})

describe('textBounds', () => {
	it('gives the box of the lines, and nothing without text', () => {
		const frame = { x: 0, y: 0, w: 400, h: 300 }
		const text = { ...defaultText(), content: 'abcd\nab', size: 20, lineHeight: 1, padding: 0 }
		// Lines of 40 px and 20 px, centered: x 180-220, 2 lines of 20 px around y 150.
		expect(textBounds(text, frame, 1, measure)).toEqual({ x: 180, y: 130, w: 40, h: 40 })
		expect(textBounds({ ...text, content: '' }, frame, 1, measure)).toBeNull()
	})
})
