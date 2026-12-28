import type { NextConfig } from 'next'

const config: NextConfig = {
  serverExternalPackages: ['playwright-core', 'google-auth-library'],
  turbopack: { root: import.meta.dirname },
}
export default config
