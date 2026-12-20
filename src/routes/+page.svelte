<script lang="ts">
	import {
		CircleAlert,
		Clock,
		HardDrive,
		Image as ImageIcon,
		LayoutGrid,
		LoaderCircle,
		LogOut,
		Plus,
		Trash2
	} from '@lucide/svelte'
	import logo from '#lib/assets/favicon.svg'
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
			await goto(`/p/${project.id}`)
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
				{#if data.storageMode === 'local'}
					<span
						class="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800"
					>
						<HardDrive class="size-3.5" />
						Stockage local
					</span>
				{/if}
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
				<button
					type="button"
					class="inline-flex items-center gap-1.5 rounded-md bg-neutral-900 px-4 py-2 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-50"
					disabled={creating}
					onclick={create}
				>
					{#if creating}
						<LoaderCircle class="size-4 animate-spin" /> Création…
					{:else}
						<Plus class="size-4" /> Nouveau projet
					{/if}
				</button>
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

		{#if data.projects.length === 0}
			<div class="rounded-xl border border-dashed border-neutral-300 bg-white p-12 text-center">
				<LayoutGrid class="mx-auto mb-3 size-10 text-neutral-300" strokeWidth={1.5} />
				<p class="text-neutral-600">Aucun projet pour l'instant.</p>
				<button
					type="button"
					class="mt-4 inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-500"
					onclick={create}
				>
					<Plus class="size-4" />
					Créer une composition
				</button>
			</div>
		{:else}
			<ul class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
				{#each data.projects as project (project.id)}
					<li class="group relative overflow-hidden rounded-xl border border-neutral-200 bg-white">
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
							<div class="px-3 py-2">
								<p class="truncate text-sm font-medium text-neutral-900">{project.name}</p>
								<p class="flex items-center gap-1 text-xs text-neutral-500">
									<Clock class="size-3" />
									{dateFormat.format(new Date(project.updatedAt))}
								</p>
							</div>
						</a>
						<button
							type="button"
							aria-label="Supprimer {project.name}"
							title="Supprimer"
							class="absolute top-2 right-2 hidden size-7 items-center justify-center rounded-full bg-black/60 text-sm text-white group-hover:flex focus:flex"
							onclick={() => remove(project.id, project.name)}
						>
							<Trash2 class="size-3.5" />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</main>
</div>
