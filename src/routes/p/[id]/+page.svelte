<script lang="ts">
	import { beforeNavigate, goto } from '$app/navigation'
	import { page } from '$app/state'
	import { untrack } from 'svelte'
	import { CircleAlert, CircleCheck, LoaderCircle, Redo2, Save, Undo2 } from '@lucide/svelte'
	import Composer from '#lib/components/Composer.svelte'
	import ExportMenu from '#lib/components/ExportMenu.svelte'
	import Inspector from '#lib/components/Inspector.svelte'
	import Library from '#lib/components/Library.svelte'
	import ModeTabs from '#lib/components/ModeTabs.svelte'
	import logo from '#lib/assets/favicon.svg'
	import TemplateLibrary from '#lib/components/TemplateLibrary.svelte'
	import { Editor } from '#lib/client/editor.svelte.ts'
	import { FORMATS } from '#lib/project.ts'
	import { DragState, type DragSource, type DropTarget } from '#lib/client/drag.svelte.ts'
	import type { PageProps } from './$types'

	let { data }: PageProps = $props()

	// +layout.svelte creates a new page for each project id, so the initial data is enough.
	// svelte-ignore state_referenced_locally
	const editor = new Editor(structuredClone(data.project), data.templates, data.storageMode)

	function handleDrop(source: DragSource, target: DropTarget) {
		if (!target || editor.mode !== 'image') return
		if (target.kind === 'library') {
			if (source.kind === 'slot') editor.clearSlot(source.index)
			return
		}
		if (source.kind === 'slot') editor.swap(source.index, target.index)
		else editor.place(target.index, source.id)
	}

	function handleClick(source: DragSource) {
		if (source.kind !== 'image' || editor.mode !== 'image') return
		const empty = editor.doc.slots.findIndex((slot) => !slot.imageId)
		const index = editor.selected ?? (empty >= 0 ? empty : null)
		if (index !== null) editor.place(index, source.id)
	}

	const drag = new DragState(handleDrop, handleClick)

	/** The composition fits in the window height, for both formats. */
	const maxWidth = $derived(
		`min(100%, calc((100dvh - 7rem) / ${FORMATS[editor.doc.layout.format].ratio}))`
	)

	let fileInput = $state<HTMLInputElement>()
	let pickTarget: number | null = null

	function pick(slot: number | null) {
		pickTarget = slot
		fileInput?.click()
	}

	function isTyping(event: KeyboardEvent) {
		const target = event.target as HTMLElement
		return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
	}

	function onkeydown(event: KeyboardEvent) {
		const mod = event.metaKey || event.ctrlKey
		if (mod && event.key.toLowerCase() === 's') {
			event.preventDefault()
			editor.save()
			return
		}
		if (isTyping(event)) return
		if (mod && event.key.toLowerCase() === 'z') {
			event.preventDefault()
			if (event.shiftKey) editor.redo()
			else editor.undo()
			return
		}
		if (mod && event.key.toLowerCase() === 'y') {
			event.preventDefault()
			editor.redo()
			return
		}
		if (event.key === 'Escape') {
			if (editor.mode === 'layout') editor.selectedArea = null
			else editor.selected = null
			return
		}
		// The image shortcuts work in image mode only.
		if (editor.mode !== 'image') return
		const index = editor.selected
		if (index === null || !editor.doc.slots[index].imageId) return
		const step = event.shiftKey ? 0.05 : 0.01
		const crop = editor.doc.slots[index].crop
		const moves: Record<string, [number, number]> = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step]
		}
		if (event.altKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
			// Option + arrow: rotate by 1°, or by 0.1° with Shift.
			event.preventDefault()
			const angle = event.shiftKey ? 0.1 : 1
			editor.rotateBy(index, event.key === 'ArrowLeft' ? -angle : angle)
		} else if (moves[event.key]) {
			event.preventDefault()
			editor.setCrop(index, { x: crop.x + moves[event.key][0], y: crop.y + moves[event.key][1] })
			editor.commit()
		} else if (event.key === '+' || event.key === '=') {
			editor.zoomBy(index, 1.1)
			editor.commit()
		} else if (event.key === '-') {
			editor.zoomBy(index, 1 / 1.1)
			editor.commit()
		} else if (event.key === 'Delete' || event.key === 'Backspace') {
			event.preventDefault()
			editor.clearSlot(index)
		}
	}

	// The edit mode is in the URL anchor, so it stays after a reload and in the history.
	const MODE_HASH = { image: '#image', layout: '#mise-en-page' } as const
	const modeOf = (hash: string) => (hash === MODE_HASH.layout ? 'layout' : 'image')

	$effect(() => {
		editor.setMode(modeOf(page.url.hash))
	})

	$effect(() => {
		// Always show the mode in the URL.
		// Without mode in the URL: the layout comes first in a project without images.
		if (!page.url.hash)
			goto(untrack(() => editor.doc.images.length) ? MODE_HASH.image : MODE_HASH.layout, {
				replace: true,
				reset: false
			})
	})

	function selectMode(mode: 'image' | 'layout') {
		if (editor.mode !== mode) goto(MODE_HASH[mode], { reset: false })
	}

	beforeNavigate((navigation) => {
		// A change of mode stays on the same page: nothing is lost.
		if (navigation.to?.url.pathname === page.url.pathname && !navigation.willUnload) return
		if (!editor.dirty) return
		if (navigation.willUnload) {
			navigation.cancel()
			return
		}
		if (!confirm('Des modifications ne sont pas enregistrées. Quitter quand même ?')) {
			navigation.cancel()
		}
	})

	const hasFiles = (event: DragEvent) => event.dataTransfer?.types.includes('Files') ?? false
</script>

<svelte:head>
	<title>{editor.doc.name} - Frame</title>
</svelte:head>

<svelte:window
	{onkeydown}
	ondragover={(event) => hasFiles(event) && event.preventDefault()}
	ondrop={(event) => {
		if (!hasFiles(event)) return
		event.preventDefault()
		if (editor.mode !== 'image') {
			editor.notify('error', 'Passez en mode Image pour ajouter des photos.')
			return
		}
		editor.addFiles(event.dataTransfer?.files ?? [])
	}}
/>

<input
	bind:this={fileInput}
	type="file"
	accept="image/*"
	multiple
	class="hidden"
	onchange={(event) => {
		const files = event.currentTarget.files
		if (files?.length) editor.addFiles([...files], pickTarget)
		event.currentTarget.value = ''
	}}
/>

<div class="flex min-h-dvh flex-col bg-neutral-100">
	<header
		class="sticky top-0 z-20 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 border-b border-neutral-200 bg-white/90 px-4 py-2 backdrop-blur lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
	>
		<!-- Left: back to the projects, project name, undo/redo and save. -->
		<div class="flex min-w-0 items-center gap-2">
			<a
				href="/"
				class="shrink-0 rounded-md p-0.5 hover:bg-neutral-100"
				title="Retour aux projets"
				aria-label="Retour aux projets"
			>
				<img src={logo} alt="" class="size-7" />
			</a>
			<input
				type="text"
				aria-label="Nom du projet"
				value={editor.doc.name}
				maxlength="120"
				class="field-sizing-content max-w-64 min-w-16 rounded-md border-transparent bg-transparent px-2 py-1 text-sm font-medium hover:border-neutral-300 focus:border-sky-500"
				oninput={(event) => editor.setName(event.currentTarget.value)}
				onchange={(event) => {
					if (!event.currentTarget.value.trim()) editor.setName('Sans titre')
					editor.commit()
				}}
			/>
			<button
				type="button"
				class="btn"
				title="Annuler (⌘Z)"
				aria-label="Annuler"
				disabled={!editor.canUndo}
				onclick={() => editor.undo()}
			>
				<Undo2 class="size-4" />
			</button>
			<button
				type="button"
				class="btn"
				title="Rétablir (⇧⌘Z)"
				aria-label="Rétablir"
				disabled={!editor.canRedo}
				onclick={() => editor.redo()}
			>
				<Redo2 class="size-4" />
			</button>
			<button
				type="button"
				class="btn shrink-0 border-neutral-900 bg-neutral-900 text-white hover:bg-neutral-700"
				aria-label="Enregistrer"
				title={editor.saving
					? 'Enregistrement…'
					: editor.uploading
						? 'Envoi des images…'
						: 'Enregistrer (⌘S)'}
				aria-busy={editor.saving || editor.uploading > 0}
				disabled={editor.saving || editor.uploading > 0 || !editor.dirty}
				onclick={() => editor.save()}
			>
				{#if editor.saving || editor.uploading}
					<LoaderCircle class="size-4 animate-spin" />
				{:else}
					<Save class="size-4" />
				{/if}
			</button>
		</div>
		<div class="order-last col-span-2 justify-self-center lg:order-none lg:col-span-1">
			<ModeTabs mode={editor.mode} onmode={selectMode} />
		</div>
		<!-- Right: export. -->
		<div class="justify-self-end">
			<ExportMenu {editor} />
		</div>
	</header>

	<!-- A click out of the composer and of the side panels clears the selection. -->
	<main
		class="flex flex-1 flex-col gap-4 p-4 lg:flex-row lg:items-start"
		onpointerdown={(event) => {
			if (event.button !== 0 || (event.target as HTMLElement).closest('[data-composer], aside'))
				return
			editor.selected = null
			editor.selectedArea = null
		}}
	>
		<!-- Left: the library of the current mode (images or templates). -->
		<aside
			class="order-2 w-full shrink-0 lg:sticky lg:top-16 lg:order-1 lg:max-h-[calc(100dvh-5rem)] lg:w-72 lg:overflow-y-auto"
		>
			{#if editor.mode === 'image'}
				<Library {editor} {drag} onadd={() => pick(null)} />
			{:else}
				<TemplateLibrary {editor} />
			{/if}
		</aside>
		<div class="order-1 flex min-w-0 flex-1 flex-col items-center lg:order-2">
			<div class="w-full min-w-72" style:max-width={maxWidth}>
				<Composer {editor} {drag} onpick={pick} />
			</div>
		</div>
		<!-- Right: the settings of the current mode. -->
		<aside
			class="order-3 flex w-full shrink-0 flex-col gap-4 lg:sticky lg:top-16 lg:max-h-[calc(100dvh-5rem)] lg:w-88"
		>
			<div
				class="min-h-0 flex-1 rounded-xl border border-neutral-200 bg-white p-4 lg:overflow-y-auto"
			>
				<Inspector {editor} onpick={pick} />
			</div>
		</aside>
	</main>
</div>

{#if drag.active && drag.image}
	<img
		src={drag.image}
		alt=""
		class="pointer-events-none fixed z-50 size-20 -translate-x-1/2 -translate-y-1/2 rounded-md object-cover opacity-80 shadow-xl ring-2 ring-white"
		style:left="{drag.x}px"
		style:top="{drag.y}px"
	/>
{/if}

{#if editor.message}
	<div
		role={editor.message.kind === 'error' ? 'alert' : 'status'}
		class={[
			'fixed bottom-4 left-1/2 z-50 inline-flex -translate-x-1/2 items-center gap-2 rounded-lg px-4 py-2 text-sm shadow-lg',
			editor.message.kind === 'error' ? 'bg-red-600 text-white' : 'bg-neutral-900 text-white'
		]}
	>
		{#if editor.message.kind === 'error'}
			<CircleAlert class="size-4 shrink-0" />
		{:else}
			<CircleCheck class="size-4 shrink-0" />
		{/if}
		{editor.message.text}
		{#if editor.message.action}
			{@const action = editor.message.action}
			<button
				type="button"
				class="ml-2 rounded px-2 py-0.5 font-semibold text-sky-300 hover:bg-white/10 hover:text-sky-200"
				onclick={() => {
					// Read the action first: the message (and the action) goes away.
					const run = action.run
					editor.message = null
					run()
				}}
			>
				{action.label}
			</button>
		{/if}
	</div>
{/if}
