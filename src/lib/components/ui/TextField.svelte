<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';

  interface Props extends HTMLInputAttributes {
    label: string;
    value: string;
    hint?: string;
    error?: string | null;
    mono?: boolean;
    element?: HTMLInputElement;
    /** Replaces the plain input, e.g. an input with a show/hide button. */
    control?: Snippet<
      [{ id: string; class: string; describedby: string | undefined; invalid: boolean }]
    >;
  }

  let {
    label,
    value = $bindable(),
    hint,
    error = null,
    mono = false,
    element = $bindable(),
    id: givenId,
    class: className = '',
    control,
    ...rest
  }: Props = $props();

  const fallbackId = `field-${Math.random().toString(36).slice(2, 9)}`;

  const id = $derived(givenId ?? fallbackId);
  const inputClass = $derived(`input ${mono ? 'mono' : ''} ${error ? 'is-invalid' : ''}`);
  const describedby = $derived(hint || error ? `${id}-note` : undefined);
</script>

<div class="field {className}">
  <label class="label" for={id}>{label}</label>
  {#if control}
    {@render control({ id, class: inputClass, describedby, invalid: !!error })}
  {:else}
    <input
      {id}
      class={inputClass}
      bind:this={element}
      bind:value
      aria-invalid={error ? 'true' : undefined}
      aria-describedby={describedby}
      spellcheck="false"
      autocomplete="off"
      {...rest}
    />
  {/if}
  {#if error}
    <span class="err" id="{id}-note">{error}</span>
  {:else if hint}
    <span class="hint" id="{id}-note">{hint}</span>
  {/if}
</div>
