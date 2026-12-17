<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLButtonAttributes } from 'svelte/elements';

  interface Props extends HTMLButtonAttributes {
    variant?: 'default' | 'primary' | 'danger' | 'ghost';
    /** Dialog footers use the large size. */
    large?: boolean;
    children: Snippet;
  }

  let {
    variant = 'default',
    large = false,
    type = 'button',
    class: className = '',
    children,
    ...rest
  }: Props = $props();
</script>

<button
  class="btn {variant === 'default' ? '' : `btn-${variant}`} {large ? 'btn-lg' : ''} {className}"
  {type}
  {...rest}
>
  {@render children()}
</button>
