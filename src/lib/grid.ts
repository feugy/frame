import { type Area, emptySlot, hasContent, singleAreas, type Slot, sortAreas } from './project'

export type Side = 'top' | 'right' | 'bottom' | 'left'

const contains = (area: Area, col: number, row: number) =>
	col >= area.col && col < area.col + area.cols && row >= area.row && row < area.row + area.rows

const intersects = (a: Area, b: Area) =>
	a.col < b.col + b.cols &&
	b.col < a.col + a.cols &&
	a.row < b.row + b.rows &&
	b.row < a.row + a.rows

/** Index of the area that contains the cell. */
export function areaAt(areas: Area[], col: number, row: number) {
	return areas.findIndex((area) => contains(area, col, row))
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
 * Each slot goes to one area only. Then the slots without a place (image, color or text) go to
 * the empty areas, in reading order. The images that still have no place stay in the image list.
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
	const placed = newAreas.map(
		(area, index) => same[index] ?? take(areaAt(oldAreas, area.col, area.row)) ?? emptySlot()
	)
	// An area with a color or a text keeps it: only the empty areas get the other slots.
	const homeless = oldSlots.filter((slot, index) => !used.has(index) && hasContent(slot))
	return placed.map((slot) => (hasContent(slot) ? slot : (homeless.shift() ?? slot)))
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

/** The row or column of cells along one side: in the area, or just out of it. */
function sideStrip(area: Area, side: Side, outside: boolean): Area {
	switch (side) {
		case 'left':
			return { col: outside ? area.col - 1 : area.col, row: area.row, cols: 1, rows: area.rows }
		case 'right':
			return {
				col: outside ? area.col + area.cols : area.col + area.cols - 1,
				row: area.row,
				cols: 1,
				rows: area.rows
			}
		case 'top':
			return { col: area.col, row: outside ? area.row - 1 : area.row, cols: area.cols, rows: 1 }
		case 'bottom':
			return {
				col: area.col,
				row: outside ? area.row + area.rows : area.row + area.rows - 1,
				cols: area.cols,
				rows: 1
			}
	}
}

/** The parts of an area out of a cut, as rectangles. */
function subtract(area: Area, cut: Area): Area[] {
	if (!intersects(area, cut)) return [area]
	const pieces: Area[] = []
	const areaBottom = area.row + area.rows
	const cutBottom = cut.row + cut.rows
	if (cut.row > area.row)
		pieces.push({ col: area.col, row: area.row, cols: area.cols, rows: cut.row - area.row })
	if (areaBottom > cutBottom)
		pieces.push({ col: area.col, row: cutBottom, cols: area.cols, rows: areaBottom - cutBottom })
	const row = Math.max(area.row, cut.row)
	const rows = Math.min(areaBottom, cutBottom) - row
	const areaRight = area.col + area.cols
	const cutRight = cut.col + cut.cols
	if (cut.col > area.col) pieces.push({ col: area.col, row, cols: cut.col - area.col, rows })
	if (areaRight > cutRight) pieces.push({ col: cutRight, row, cols: areaRight - cutRight, rows })
	return pieces
}

/**
 * True when the area can grow (delta 1) or shrink (delta -1) by one cell on this side.
 * It grows in the grid only, and it keeps one cell at least.
 */
export function canResizeSide(
	areas: Area[],
	index: number,
	side: Side,
	delta: 1 | -1,
	gridColumns: number,
	gridRows: number
): boolean {
	const area = areas[index]
	if (!area) return false
	if (delta < 0) return side === 'left' || side === 'right' ? area.cols > 1 : area.rows > 1
	const strip = sideStrip(area, side, true)
	return (
		strip.col >= 0 &&
		strip.row >= 0 &&
		strip.col + strip.cols <= gridColumns &&
		strip.row + strip.rows <= gridRows
	)
}

/**
 * Grows (delta 1) or shrinks (delta -1) an area by one cell on one side.
 * - Grow: the area takes the next row or column, on its own width or height. An area that it
 *   cuts keeps the rest of its cells, as rectangles; its image goes to the largest one.
 *   An area that it covers fully goes away.
 * - Shrink: the area frees its row or column on this side. The freed cells become 1x1 areas.
 *
 * Returns the areas in reading order, the old index of each new area (-1 for a new, empty
 * area), and the new index of the area. Returns null when the change is not possible.
 */
export function resizeSide(
	areas: Area[],
	index: number,
	side: Side,
	delta: 1 | -1,
	gridColumns: number,
	gridRows: number
): { areas: Area[]; origin: number[]; index: number } | null {
	if (!canResizeSide(areas, index, side, delta, gridColumns, gridRows)) return null
	const area = areas[index]
	const items: { area: Area; origin: number }[] = []
	if (delta > 0) {
		const strip = sideStrip(area, side, true)
		const col = Math.min(area.col, strip.col)
		const row = Math.min(area.row, strip.row)
		const grown = {
			col,
			row,
			cols: Math.max(area.col + area.cols, strip.col + strip.cols) - col,
			rows: Math.max(area.row + area.rows, strip.row + strip.rows) - row
		}
		areas.forEach((other, i) => {
			if (i === index) {
				items.push({ area: grown, origin: i })
				return
			}
			const pieces = subtract(other, strip)
			const size = (piece: Area) => piece.cols * piece.rows
			const keep = pieces.reduce(
				(best, piece, k) => (size(piece) > size(pieces[best]) ? k : best),
				0
			)
			pieces.forEach((piece, k) => items.push({ area: piece, origin: k === keep ? i : -1 }))
		})
	} else {
		const strip = sideStrip(area, side, false)
		areas.forEach((other, i) =>
			items.push({ area: i === index ? subtract(area, strip)[0] : other, origin: i })
		)
		for (const cell of singleAreas(strip.cols, strip.rows)) {
			items.push({
				area: { ...cell, col: cell.col + strip.col, row: cell.row + strip.row },
				origin: -1
			})
		}
	}
	items.sort((a, b) => a.area.row - b.area.row || a.area.col - b.area.col)
	return {
		areas: items.map((item) => item.area),
		origin: items.map((item) => item.origin),
		index: items.findIndex((item) => item.origin === index)
	}
}
