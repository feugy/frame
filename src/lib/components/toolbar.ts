/** A bar of icon buttons in one piece, with thin lines between the buttons. */
export const TOOLBAR =
	'flex divide-x divide-neutral-300 overflow-hidden rounded-md border border-neutral-300 bg-white'

/** A button of a toolbar. Give it a width, or flex-1 to share the full line. */
export function toolbarButton(pressed = false) {
	return [
		'flex items-center justify-center py-1.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent',
		pressed ? 'bg-sky-50 text-sky-700 hover:bg-sky-100' : 'text-neutral-800 hover:bg-neutral-50'
	].join(' ')
}
