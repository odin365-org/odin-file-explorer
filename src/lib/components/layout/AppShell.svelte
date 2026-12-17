<script lang="ts">
  import { handleKeydown } from '#lib/commands/index.ts';
  import DialogHost from '../dialogs/DialogHost.svelte';
  import FileList from '../explorer/FileList.svelte';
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
    <FileList />
    <StatusBar />
  </main>
</div>

<CommandPalette />
<DialogHost />
<Toasts />

<style>
  .app {
    height: 100%;
  }
</style>
