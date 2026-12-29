import { execSync } from 'node:child_process'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

function resolveBuildId(command: 'build' | 'serve'): string {
  if (command !== 'build') {
    return 'dev'
  }
  const stamp = new Date()
    .toISOString()
    .replace(/[-:TZ.]/g, '')
    .slice(0, 14)

  const envSha = (process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '')
    .trim()
    .slice(0, 7)

  if (envSha) {
    return `${stamp}-${envSha}`
  }

  try {
    const gitSha = execSync('git rev-parse --short HEAD', {
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim()
    if (gitSha) {
      return `${stamp}-${gitSha}`
    }
  } catch {
    // Fallback to UTC timestamp only if git metadata is unavailable
  }

  return stamp
}

function emitVersionJsonPlugin(buildId: string): Plugin {
  return {
    name: 'emit-version-json',
    apply: 'build',
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ buildId }, null, 2)}\n`,
      })
    },
  }
}

export default defineConfig(({ command }) => {
  const buildId = resolveBuildId(command)
  return {
    plugins: [react(), tailwindcss(), emitVersionJsonPlugin(buildId)],
    define: {
      __APP_BUILD_ID__: JSON.stringify(buildId),
    },
  }
})
