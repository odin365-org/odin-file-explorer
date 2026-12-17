<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    options: readonly { value: T; label: string }[];
    value: T;
  }

  let { label, options, value = $bindable() }: Props = $props();
</script>

<div class="seg" role="group" aria-label={label}>
  {#each options as option (option.value)}
    <button
      type="button"
      class="seg-btn"
      aria-pressed={option.value === value}
      onclick={() => (value = option.value)}
    >
      {option.label}
    </button>
  {/each}
</div>
