// No unused-default-rpc-methods fixture: these cases compose the real Electron runtime, which
// installs the default RPC manifest.
import type * as BundledWebClientRootModule from '../../../../shared/web-client/bundled-web-client-root'
import type * as UserDataPathModule from '../../../persistence/loading-store/user-data-path'
import type * as WorktreeListingModule from '../../../git/worktrees/catalog/worktree-listing'
import type * as WorktreeScanCacheModule from '../../../git/worktrees/catalog/worktree-scan-cache'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { OrcaRuntimeService } from '../../orca-runtime'
import type { OrcaRuntimeRpcServer } from './runtime-rpc'
import { WebSocketTransport } from '../transports/websocket/ws-transport'
import { installRuntimeRpc } from '../../../startup/runtime-startup/main-process-runtime-launch'
import { getServeOptions } from '../../../startup/serve-launch/serve-options'
import { normalizeServeModeArgv } from '../../../startup/serve-launch/serve-mode-argv'

const composition = vi.hoisted(() => ({
  userDataPath: '',
  webClientRoot: '/fixture/out/web',
  worktrees: [
    {
      path: '/tmp/worktree-a',
      head: 'abc',
      branch: 'feature/foo',
      isBare: false,
      isMainWorktree: false
    }
  ]
}))
// Exercise the actual Electron constructor composition with real RPC/lifecycle/transport;
// only unrelated desktop startup services and Electron filesystem locations are replaced.
// installRuntimeRpc reads app.getAppPath() for the web client root and app.isPackaged for the dev port.
vi.mock('electron', () => ({
  app: {
    getPath: () => composition.userDataPath,
    getAppPath: () => '/fixture/app',
    isPackaged: true
  }
}))
vi.mock('@electron-toolkit/utils', () => ({ is: { dev: false } }))
vi.mock('../../../persistence/loading-store/user-data-path', async (importOriginal) => ({
  ...(await importOriginal<typeof UserDataPathModule>()),
  getCanonicalUserDataPath: () => composition.userDataPath,
  migrateMobilePairingDataToCanonicalUserDataPath: vi.fn()
}))
vi.mock('../../../../shared/web-client/bundled-web-client-root', async (importOriginal) => ({
  ...(await importOriginal<typeof BundledWebClientRootModule>()),
  findBundledWebClientRoot: () => composition.webClientRoot
}))
vi.mock('../../../ipc/register-lazy-mobile-handlers', () => ({
  registerLazyMobileHandlers: vi.fn()
}))
vi.mock('../../../startup/main-process-state', () => ({
  mainProcessState: { core: { runtimeRpc: null }, mainWindow: null }
}))
vi.mock('../../../orca-profiles/profile-storage-paths', () => ({
  getProfileUserDataPath: () => composition.userDataPath
}))
vi.mock('../../../startup/cloud-startup/main-process-relay-startup', () => ({}))
vi.mock('../../../startup/cloud-startup/cloud-session-shutdown-flush', () => ({}))
vi.mock('../../../startup/cloud-startup/main-process-push-startup', () => ({}))
vi.mock('../../../startup/cloud-startup/main-process-connector-startup', () => ({}))
vi.mock('../../../startup/pty-startup/main-process-pty-startup', () => ({}))
vi.mock('../../../startup/agent-accounts/agent-launch-record-warmup', () => ({}))
vi.mock('../../../startup/runtime-startup/chat-journal-startup', () => ({}))
vi.mock('../../../ipc/notifications/startup-notification-registration', () => ({}))

vi.mock('../../../git/worktrees/catalog/worktree-scan-cache', async (importOriginal) => ({
  ...(await importOriginal<typeof WorktreeScanCacheModule>()),
  listWorktrees: vi.fn().mockResolvedValue(composition.worktrees)
}))
vi.mock('../../../git/worktrees/catalog/worktree-listing', async (importOriginal) => ({
  ...(await importOriginal<typeof WorktreeListingModule>()),
  listWorktreesStrict: vi.fn().mockResolvedValue(composition.worktrees)
}))

describe('Electron serve composition keeps a pinned bind on loopback (aidev02 loopback-bind)', () => {
  const wsTransportOf = (server: OrcaRuntimeRpcServer): WebSocketTransport | undefined =>
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: reads the private transport list only to find the WebSocket transport; the guard below narrows it.
    (server['activeTransports'] as unknown[]).find(
      (transport): transport is WebSocketTransport => transport instanceof WebSocketTransport
    )

  it.each([
    ['serve', '--bind', '127.0.0.1'],
    ['serve', '--bind=127.0.0.1'],
    ['--serve', '--serve-bind', '127.0.0.1'],
    ['--serve', '--serve-bind=127.0.0.1']
  ])('composes Electron argv %j into lifecycle-safe loopback', async (...entryArgs) => {
    composition.userDataPath = mkdtempSync(join(tmpdir(), 'orca-electron-bind-'))
    vi.stubEnv('ORCA_E2E_USER_DATA_DIR', '')
    vi.stubEnv('AIDEV_ORCA_NATIVE_ENDPOINT_FILE', '/home/owner/.aidev-orca-tailnet/endpoint.json')
    const options = getServeOptions(
      normalizeServeModeArgv([
        'app',
        ...entryArgs,
        '--port=0',
        '--pairing-address=https://owner.example.test/apps/orca/'
      ])
    )
    let server = installRuntimeRpc(new OrcaRuntimeService(), options)
    try {
      expect(server['webClientRoot']).toBe(composition.webClientRoot)
      expect(server['browserMobilePairingAddress']).toBe(options.pairingAddress)
      expect(server['nativeMobilePairingFile']).toBe(
        '/home/owner/.aidev-orca-tailnet/endpoint.json'
      )
      expect(server['exposeNetworkByDefault']).toBe(true)
      await server.start()
      expect(wsTransportOf(server)?.resolvedHost).toBe('127.0.0.1')
      const offer = server.createPairingOffer({ address: options.pairingAddress, scope: 'runtime' })
      expect(offer.available).toBe(true)
      if (!offer.available) {
        throw new Error('Expected a synthetic pairing offer')
      }
      expect(offer.endpoint).toBe('wss://owner.example.test/apps/orca/')
      expect(wsTransportOf(server)?.resolvedHost).toBe('127.0.0.1')
      server.getDeviceRegistry()!.updateLastSeen(offer.deviceId)
      // Upstream's pinned server no longer throws here; it returns and leaves the listener alone.
      await expect(server.ensureNetworkExposure()).resolves.toBeUndefined()
      expect(wsTransportOf(server)?.resolvedHost).toBe('127.0.0.1')
      await server.stop()
      server = installRuntimeRpc(new OrcaRuntimeService(), options)
      await server.start()
      expect(
        server
          .getDeviceRegistry()!
          .listDevices()
          .some((device) => device.lastSeenAt > 0)
      ).toBe(true)
      expect(wsTransportOf(server)?.resolvedHost).toBe('127.0.0.1')
      await expect(server.ensureNetworkExposure()).resolves.toBeUndefined()
      expect(wsTransportOf(server)?.resolvedHost).toBe('127.0.0.1')
    } finally {
      await server.stop()
      vi.unstubAllEnvs()
      rmSync(composition.userDataPath, { recursive: true, force: true })
    }
  })

  it('leaves unpinned Electron serve and desktop composition unchanged', async () => {
    composition.userDataPath = mkdtempSync(join(tmpdir(), 'orca-electron-unpinned-'))
    vi.stubEnv('ORCA_E2E_USER_DATA_DIR', '')
    const options = getServeOptions(['app', '--serve', '--serve-port=0'])
    const server = installRuntimeRpc(new OrcaRuntimeService(), options)
    try {
      expect(server['pinnedBindHost']).toBeNull()
      expect(server['webClientRoot']).toBe(composition.webClientRoot)
      await server.start()
      expect(wsTransportOf(server)?.resolvedHost).toBe('0.0.0.0')
      const desktop = installRuntimeRpc(new OrcaRuntimeService(), null)
      expect(desktop['pinnedBindHost']).toBeNull()
      expect(desktop['exposeNetworkByDefault']).toBe(false)
    } finally {
      await server.stop()
      vi.unstubAllEnvs()
      rmSync(composition.userDataPath, { recursive: true, force: true })
    }
  })
})
