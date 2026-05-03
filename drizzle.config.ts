import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './electron/db/categories/schema.ts',
  out: './electron/db/migrations',
  dialect: 'sqlite',
})
