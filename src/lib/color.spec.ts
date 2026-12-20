import { describe, expect, it } from 'vitest'
import { COLOR, isTransparent, joinColor, splitColor } from './color'

describe('colors with an alpha channel', () => {
	it('accepts "#rrggbb" and "#rrggbbaa" only', () => {
		expect(['#a1b2c3', '#A1B2C3', '#a1b2c380'].every((value) => COLOR.test(value))).toBe(true)
		expect(
			['red', '#abc', '#a1b2c3d', 'transparent', '#a1b2c3800'].some((value) => COLOR.test(value))
		).toBe(false)
	})

	it('splits a color into its opaque part and its alpha', () => {
		expect(splitColor('#A1B2C3')).toEqual({ rgb: '#a1b2c3', alpha: 1 })
		expect(splitColor('#a1b2c380')).toEqual({ rgb: '#a1b2c3', alpha: 128 / 255 })
		expect(splitColor('#a1b2c300').alpha).toBe(0)
	})

	it('joins a color, and keeps the opaque colors short', () => {
		expect(joinColor('#A1B2C3', 1)).toBe('#a1b2c3')
		expect(joinColor('#a1b2c3', 0.5)).toBe('#a1b2c380')
		expect(joinColor('#a1b2c3ff', 0)).toBe('#a1b2c300')
		expect(joinColor('#a1b2c3', 2)).toBe('#a1b2c3')
		// A percent goes and comes back the same.
		for (const percent of [0, 1, 33, 50, 99, 100]) {
			expect(Math.round(splitColor(joinColor('#000000', percent / 100)).alpha * 100)).toBe(percent)
		}
	})

	it('finds the transparent colors', () => {
		expect(isTransparent('#ffffff00')).toBe(true)
		expect(isTransparent('#ffffff01')).toBe(false)
		expect(isTransparent('#ffffff')).toBe(false)
	})
})
