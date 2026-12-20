import { describe, expect, it } from 'vitest'
import { areaAt, mirrorLayout, remapSlots, resizeAreas, canResizeSide, resizeSide } from './grid'
import { type Area, areasWithBig, defaultCrop, singleAreas, type Slot } from './project'

/** Checks that the areas cover each cell of the grid exactly once. */
function expectTiling(areas: Area[], columns: number, rows: number) {
	const count = Array.from({ length: rows }, () => Array<number>(columns).fill(0))
	for (const area of areas) {
		for (let r = area.row; r < area.row + area.rows; r++) {
			for (let c = area.col; c < area.col + area.cols; c++) count[r][c] += 1
		}
	}
	expect(count.flat().every((value) => value === 1)).toBe(true)
}

const slot = (name: string | null): Slot => ({ imageId: name, crop: defaultCrop() })

describe('areaAt', () => {
	it('finds the area of a cell', () => {
		const areas = areasWithBig(3, 3, { col: 1, row: 1, cols: 2, rows: 2 })
		expect(areas[areaAt(areas, 2, 2)]).toEqual({ col: 1, row: 1, cols: 2, rows: 2 })
		expect(areas[areaAt(areas, 0, 2)]).toEqual({ col: 0, row: 2, cols: 1, rows: 1 })
	})
})

describe('resizeAreas', () => {
	it('adds single cells when the grid grows', () => {
		const areas = resizeAreas(areasWithBig(3, 3), 4, 4)
		expectTiling(areas, 4, 4)
		expect(areas[0]).toEqual({ col: 0, row: 0, cols: 2, rows: 2 })
		expect(areas).toHaveLength(1 + 12)
	})

	it('cuts the areas at the new limits when the grid shrinks', () => {
		const areas = resizeAreas(areasWithBig(3, 3, { col: 1, row: 1, cols: 2, rows: 2 }), 2, 2)
		expectTiling(areas, 2, 2)
		expect(areas).toContainEqual({ col: 1, row: 1, cols: 1, rows: 1 })
	})
})

describe('remapSlots', () => {
	it('keeps the image of the first cell when cells merge, and frees the others', () => {
		const before = singleAreas(2, 1)
		const after = [{ col: 0, row: 0, cols: 2, rows: 1 }]
		expect(remapSlots(before, [slot('a'), slot('b')], after).map((s) => s.imageId)).toEqual(['a'])
	})

	it('keeps the image in the first cell when an area splits', () => {
		const before = areasWithBig(3, 3)
		const after = singleAreas(3, 3)
		const slots = before.map((_, index) => slot(index === 0 ? 'big' : `s${index}`))
		const result = remapSlots(before, slots, after).map((s) => s.imageId)
		expect(result[0]).toBe('big')
		// The other cells of the old 2x2 area are empty. The small images keep their cells.
		expect(result).toEqual(['big', null, 's1', null, null, 's2', 's3', 's4', 's5'])
	})

	it('moves the images without a place to the empty areas, in reading order', () => {
		// "Classique 3 x 3" (6 images) to a 2 x 2 grid: 3 new areas start in the old large area.
		const before = areasWithBig(3, 3)
		const slots = before.map((_, index) => slot(index === 0 ? 'big' : `s${index}`))
		const result = remapSlots(before, slots, singleAreas(2, 2)).map((s) => s.imageId)
		expect(result).toEqual(['big', 's1', 's2', 's3'])
	})

	it('keeps an image in the list when there is no empty area for it', () => {
		const before = singleAreas(3, 1)
		const result = remapSlots(before, ['a', 'b', 'c'].map(slot), singleAreas(2, 1))
		expect(result.map((s) => s.imageId)).toEqual(['a', 'b'])
	})

	it('keeps each image at its position when the grid grows', () => {
		const before = singleAreas(2, 2)
		const after = resizeAreas(before, 3, 2)
		const result = remapSlots(before, ['a', 'b', 'c', 'd'].map(slot), after)
		expect(result.map((s) => s.imageId)).toEqual(['a', 'b', null, 'c', 'd', null])
	})
})

describe('mirrorLayout', () => {
	const areas = areasWithBig(3, 3)
	const slots = areas.map((_, index) => slot(index === 0 ? 'big' : `s${index}`))

	it('moves the big area to the right, and each image with its area', () => {
		const result = mirrorLayout(areas, slots, 3, 3, 'horizontal')
		expectTiling(result.areas, 3, 3)
		const big = result.areas.findIndex((area) => area.cols === 2)
		expect(result.areas[big]).toEqual({ col: 1, row: 0, cols: 2, rows: 2 })
		expect(result.slots[big].imageId).toBe('big')
		// The small area at the top right (s1) moves to the top left.
		expect(result.areas[0]).toEqual({ col: 0, row: 0, cols: 1, rows: 1 })
		expect(result.slots[0].imageId).toBe('s1')
		expect(result.order[0]).toBe(1)
	})

	it('moves the big area down with a vertical mirror, and twice gives the start', () => {
		const once = mirrorLayout(areas, slots, 3, 3, 'vertical')
		const big = once.areas.findIndex((area) => area.cols === 2)
		expect(once.areas[big]).toEqual({ col: 0, row: 1, cols: 2, rows: 2 })
		const twice = mirrorLayout(once.areas, once.slots, 3, 3, 'vertical')
		expect(twice.areas).toEqual(areas)
		expect(twice.slots.map((s) => s.imageId)).toEqual(slots.map((s) => s.imageId))
	})
})

describe('resizeSide', () => {
	// Big 2x2 area at the top left, then five 1x1 areas.
	const areas = areasWithBig(3, 3)
	const names = ['big', 's1', 's2', 's3', 's4', 's5']
	const slotsOf = (origin: number[]) => origin.map((o) => (o >= 0 ? names[o] : null))

	it('grows to the right over the areas that it covers fully', () => {
		const result = resizeSide(areas, 0, 'right', 1, 3, 3)!
		expectTiling(result.areas, 3, 3)
		expect(result.areas[result.index]).toEqual({ col: 0, row: 0, cols: 3, rows: 2 })
		expect(slotsOf(result.origin)).toEqual(['big', 's3', 's4', 's5'])
	})

	it('grows to the left into a larger area: the rest of it keeps its image', () => {
		const result = resizeSide(areas, 1, 'left', 1, 3, 3)!
		expectTiling(result.areas, 3, 3)
		expect(result.areas[result.index]).toEqual({ col: 1, row: 0, cols: 2, rows: 1 })
		expect(slotsOf(result.origin)[result.index]).toBe('s1')
		const rest = areaAt(result.areas, 0, 1)
		expect(result.areas[rest]).toEqual({ col: 0, row: 1, cols: 2, rows: 1 })
		expect(slotsOf(result.origin)[rest]).toBe('big')
		expect(slotsOf(result.origin)[areaAt(result.areas, 0, 0)]).toBeNull()
	})

	it('shrinks from the top: the freed cells are new empty areas', () => {
		const result = resizeSide(areas, 0, 'top', -1, 3, 3)!
		expectTiling(result.areas, 3, 3)
		expect(result.areas[result.index]).toEqual({ col: 0, row: 1, cols: 2, rows: 1 })
		expect(slotsOf(result.origin)[result.index]).toBe('big')
		expect(slotsOf(result.origin).filter((name) => name === null)).toHaveLength(2)
	})

	it('stays in the grid and keeps one cell', () => {
		expect(canResizeSide(areas, 0, 'left', 1, 3, 3)).toBe(false)
		expect(canResizeSide(areas, 0, 'top', 1, 3, 3)).toBe(false)
		expect(canResizeSide(areas, 0, 'bottom', 1, 3, 3)).toBe(true)
		expect(canResizeSide(areas, 5, 'bottom', 1, 3, 3)).toBe(false)
		expect(canResizeSide(areas, 1, 'right', -1, 3, 3)).toBe(false)
		expect(canResizeSide(areas, 0, 'right', -1, 3, 3)).toBe(true)
		expect(resizeSide(areas, 1, 'top', -1, 3, 3)).toBeNull()
	})
})
