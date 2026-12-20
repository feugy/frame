import { type Area, emptySlot, singleAreas, type Slot, sortAreas } from './project'

const contains = (area: Area, col: number, row: number) =>
	col >= area.col && col < area.col + area.cols && row >= area.row && row < area.row + area.rows

const intersects = (a: Area, b: Area) =>
	a.col < b.col + b.cols &&
	b.col < a.col + a.cols &&
	a.row < b.row + b.rows &&
	b.row < a.row + a.rows

const inside = (inner: Area, outer: Area) =>
	inner.col >= outer.col &&
	inner.row >= outer.row &&
	inner.col + inner.cols <= outer.col + outer.cols &&
	inner.row + inner.rows <= outer.row + outer.rows

/** Index of the area that contains the cell. */
export function areaAt(areas: Area[], col: number, row: number) {
	return areas.findIndex((area) => contains(area, col, row))
}

/** The rectangle between two cells (inclusive). */
export function rectBetween(
	a: { col: number; row: number },
	b: { col: number; row: number }
): Area {
	const col = Math.min(a.col, b.col)
	const row = Math.min(a.row, b.row)
	return { col, row, cols: Math.abs(a.col - b.col) + 1, rows: Math.abs(a.row - b.row) + 1 }
}

/**
 * Grows the selection until it does not cut an area. The result can replace all the areas
 * that it contains, and the grid stays valid.
 */
export function expandSelection(areas: Area[], selection: Area): Area {
	let result = { ...selection }
	for (let changed = true; changed;) {
		changed = false
		for (const area of areas) {
			if (!intersects(area, result) || inside(area, result)) continue
			const col = Math.min(result.col, area.col)
			const row = Math.min(result.row, area.row)
			result = {
				col,
				row,
				cols: Math.max(result.col + result.cols, area.col + area.cols) - col,
				rows: Math.max(result.row + result.rows, area.row + area.rows) - row
			}
			changed = true
		}
	}
	return result
}

/** Merges the selection (grown to full areas) into one area. */
export function mergeAreas(areas: Area[], selection: Area): Area[] {
	const merged = expandSelection(areas, selection)
	return sortAreas([...areas.filter((area) => !inside(area, merged)), merged])
}

/** Splits one area into 1x1 areas. */
export function splitArea(areas: Area[], index: number): Area[] {
	const target = areas[index]
	if (!target) return areas
	const cells = singleAreas(target.cols, target.rows).map((cell) => ({
		...cell,
		col: cell.col + target.col,
		row: cell.row + target.row
	}))
	return sortAreas([...areas.filter((_, i) => i !== index), ...cells])
}

/** Changes the grid size. Areas are cut at the new limits, and new cells get 1x1 areas. */
export function resizeAreas(areas: Area[], columns: number, rows: number): Area[] {
	const kept = areas
		.filter((area) => area.col < columns && area.row < rows)
		.map((area) => ({
			...area,
			cols: Math.min(area.cols, columns - area.col),
			rows: Math.min(area.rows, rows - area.row)
		}))
	const added = singleAreas(columns, rows).filter(
		(cell) => !kept.some((area) => contains(area, cell.col, cell.row))
	)
	return sortAreas([...kept, ...added])
}

/**
 * Gives the slots of the old areas to the new areas. A new area gets the slot of the old area
 * that starts at the same cell, else the slot of the old area that contains its first cell.
 * Each slot goes to one area only. The other images go back to the image list.
 */
export function remapSlots(oldAreas: Area[], oldSlots: Slot[], newAreas: Area[]): Slot[] {
	const used = new Set<number>()
	const take = (index: number) => {
		if (index < 0 || used.has(index) || !oldSlots[index]) return null
		used.add(index)
		return oldSlots[index]
	}
	const same = newAreas.map((area) =>
		take(oldAreas.findIndex((old) => old.col === area.col && old.row === area.row))
	)
	return newAreas.map(
		(area, index) => same[index] ?? take(areaAt(oldAreas, area.col, area.row)) ?? emptySlot()
	)
}

/**
 * Gives an area a new size, from its first cell (top left). It grows to the right and down.
 * Areas that the new size cuts join it. The cells that it frees become 1x1 areas.
 */
export function resizeArea(
	areas: Area[],
	index: number,
	cols: number,
	rows: number,
	gridColumns: number,
	gridRows: number
): Area[] {
	const area = areas[index]
	if (!area) return areas
	const target = {
		col: area.col,
		row: area.row,
		cols: Math.max(1, Math.min(cols, gridColumns - area.col)),
		rows: Math.max(1, Math.min(rows, gridRows - area.row))
	}
	const split = splitArea(areas, index)
	return target.cols * target.rows > 1 ? mergeAreas(split, target) : split
}

/**
 * True when the area can take the new size without cutting an other area.
 * The new size must stay in the grid, and each area that it touches must be fully inside it.
 */
export function canResizeArea(
	areas: Area[],
	index: number,
	cols: number,
	rows: number,
	gridColumns: number,
	gridRows: number
): boolean {
	const area = areas[index]
	if (!area || cols < 1 || rows < 1) return false
	if (area.col + cols > gridColumns || area.row + rows > gridRows) return false
	const target = { col: area.col, row: area.row, cols, rows }
	return areas.every(
		(other, i) => i === index || !intersects(other, target) || inside(other, target)
	)
}

/**
 * Mirrors the layout: "horizontal" changes left and right, "vertical" changes top and bottom.
 * Each slot stays with its area. Returns the areas in reading order, and the slots in the same order.
 */
export function mirrorLayout(
	areas: Area[],
	slots: Slot[],
	gridColumns: number,
	gridRows: number,
	axis: 'horizontal' | 'vertical'
): { areas: Area[]; slots: Slot[]; order: number[] } {
	const items = areas.map((area, index) => ({
		area:
			axis === 'horizontal'
				? { ...area, col: gridColumns - area.col - area.cols }
				: { ...area, row: gridRows - area.row - area.rows },
		slot: slots[index] ?? emptySlot(),
		index
	}))
	items.sort((a, b) => a.area.row - b.area.row || a.area.col - b.area.col)
	return {
		areas: items.map((item) => item.area),
		slots: items.map((item) => item.slot),
		/** order[i] is the old index of the new area i. */
		order: items.map((item) => item.index)
	}
}
