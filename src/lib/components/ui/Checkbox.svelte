<script lang="ts">
  interface Props {
    label: string;
    checked: boolean;
    hint?: string;
  }

  let { label, checked = $bindable(), hint }: Props = $props();
</script>

<label class="check">
  <input type="checkbox" bind:checked />
  <span>
    <span>{label}</span>
    {#if hint}<span class="hint">{hint}</span>{/if}
  </span>
</label>
