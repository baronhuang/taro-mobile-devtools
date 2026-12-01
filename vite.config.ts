import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    target: 'es2018',
    lib: {
      entry: 'src/build-entry.ts',
      formats: ['es'],
      fileName: () => 'index.js',
      cssFileName: 'style',
    },
    rolldownOptions: {
      external: /^(?:react|@tarojs\/(?:taro|components))(?:\/|$)/,
    },
  },
})
