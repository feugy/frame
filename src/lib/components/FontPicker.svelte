<script lang="ts">
	import { Check, ChevronDown } from '@lucide/svelte'
	import { FONTS, type FontKey } from '#lib/project.ts'

	/**
	 * Font list where each name shows in its font. A native select cannot do it: the browsers
	 * (Chrome, Firefox on macOS) show its open list without the styles of the options.
	 */
	let { value, onchange }: { value: FontKey; onchange: (font: FontKey) => void } = $props()

	const keys = Object.keys(FONTS) as FontKey[]
	const id = $props.id()

	let open = $state(false)
	/** Option under the keyboard, while the list is open. */
	let active = $state(0)
	let button = $state<HTMLButtonElement>()
	let list = $state<HTMLUListElement>()

	function show() {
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
		list.focus()
		list
			.querySelector(`#${CSS.escape(`${id}-${keys[active]}`)}`)
			?.scrollIntoView({ block: 'nearest' })
	})

	/** A click out of the button and of the list closes the list. */
	$effect(() => {
		if (!open) return
		const close = (event: PointerEvent) => {
			const target = event.target as Node
			if (!button?.contains(target) && !list?.contains(target)) hide(false)
		}
		document.addEventListener('pointerdown', close, true)
		return () => document.removeEventListener('pointerdown', close, true)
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
			class="absolute top-full right-0 left-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-md border border-neutral-200 bg-white py-1 shadow-lg outline-none"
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
						'flex cursor-pointer items-center gap-1.5 px-2 py-1.5 text-base leading-tight',
						index === active ? 'bg-sky-50 text-sky-800' : 'text-neutral-900'
					]}
					style:font-family={FONTS[key].family}
					onpointerenter={() => (active = index)}
					onclick={() => choose(key)}
				>
					<span class="min-w-0 flex-1 truncate">{FONTS[key].label}</span>
					{#if key === value}<Check class="size-3.5 shrink-0 text-sky-600" />{/if}
				</li>
			{/each}
		</ul>
	{/if}
</div>
