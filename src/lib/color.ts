/** A color: "#rrggbb" (opaque) or "#rrggbbaa" (with an alpha channel). */
export const COLOR = /^#[0-9a-f]{6}([0-9a-f]{2})?$/i

/** The opaque part ("#rrggbb") and the alpha (0 to 1) of a color. */
export function splitColor(color: string): { rgb: string; alpha: number } {
	const rgb = color.slice(0, 7).toLowerCase()
	const alpha = color.length === 9 ? parseInt(color.slice(7, 9), 16) / 255 : 1
	return { rgb, alpha }
}

/** A color from its opaque part and its alpha (0 to 1). Opaque colors stay "#rrggbb". */
export function joinColor(rgb: string, alpha: number): string {
	const value = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
	const base = rgb.slice(0, 7).toLowerCase()
	return value === 255 ? base : `${base}${value.toString(16).padStart(2, '0')}`
}

/** True when the color does not show (alpha 0). */
export const isTransparent = (color: string) => splitColor(color).alpha === 0
