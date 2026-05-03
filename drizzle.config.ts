import { defineConfig } from 'drizzle-kit'

export default defineConfig({
  schema: './electron/db/schema',
  out: './electron/db/migrations',
  dialect: 'sqlite',
})
