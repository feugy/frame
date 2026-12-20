import { describe, expect, it } from 'vitest'
import {
	areaAt,
	canResizeArea,
	expandSelection,
	mergeAreas,
	mirrorLayout,
	remapSlots,
	resizeArea,
	resizeAreas,
	splitArea
} from './grid'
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

describe('merge and split', () => {
	it('merges a rectangle of single cells', () => {
		const areas = mergeAreas(singleAreas(3, 3), { col: 1, row: 0, cols: 2, rows: 1 })
		expectTiling(areas, 3, 3)
		expect(areas).toHaveLength(8)
		expect(areas[1]).toEqual({ col: 1, row: 0, cols: 2, rows: 1 })
	})

	it('grows a selection that cuts an area, so the grid stays valid', () => {
		const areas = areasWithBig(3, 3)
		// The selection takes one cell of the 2x2 area and the cell on its right.
		const grown = expandSelection(areas, { col: 1, row: 1, cols: 2, rows: 1 })
		expect(grown).toEqual({ col: 0, row: 0, cols: 3, rows: 2 })
		const merged = mergeAreas(areas, { col: 1, row: 1, cols: 2, rows: 1 })
		expectTiling(merged, 3, 3)
		expect(merged).toHaveLength(4)
	})

	it('splits a merged area into single cells', () => {
		const areas = splitArea(areasWithBig(3, 3), 0)
		expectTiling(areas, 3, 3)
		expect(areas).toEqual(singleAreas(3, 3))
	})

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
		const after = mergeAreas(before, { col: 0, row: 0, cols: 2, rows: 1 })
		expect(remapSlots(before, [slot('a'), slot('b')], after).map((s) => s.imageId)).toEqual(['a'])
	})

	it('keeps the image in the first cell when an area splits', () => {
		const before = areasWithBig(3, 3)
		const after = splitArea(before, 0)
		const slots = before.map((_, index) => slot(index === 0 ? 'big' : `s${index}`))
		const result = remapSlots(before, slots, after).map((s) => s.imageId)
		expect(result[0]).toBe('big')
		// The other cells of the old 2x2 area are empty. The small images keep their cells.
		expect(result).toEqual(['big', null, 's1', null, null, 's2', 's3', 's4', 's5'])
	})

	it('keeps each image at its position when the grid grows', () => {
		const before = singleAreas(2, 2)
		const after = resizeAreas(before, 3, 2)
		const result = remapSlots(before, ['a', 'b', 'c', 'd'].map(slot), after)
		expect(result.map((s) => s.imageId)).toEqual(['a', 'b', null, 'c', 'd', null])
	})
})

describe('resizeArea', () => {
	it('grows an area to the right and down', () => {
		const areas = resizeArea(singleAreas(3, 3), 4, 2, 2, 3, 3)
		expectTiling(areas, 3, 3)
		expect(areas).toContainEqual({ col: 1, row: 1, cols: 2, rows: 2 })
		expect(areas).toHaveLength(6)
	})

	it('shrinks an area and frees the other cells', () => {
		const areas = resizeArea(areasWithBig(3, 3), 0, 2, 1, 3, 3)
		expectTiling(areas, 3, 3)
		expect(areas[0]).toEqual({ col: 0, row: 0, cols: 2, rows: 1 })
		expect(areas).toContainEqual({ col: 0, row: 1, cols: 1, rows: 1 })
		expect(areas).toContainEqual({ col: 1, row: 1, cols: 1, rows: 1 })
	})

	it('stops at the grid edge', () => {
		const areas = resizeArea(singleAreas(3, 3), 2, 4, 1, 3, 3)
		expect(areas[2]).toEqual({ col: 2, row: 0, cols: 1, rows: 1 })
	})

	it('takes in an area that the new size cuts', () => {
		const start = mergeAreas(singleAreas(3, 3), { col: 1, row: 1, cols: 2, rows: 1 })
		const areas = resizeArea(start, 0, 1, 2, 3, 3)
		expectTiling(areas, 3, 3)
		// Cell (0, 0) grows down to (0, 1). It does not cut the area (1, 1) -> (2, 1).
		expect(areas[0]).toEqual({ col: 0, row: 0, cols: 1, rows: 2 })
		const wide = resizeArea(start, 0, 2, 2, 3, 3)
		expectTiling(wide, 3, 3)
		expect(wide[0]).toEqual({ col: 0, row: 0, cols: 3, rows: 2 })
	})
})

describe('canResizeArea', () => {
	const areas = areasWithBig(3, 3, { col: 1, row: 1, cols: 2, rows: 2 })
	const left = areaAt(areas, 0, 1)

	it('refuses a size that cuts a merged area', () => {
		expect(canResizeArea(areas, left, 2, 1, 3, 3)).toBe(false)
	})

	it('accepts a size that only covers single cells', () => {
		expect(canResizeArea(areas, left, 1, 2, 3, 3)).toBe(true)
		expect(canResizeArea(areas, 0, 3, 1, 3, 3)).toBe(true)
	})

	it('accepts a size that contains a whole merged area, and refuses the grid edge', () => {
		expect(canResizeArea(areas, left, 3, 2, 3, 3)).toBe(true)
		expect(canResizeArea(areas, 0, 4, 1, 3, 3)).toBe(false)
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
