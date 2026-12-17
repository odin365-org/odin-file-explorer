<script lang="ts">
  import { handleKeydown } from '#lib/commands/index.ts';
  import DialogHost from '../dialogs/DialogHost.svelte';
  import { preview } from '#lib/stores/preview.svelte.ts';
  import FileList from '../explorer/FileList.svelte';
  import PreviewPane from '../preview/PreviewPane.svelte';
  import QuickLook from '../preview/QuickLook.svelte';
  import CommandPalette from './CommandPalette.svelte';
  import Sidebar from './Sidebar.svelte';
  import StatusBar from './StatusBar.svelte';
  import Toasts from './Toasts.svelte';
  import Toolbar from './Toolbar.svelte';
</script>

<svelte:window onkeydown={handleKeydown} />

<div class="body app">
  <Sidebar />
  <main class="main">
    <Toolbar />
    <div class="split">
      <FileList />
      {#if preview.panel}<PreviewPane />{/if}
    </div>
    <StatusBar />
  </main>
</div>

<QuickLook />
<CommandPalette />
<DialogHost />
<Toasts />

<style>
  .app {
    height: 100%;
  }
</style>
