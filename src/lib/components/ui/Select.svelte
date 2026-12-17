<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    options: readonly { value: T; label: string }[];
    value: T;
    id?: string;
  }

  let {
    label,
    options,
    value = $bindable(),
    id = `select-${Math.random().toString(36).slice(2, 9)}`,
  }: Props = $props();
</script>

<div class="field">
  <label for={id}>{label}</label>
  <select {id} bind:value>
    {#each options as option (option.value)}
      <option value={option.value}>{option.label}</option>
    {/each}
  </select>
</div>

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }
  label {
    font-size: var(--text-sm);
    line-height: var(--lh-sm);
    color: var(--fg-muted);
    font-weight: var(--weight-medium);
  }
  select {
    height: var(--control-md);
    padding: 0 var(--space-2);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-input);
  }
  select:focus-visible {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--focus-halo);
  }
</style>
