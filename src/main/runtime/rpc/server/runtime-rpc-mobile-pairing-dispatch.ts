import type { RpcRequest } from '../core'
import {
  BROWSER_MOBILE_PAIRING_METHODS,
  browserMobilePairingError,
  browserMobilePairingRequest
} from './runtime-rpc-browser-mobile-pairing'
import { RuntimeRpcDeviceDispatch } from './runtime-rpc-device-dispatch'
import type { OrcaRuntimeRpcServerOptions } from './runtime-rpc-pairing-types'

/**
 * aidev02: the browser mobile pairing methods of the web client. Their options, their fail-closed
 * default and their dispatch sit here, between the device dispatch and the WebSocket dispatch, not in
 * runtime-rpc-state.ts and runtime-rpc-websocket-dispatch.ts, so that upstream's files stay under the
 * 300-line limit and a merge never touches the fork's lines.
 */
export class RuntimeRpcMobilePairingDispatch extends RuntimeRpcDeviceDispatch {
  // Operator-configured owner route only; never learned from browser request headers.
  protected readonly browserMobilePairingAddress: string | undefined
  // Private helper receipt, separate from the ordinary Coder pairing address.
  protected readonly nativeMobilePairingFile: string | undefined

  constructor(options: OrcaRuntimeRpcServerOptions) {
    super(options)
    this.browserMobilePairingAddress = options.browserMobilePairingAddress
    this.nativeMobilePairingFile = options.nativeMobilePairingFile
  }

  // The pairing subclass supplies credential operations; dispatch alone fails closed.
  protected async handleBrowserMobilePairingRequest(
    _method: string,
    _params: unknown
  ): Promise<unknown> {
    throw new Error('mobile_pairing_unavailable')
  }

  // The pairing subclass hands itself in: the credential operations are its own.
  protected browserMobilePairingRequestFor(
    server: Parameters<typeof browserMobilePairingRequest>[0],
    method: string,
    params: unknown
  ): Promise<unknown> {
    return browserMobilePairingRequest(
      server,
      this.browserMobilePairingAddress,
      method,
      params,
      this.nativeMobilePairingFile
    )
  }

  /**
   * Answers a browser mobile pairing request and returns true, or returns false for any other method.
   * A request-body token alone is not sufficient for credential management: the socket itself must
   * have proved the runtime identity (`channelProven`: a bound token, or an upstream keyed E2EE session).
   */
  protected async browserMobilePairing(
    request: RpcRequest,
    device: { scope: string },
    reply: (response: string) => void,
    channelProven: unknown
  ): Promise<boolean> {
    if (!BROWSER_MOBILE_PAIRING_METHODS.has(request.method)) {
      return false
    }
    if (device.scope !== 'runtime' || !channelProven) {
      reply(
        JSON.stringify(this.buildError(request.id, 'forbidden', 'Runtime authentication required.'))
      )
      return true
    }
    try {
      const result = await this.handleBrowserMobilePairingRequest(request.method, request.params)
      reply(
        JSON.stringify({
          id: request.id,
          ok: true,
          result,
          _meta: { runtimeId: this.runtime.getRuntimeId() }
        })
      )
    } catch (error) {
      const safe = browserMobilePairingError(error)
      reply(JSON.stringify(this.buildError(request.id, safe.code, safe.message)))
    }
    return true
  }
}
