import { translate } from '@/i18n/i18n'
import { encodePairingQrDataUrl } from '@/lib/remote-pairing/pairing-qr-data-url'
import type { PreloadApi } from '../../../../../preload/api-types'
<<<<<<< HEAD
import type { MobileApi } from '../../../../../preload/api/mobile/mobile-api'
import { callRuntimeEnvelope } from '../../runtime/client/web-runtime-calls'
import { noopUnsubscribe } from '../web-storage'

// Only fixed messages cross into UI errors: transport exceptions can contain URLs/tokens.
async function mobileCall<T>(method: string, params?: unknown): Promise<T> {
  let response
  try {
    response = await callRuntimeEnvelope<T>(method, params)
  } catch {
    throw Object.assign(new Error('Reconnect to the Orca runtime and try again.'), {
      code: 'runtime_unavailable'
    })
  }
  if (!response.ok) {
    const messages: Record<string, string> = {
      unauthorized: 'Runtime authorization expired. Reconnect before pairing.',
      forbidden: 'Mobile pairing management requires runtime access.',
      method_not_found: 'This runtime does not support browser mobile pairing. Update the runtime.',
      unknown_method: 'This runtime does not support browser mobile pairing. Update the runtime.',
      owner_route_unavailable: 'A secure owner route is not configured for mobile pairing.',
      native_route_unavailable:
        'The native tailnet route is unavailable. Ordinary browser access is unchanged.',
      unsupported_connection_mode: 'Choose LAN to pair through the configured route.',
      invalid_advertised_endpoint:
        'Use only the configured route, without credentials, query parameters or fragments.',
      invalid_params: 'Invalid mobile pairing request.',
      relay_pending_conflict: 'Revoke the pending Relay pairing before generating a new code.',
      pairing_request_superseded: 'The code was replaced or revoked. Generate a new code.',
      device_registry_unavailable: 'The pairing registry is unavailable.'
    }
    const code = Object.hasOwn(messages, response.error.code)
      ? response.error.code
      : 'runtime_unavailable'
    throw Object.assign(
      new Error(messages[code] ?? 'Mobile pairing is unavailable. Reconnect and retry.'),
      { code }
    )
  }
  return response.result
=======
import {
  PAIRED_DESKTOP_CREATE_MOBILE_OFFER_METHOD,
  PAIRED_DESKTOP_LIST_MOBILE_METHOD,
  PAIRED_DESKTOP_REVOKE_MOBILE_METHOD,
  type PairedDesktopListMobileResult,
  type PairedDesktopMobileOfferResult,
  type PairedDesktopRevokeMobileResult
} from '../../../../../shared/remote-runtime/pairing/paired-desktop-mobile-offer-contract'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { noopUnsubscribe } from '../web-storage'

type MobileApi = PreloadApi['mobile']

// The server refuses a session-only or relayed browser key; its own CLI can still pair a phone.
function isRefusedBrowser(error: unknown): boolean {
  return error instanceof Error && error.message.includes('runtime_device_required')
}

const getPairingQR: MobileApi['getPairingQR'] = async (args) => {
  let offer: PairedDesktopMobileOfferResult
  try {
    // The server advertises the address it listens on; a browser cannot pick another.
    offer = await callRuntimeResult<PairedDesktopMobileOfferResult>(
      PAIRED_DESKTOP_CREATE_MOBILE_OFFER_METHOD,
      {
        connectionMode: args?.connectionMode ?? 'local-only',
        ...(args?.rotate ? { rotate: true } : {})
      }
    )
  } catch (error) {
    if (!isRefusedBrowser(error)) {
      throw error
    }
    return {
      available: false,
      reason: 'pair_from_terminal',
      guidance: translate(
        'components.mobile.web.pairFromTerminal',
        'To pair a phone with this server, open a terminal and run `orca pair --mobile`.'
      )
    }
  }
  if (!offer.available) {
    return offer
  }
  const qr = await encodePairingQrDataUrl(offer.pairingUrl)
  return {
    available: true,
    ...qr,
    ...(qr.qrDataUrl === null ? { qrError: 'encoding_failed' as const } : {}),
    pairingUrl: offer.pairingUrl,
    endpoint: null,
    deviceId: offer.deviceId,
    connectionMode: offer.connectionMode,
    expiresAt: offer.offerExpiresAt
  }
}

// Only the phones this browser paired: the server lists a caller's own.
const listDevices: MobileApi['listDevices'] = async () => {
  try {
    const { devices } = await callRuntimeResult<PairedDesktopListMobileResult>(
      PAIRED_DESKTOP_LIST_MOBILE_METHOD
    )
    return { devices: devices.map((device) => ({ ...device, lastSeenAt: device.lastSeenAt ?? 0 })) }
  } catch {
    return { devices: [] }
  }
}

const revokeDevice: MobileApi['revokeDevice'] = async ({ deviceId }) => {
  const { status } = await callRuntimeResult<PairedDesktopRevokeMobileResult>(
    PAIRED_DESKTOP_REVOKE_MOBILE_METHOD,
    { deviceId }
  )
  return status === 'not_found'
    ? { revoked: false, alreadyRevoked: true }
    : { revoked: status === 'revoked' }
>>>>>>> 97a29f12b9681a51373a07b86b1cd1a4dea30b1b
}

export function createWebMobileApi(): Partial<PreloadApi> {
  return {
    mobile: {
      // Browsers cannot discover the host NICs. Offer the server's configured route separately.
      listNetworkInterfaces: () => Promise.resolve({ interfaces: [] }),
<<<<<<< HEAD
      listPairingEndpoints: () => mobileCall('mobile.pairing.endpoints'),
      getPairingQR: async (args) => {
        try {
          return await mobileCall<Awaited<ReturnType<MobileApi['getPairingQR']>>>(
            'mobile.pairing.create',
            args
          )
        } catch (error) {
          // mobileCall throws Errors with a fixed code and message; anything else reads as unavailable.
          const reason =
            error instanceof Error && 'code' in error && typeof error.code === 'string'
              ? error.code
              : 'runtime_unavailable'
          const guidance =
            error instanceof Error ? error.message : 'Reconnect to the Orca runtime and try again.'
          return { available: false, reason, guidance }
        }
      },
=======
      getPairingQR,
>>>>>>> 97a29f12b9681a51373a07b86b1cd1a4dea30b1b
      getWindowsFirewallStatus: () => Promise.resolve({ supported: false }),
      repairWindowsFirewall: () => Promise.resolve({ ok: false, reason: 'unsupported' }),
      openWindowsNetworkSettings: () => Promise.resolve(false),
      getRuntimePairingUrl: () => Promise.resolve({ available: false }),
<<<<<<< HEAD
      listDevices: () => mobileCall('mobile.pairing.list'),
      revokeDevice: (args) => mobileCall('mobile.pairing.revoke', args),
=======
      listDevices,
      revokeDevice,
>>>>>>> 97a29f12b9681a51373a07b86b1cd1a4dea30b1b
      listRuntimeAccessGrants: () => Promise.resolve({ grants: [] }),
      revokeRuntimeAccess: () => Promise.resolve({ revoked: false }),
      getRelayStatus: () => Promise.resolve({ status: 'offline' as const }),
      onRelayStatusChanged: () => noopUnsubscribe,
      onDevicesChanged: () => noopUnsubscribe,
      consumePendingUnpairedDeviceAuthFailure: () => Promise.resolve(false),
      onUnpairedDeviceAuthFailure: () => noopUnsubscribe,
      consumePendingPairingNotifications: () => Promise.resolve([]),
      onPairingNotification: () => noopUnsubscribe
    }
  }
}
