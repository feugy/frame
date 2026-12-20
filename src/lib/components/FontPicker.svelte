<script lang="ts">
	import { Check, ChevronDown } from '@lucide/svelte'
	import { FONTS, type FontKey, type SlotText } from '#lib/project.ts'
	import { shownContent } from '#lib/text.ts'

	/**
	 * Font list where each name shows in its font. A native select cannot do it: the browsers
	 * (Chrome, Firefox on macOS) show its open list without the styles of the options.
	 * The list shows in the window (fixed), under the button or above it: the panel scrolls, so a
	 * list in it would be cut. It closes on a scroll of the page or a resize (it does not follow).
	 */
	let {
		value,
		text,
		onchange
	}: {
		value: FontKey
		/** The text of the area: the options show its start, with its style. */
		text?: SlotText
		onchange: (font: FontKey) => void
	} = $props()

	/** Length of the text sample in the options. */
	const SAMPLE_LENGTH = 25
	/** Minimum width of the list, in pixels. */
	const LIST_WIDTH = 260
	/** Height of an option with a text sample, in pixels. */
	const OPTION_HEIGHT = 46
	/** Maximum height of the list: 4 fonts, with the padding (8 px) and the border (2 px). */
	const LIST_HEIGHT = 4 * OPTION_HEIGHT + 10
	/** Space between the list and the button or the window edges. */
	const MARGIN = 8

	/** The first characters of the text, on one line ("…" when it is cut). */
	const sample = $derived.by(() => {
		if (!text) return ''
		const chars = [...shownContent(text).replace(/\s+/g, ' ').trim()]
		return chars.length > SAMPLE_LENGTH
			? `${chars.slice(0, SAMPLE_LENGTH).join('').trimEnd()}…`
			: chars.join('')
	})

	const keys = Object.keys(FONTS) as FontKey[]
	const id = $props.id()

	let open = $state(false)
	/** Option under the keyboard, while the list is open. */
	let active = $state(0)
	let button = $state<HTMLButtonElement>()
	let list = $state<HTMLUListElement>()
	/** Place of the list in the window. */
	let at = $state({ left: 0, width: LIST_WIDTH, maxHeight: LIST_HEIGHT } as {
		left: number
		width: number
		maxHeight: number
		top?: number
		bottom?: number
	})

	function show() {
		if (!button) return
		const rect = button.getBoundingClientRect()
		const width = Math.max(rect.width, LIST_WIDTH)
		const left = Math.max(MARGIN, Math.min(rect.left, window.innerWidth - width - MARGIN))
		const below = window.innerHeight - rect.bottom - 2 * MARGIN
		const above = rect.top - 2 * MARGIN
		// Above the button when there is not enough space under it, and more space above.
		const up = below < LIST_HEIGHT && above > below
		at = up
			? {
					left,
					width,
					maxHeight: Math.min(LIST_HEIGHT, above),
					bottom: window.innerHeight - rect.top + 4
				}
			: { left, width, maxHeight: Math.min(LIST_HEIGHT, below), top: rect.bottom + 4 }
		active = Math.max(0, keys.indexOf(value))
		open = true
	}

	function hide(focusButton: boolean) {
		open = false
		if (focusButton) button?.focus()
	}

	function choose(font: FontKey) {
		if (font !== value) onchange(font)
		hide(true)
	}

	/** Focus the list when it opens, and keep the active option visible. */
	$effect(() => {
		if (!open || !list) return
		// Scroll the list only: scrollIntoView and a focus with scroll would also scroll the panel,
		// and a scroll closes the list.
		list.focus({ preventScroll: true })
		const option = list.querySelector<HTMLElement>(`#${CSS.escape(`${id}-${keys[active]}`)}`)
		if (!option) return
		if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
		else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
			list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight
		}
	})

	/** A click out of the button and of the list, a scroll out of the list or a resize close it. */
	$effect(() => {
		if (!open) return
		const outside = (event: PointerEvent) => {
			const target = event.target as Node
			if (!button?.contains(target) && !list?.contains(target)) hide(false)
		}
		const scroll = (event: Event) => event.target !== list && hide(false)
		const resize = () => hide(false)
		document.addEventListener('pointerdown', outside, true)
		window.addEventListener('scroll', scroll, { capture: true, passive: true })
		window.addEventListener('resize', resize)
		return () => {
			document.removeEventListener('pointerdown', outside, true)
			window.removeEventListener('scroll', scroll, { capture: true })
			window.removeEventListener('resize', resize)
		}
	})

	function onListKey(event: KeyboardEvent) {
		const moves: Record<string, number> = {
			ArrowDown: active + 1,
			ArrowUp: active - 1,
			Home: 0,
			End: keys.length - 1
		}
		if (event.key in moves) {
			event.preventDefault()
			active = Math.min(keys.length - 1, Math.max(0, moves[event.key]))
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault()
			choose(keys[active])
		} else if (event.key === 'Escape') {
			// Close the list only: the slot stays selected.
			event.preventDefault()
			event.stopPropagation()
			hide(true)
		} else if (event.key === 'Tab') {
			hide(false)
		}
	}
</script>

<div class="relative min-w-0 flex-1">
	<button
		bind:this={button}
		type="button"
		class="flex w-full items-center gap-1 rounded border border-neutral-300 bg-white py-0.5 pr-1 pl-1.5 text-left text-xs text-neutral-900 hover:border-neutral-400"
		aria-label="Police : {FONTS[value].label}"
		aria-haspopup="listbox"
		aria-expanded={open}
		aria-controls="{id}-list"
		onclick={() => (open ? hide(false) : show())}
		onkeydown={(event) => {
			if (!open && ['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) {
				event.preventDefault()
				show()
			}
		}}
	>
		<span class="min-w-0 flex-1 truncate" style:font-family={FONTS[value].family}>
			{FONTS[value].label}
		</span>
		<ChevronDown class="size-3.5 shrink-0 text-neutral-500" />
	</button>
	{#if open}
		<ul
			bind:this={list}
			id="{id}-list"
			role="listbox"
			tabindex="-1"
			aria-label="Police"
			aria-activedescendant="{id}-{keys[active]}"
			class="fixed z-50 overflow-y-auto rounded-md border border-neutral-200 bg-white py-1 shadow-lg outline-none"
			style:left="{at.left}px"
			style:width="{at.width}px"
			style:max-height="{at.maxHeight}px"
			style:top={at.top === undefined ? null : `${at.top}px`}
			style:bottom={at.bottom === undefined ? null : `${at.bottom}px`}
			onkeydown={onListKey}
		>
			{#each keys as key, index (key)}
				<!-- The list has the focus and handles the keys (aria-activedescendant). -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id="{id}-{key}"
					role="option"
					aria-selected={key === value}
					class={[
						'flex cursor-pointer items-center gap-1.5 px-2 py-1.5',
						index === active ? 'bg-sky-50 text-sky-800' : 'text-neutral-900'
					]}
					onpointerenter={() => (active = index)}
					onclick={() => choose(key)}
				>
					<!-- The text sample in the font (with the bold, italic and capitals of the text), then the
					     font name. -->
					<span class="flex min-w-0 flex-1 flex-col">
						<span
							class="truncate text-base leading-tight"
							style:font-family={FONTS[key].family}
							style:font-weight={sample && text?.bold ? 700 : 400}
							style:font-style={sample && text?.italic ? 'italic' : 'normal'}
						>
							{sample || FONTS[key].label}
						</span>
						{#if sample}
							<span class="truncate text-[11px] leading-tight text-neutral-500">
								{FONTS[key].label}
							</span>
						{/if}
					</span>
					{#if key === value}<Check class="size-3.5 shrink-0 text-sky-600" />{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
