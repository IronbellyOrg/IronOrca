import type { RpcContext } from '../../core'
import {
  isFloatingTerminalSelector,
  resolveFloatingLaunchCwd
} from '../../../files/server-browse/runtime-server-environment-commands'

type Runtime = RpcContext['runtime']

/**
 * aidev02: runtime.createTerminal, except that the floating terminal starts in the server's floating
 * directory. It sits here, not in terminal-lifecycle-methods.ts, so that upstream's file stays under
 * the 300-line limit and a merge never touches the fork's lines.
 *
 * Why only the floating sentinel: it has no worktree root to anchor a relative cwd, and it is the one
 * scope whose launch path is the server's floating directory. Any other selector keeps its own root;
 * an unreadable or missing directory keeps that default.
 */
export async function createTerminalInFloatingCwd(
  runtime: Runtime,
  selector: string | undefined,
  requestedCwd: string | undefined,
  options: Parameters<Runtime['createTerminal']>[1]
): ReturnType<Runtime['createTerminal']> {
  const floatingCwd = isFloatingTerminalSelector(selector)
    ? await resolveFloatingLaunchCwd(requestedCwd)
    : undefined
  return runtime.createTerminal(selector, {
    ...options,
    ...(floatingCwd ? { cwd: floatingCwd } : {})
  })
}
