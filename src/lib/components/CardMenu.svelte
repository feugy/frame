<script module lang="ts">
	const ITEM =
		'flex items-center gap-2 px-3 py-1.5 text-left disabled:text-neutral-400 disabled:hover:bg-transparent'
	/** Style of a menu item. */
	export const MENU_ITEM = `${ITEM} hover:bg-neutral-100`
	/** Style of a menu item that deletes something. */
	export const MENU_ITEM_DANGER = `${ITEM} text-red-700 hover:bg-red-50`
</script>

<script lang="ts">
	import { EllipsisVertical } from '@lucide/svelte'
	import type { Snippet } from 'svelte'

	/**
	 * The "⋯" action menu of a library card. The menu shows in the window, under the card (or above
	 * it when the window has no space under it): the library panel scrolls, so a menu in it would be cut.
	 */
	interface Props {
		label: string
		/** The card is in the first column: the menu starts at its left edge. Else, at its right edge. */
		firstColumn: boolean
		/** Menu width, in pixels. */
		width: number
		/** Classes of the "⋯" button. */
		buttonClass: string
		/** Menu content. It gets a function that closes the menu. */
		children: Snippet<[close: () => void]>
		/** Icon of the button ("⋯" by default). */
		icon?: Snippet
	}

	let { label, firstColumn, width, buttonClass, children, icon }: Props = $props()

	/** Approximate menu height, to place it above the card near the window bottom. */
	const MENU_HEIGHT = 160

	let open = $state(false)
	let at = $state<{ left: number; top?: number; bottom?: number }>({ left: 0 })
	let root = $state<HTMLElement>()

	const close = () => (open = false)

	function toggle(button: HTMLElement) {
		if (open) return close()
		const card = (button.closest('li') ?? button).getBoundingClientRect()
		const left = firstColumn ? card.left : card.right - width
		at =
			card.bottom + 4 + MENU_HEIGHT > window.innerHeight
				? { left, bottom: window.innerHeight - card.top + 4 }
				: { left, top: card.bottom + 4 }
		open = true
	}

	// An open menu closes on a click out of it, on Escape, and on a scroll (it does not follow it).
	// Capture phase: the composer stops the pointer events of its images.
	$effect(() => {
		if (!open) return
		const outside = (event: PointerEvent) => {
			if (!root?.contains(event.target as Node)) close()
		}
		const escape = (event: KeyboardEvent) => event.key === 'Escape' && close()
		window.addEventListener('pointerdown', outside, true)
		window.addEventListener('keydown', escape)
		window.addEventListener('scroll', close, { capture: true, passive: true })
		window.addEventListener('resize', close)
		return () => {
			window.removeEventListener('pointerdown', outside, true)
			window.removeEventListener('keydown', escape)
			window.removeEventListener('scroll', close, { capture: true })
			window.removeEventListener('resize', close)
		}
	})
</script>

<div bind:this={root} class="contents">
	<button
		type="button"
		class={buttonClass}
		aria-label={label}
		aria-haspopup="menu"
		aria-expanded={open}
		onclick={(event) => toggle(event.currentTarget)}
	>
		{#if icon}{@render icon()}{:else}<EllipsisVertical class="size-3.5" />{/if}
	</button>
	{#if open}
		<div
			role="menu"
			aria-label={label}
			class="fixed z-50 flex flex-col overflow-hidden rounded-md border border-neutral-200 bg-white text-xs whitespace-nowrap shadow-lg"
			style:width="{width}px"
			style:left="{at.left}px"
			style:top={at.top === undefined ? undefined : `${at.top}px`}
			style:bottom={at.bottom === undefined ? undefined : `${at.bottom}px`}
		>
			{@render children(close)}
		</div>
	{/if}
</div>
