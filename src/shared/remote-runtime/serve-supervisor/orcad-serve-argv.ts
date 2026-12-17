/** Share the CLI’s exact Electron --serve-* and plain orcad argv with runtime tests; flags previously vanished at this boundary (#30120). */
export type ServeOrcaAppArgs = {
  json?: boolean
  port?: string | null
<<<<<<< HEAD:src/shared/orcad-serve-argv.ts
  /** Literal IP the listener stays pinned to (aidev02 loopback-bind); omitted keeps each host's default. */
  bindHost?: string
=======
  bind?: string | null
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/shared/remote-runtime/serve-supervisor/orcad-serve-argv.ts
  pairingAddress?: string | null
  noPairing?: boolean
  mobilePairing?: boolean
  grantDesktopControl?: boolean
  allowPublic?: boolean
  refusePublic?: boolean
  recipeJson?: boolean
  projectRoot?: string | null
  /** Starts Electron serve despite a remembered macOS startup abort in this environment. */
  force?: boolean
  /** Restart the server under a service manager instead of exiting with it; never inferred. */
  supervise?: boolean
}

/** Serialize optional serve flags for either the CLI or Electron's internal argv form. */
export function serveOptionArgs(args: ServeOrcaAppArgs, prefix: '--' | '--serve-'): string[] {
  return [
    ...(args.json ? [`${prefix}json`] : []),
    ...(args.port ? [`${prefix}port`, args.port] : []),
<<<<<<< HEAD:src/shared/orcad-serve-argv.ts
    ...(args.bindHost !== undefined ? [`${prefix}bind`, args.bindHost] : []),
=======
    ...(args.bind ? [`${prefix}bind`, args.bind] : []),
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/shared/remote-runtime/serve-supervisor/orcad-serve-argv.ts
    ...(args.pairingAddress ? [`${prefix}pairing-address`, args.pairingAddress] : []),
    ...(args.noPairing ? [`${prefix}no-pairing`] : []),
    ...(args.mobilePairing ? [`${prefix}mobile-pairing`] : []),
    ...(args.grantDesktopControl ? [`${prefix}grant-desktop-control`] : []),
    ...(args.allowPublic ? [`${prefix}allow-public`] : []),
    ...(args.refusePublic ? [`${prefix}refuse-public`] : []),
    ...(args.recipeJson && args.projectRoot
      ? [`${prefix}recipe-json`, `${prefix}project-root`, args.projectRoot]
      : [])
  ]
}

/** `bindHost` exists for tests, which must not listen on every interface. */
export function orcadServeArgs(
  args: ServeOrcaAppArgs,
  webClientRoot?: string,
  bindHost = '0.0.0.0'
): string[] {
  const { bind, ...options } = args
  return [
<<<<<<< HEAD:src/shared/orcad-serve-argv.ts
    // Why: a caller-pinned bind (serveOptionArgs) must replace, not duplicate, orcad's default.
    ...(args.bindHost === undefined ? ['--bind', bindHost] : []),
    ...serveOptionArgs(args, '--'),
=======
    '--bind',
    bind ?? bindHost,
    ...serveOptionArgs(options, '--'),
>>>>>>> 04199b8e70d892a770493eef5b8f66d05bfaa590:src/shared/remote-runtime/serve-supervisor/orcad-serve-argv.ts
    ...(webClientRoot ? ['--web-client-root', webClientRoot] : [])
  ]
}
