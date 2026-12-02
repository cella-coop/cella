// The options the shell compiles this package with (its vite.config.ts),
// for svelte-check, which reads the config nearest each component: async
// Svelte, so `Lazy` may await the module it draws.
export default {
  compilerOptions: { experimental: { async: true } },
}
