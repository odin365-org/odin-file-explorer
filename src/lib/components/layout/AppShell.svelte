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

<div class="shell">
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
  .shell {
    display: flex;
    height: 100vh;
    overflow: hidden;
  }
  .main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg-window);
  }
</style>
