<script lang="ts">
	import {
		CircleAlert,
		Clock,
		Image as ImageIcon,
		LoaderCircle,
		LogOut,
		Pencil,
		Plus,
		Trash2
	} from '@lucide/svelte'
	import logo from '#lib/assets/favicon.svg'
	import CardMenu, { MENU_ITEM, MENU_ITEM_DANGER } from '#lib/components/CardMenu.svelte'
	import { goto, refreshAll } from '$app/navigation'
	import type { PageProps } from './$types'

	let { data }: PageProps = $props()

	let creating = $state(false)
	let errorMessage = $state('')

	async function create() {
		creating = true
		errorMessage = ''
		try {
			const response = await fetch('/api/projects', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: '{}'
			})
			if (!response.ok) throw new Error(`Création impossible (${response.status})`)
			const project = (await response.json()) as { id: string }
			// A new project starts with its layout.
			await goto(`/p/${project.id}#mise-en-page`)
		} catch (cause) {
			errorMessage = (cause as Error).message
		} finally {
			creating = false
		}
	}

	async function remove(id: string, name: string) {
		if (!confirm(`Supprimer définitivement « ${name} » et ses images ?`)) return
		const response = await fetch(`/api/projects/${id}`, { method: 'DELETE' })
		if (!response.ok) errorMessage = `Suppression impossible (${response.status})`
		await refreshAll()
	}

	/** Project with the name in edition, and the edited name. */
	let renaming = $state<string | null>(null)
	let draft = $state('')

	async function endRename(id: string, name: string, keep: boolean) {
		if (renaming !== id) return
		renaming = null
		const value = draft.trim()
		if (!keep || !value || value === name) return
		const response = await fetch(`/api/projects/${id}`, {
			method: 'PATCH',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ name: value })
		})
		if (!response.ok) errorMessage = `Renommage impossible (${response.status})`
		await refreshAll()
	}

	/** Focus and select the name field when it shows. */
	const focusName = (node: HTMLInputElement) => {
		node.focus()
		node.select()
	}

	const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
</script>

<svelte:head>
	<title>Frame</title>
</svelte:head>

<div class="min-h-dvh bg-neutral-100">
	<header class="border-b border-neutral-200 bg-white">
		<div class="mx-auto flex max-w-5xl items-center gap-4 px-4 py-4">
			<h1 class="flex items-center gap-2 text-xl font-bold text-neutral-900">
				<img src={logo} alt="" class="size-7" />
				Frame
			</h1>
			<div class="ml-auto flex items-center gap-3">
				{#if data.authEnabled}
					<form method="POST" action="/login?/logout">
						<button
							class="inline-flex items-center gap-1.5 text-sm text-neutral-500 hover:text-neutral-900"
						>
							<LogOut class="size-4" />
							Déconnexion
						</button>
					</form>
				{/if}
			</div>
		</div>
	</header>

	<main class="mx-auto max-w-5xl px-4 py-8">
		{#if errorMessage}
			<p
				role="alert"
				class="mb-4 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700"
			>
				<CircleAlert class="size-4 shrink-0" />
				{errorMessage}
			</p>
		{/if}

		<ul class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
			<!-- First item: create a project. -->
			<li>
				<button
					type="button"
					class="flex h-full min-h-48 w-full flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-neutral-300 bg-white/60 p-4 text-sm font-semibold text-neutral-600 transition-colors hover:border-sky-500 hover:bg-white hover:text-sky-700 disabled:opacity-60"
					disabled={creating}
					onclick={create}
				>
					{#if creating}
						<LoaderCircle class="size-8 animate-spin" strokeWidth={1.5} />
						Création…
					{:else}
						<Plus class="size-8" strokeWidth={1.5} />
						Nouveau projet
					{/if}
				</button>
			</li>
			{#each data.projects as project (project.id)}
				<li class="relative overflow-hidden rounded-xl border border-neutral-200 bg-white">
					<a href="/p/{project.id}" class="block">
						<div class="flex aspect-square items-center justify-center bg-neutral-200">
							{#if project.hasPreview}
								<img
									src="/api/files/projects/{project.id}/preview.jpg?v={encodeURIComponent(
										project.updatedAt
									)}"
									alt=""
									loading="lazy"
									class={[
										'h-full w-full',
										project.format === 'portrait' ? 'object-contain' : 'object-cover'
									]}
								/>
							{:else}
								<ImageIcon class="size-8 text-neutral-400" strokeWidth={1.5} />
							{/if}
						</div>
					</a>
					{#snippet date()}
						<p class="flex items-center gap-1 text-xs text-neutral-500">
							<Clock class="size-3" />
							{dateFormat.format(new Date(project.updatedAt))}
						</p>
					{/snippet}
					<!-- Space at the right for the menu button. -->
					{#if renaming === project.id}
						<div class="py-2 pr-9 pl-3">
							<input
								type="text"
								aria-label="Nom du projet"
								maxlength="120"
								class="block w-full rounded-sm border-0 bg-transparent p-0 text-sm leading-5 font-medium text-neutral-900 outline-2 outline-offset-2 outline-sky-500 focus:ring-0"
								bind:value={draft}
								{@attach focusName}
								onkeydown={(event) => {
									if (event.key === 'Enter') endRename(project.id, project.name, true)
									if (event.key === 'Escape') endRename(project.id, project.name, false)
								}}
								onblur={() => endRename(project.id, project.name, true)}
							/>
							{@render date()}
						</div>
					{:else}
						<a href="/p/{project.id}" class="block py-2 pr-9 pl-3" tabindex="-1">
							<p class="truncate text-sm font-medium text-neutral-900">{project.name}</p>
							{@render date()}
						</a>
					{/if}
					<!-- Same menu as the image and template cards. -->
					<div class="absolute right-2 bottom-2.5 flex">
						<CardMenu
							label="Actions pour « {project.name} »"
							firstColumn={false}
							width={160}
							buttonClass="flex size-5 shrink-0 items-center justify-center rounded text-neutral-500 hover:bg-neutral-100 hover:text-neutral-900"
						>
							{#snippet children(close)}
								<button
									type="button"
									role="menuitem"
									class={MENU_ITEM}
									onclick={() => {
										close()
										renaming = project.id
										draft = project.name
									}}
								>
									<Pencil class="size-3.5 shrink-0" /> Renommer
								</button>
								<button
									type="button"
									role="menuitem"
									class={MENU_ITEM_DANGER}
									onclick={() => {
										close()
										remove(project.id, project.name)
									}}
								>
									<Trash2 class="size-3.5 shrink-0" /> Supprimer
								</button>
							{/snippet}
						</CardMenu>
					</div>
				</li>
			{/each}
		</ul>
	</main>
</div>
