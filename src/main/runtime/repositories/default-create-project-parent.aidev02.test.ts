// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
import { join } from 'node:path'
import type * as NodeOs from 'node:os'
import { describe, expect, it, vi } from 'vitest'

const hoisted = vi.hoisted(() => ({ fakeHome: '/home/alice' }))

vi.mock('node:os', async (importOriginal) => ({
  ...(await importOriginal<typeof NodeOs>()),
  homedir: () => hoisted.fakeHome
}))

import { getDefaultWorkspaceDir } from '../../../shared/orca-profiles/constants'
import { LOCAL_EXECUTION_HOST_ID } from '../../../shared/execution-host/execution-host'
import {
  getDefaultCreateProjectParent,
  getRuntimeHostCreateProjectParent
} from './default-create-project-parent'

const localProjects = () => join(hoisted.fakeHome, 'orca', 'projects')
const hostWorkspaces = () => join(hoisted.fakeHome, 'workspaces')

describe('aidev02 Create project parent on this host', () => {
  it('local desktop keeps ~/orca/projects for the seeded Workspace Directory', () => {
    const settings = { workspaceDir: getDefaultWorkspaceDir(hoisted.fakeHome) }
    expect(getDefaultCreateProjectParent(settings)).toBe(localProjects())
  })

  it('ignores a seeded default with a Windows home and its backslash separators', () => {
    hoisted.fakeHome = 'C:\\Users\\alice'
    try {
      const settings = { workspaceDir: getDefaultWorkspaceDir(hoisted.fakeHome) }
      expect(getDefaultCreateProjectParent(settings)).toBe(localProjects())
    } finally {
      hoisted.fakeHome = '/home/alice'
    }
  })

  it('ignores an empty and a repo-relative Workspace Directory, which name no folder', () => {
    expect(getDefaultCreateProjectParent({ workspaceDir: '' })).toBe(localProjects())
    const relative = { workspaceDir: '.orca/worktrees' }
    expect(getDefaultCreateProjectParent(relative)).toBe(localProjects())
    expect(getDefaultCreateProjectParent({})).toBe(localProjects())
  })

  it('returns a user-set absolute Workspace Directory as is', () => {
    expect(getDefaultCreateProjectParent({ workspaceDir: '/srv/code' })).toBe('/srv/code')
  })

  it('prefers the host override, but ignores an override equal to the seeded default', () => {
    const overridden = {
      workspaceDir: '/srv/code',
      hostSettingOverrides: { [LOCAL_EXECUTION_HOST_ID]: { defaultWorktreeLocation: '/srv/other' } }
    }
    expect(getDefaultCreateProjectParent(overridden)).toBe('/srv/other')
    const seededOverride = {
      workspaceDir: '/srv/code',
      hostSettingOverrides: {
        [LOCAL_EXECUTION_HOST_ID]: {
          defaultWorktreeLocation: getDefaultWorkspaceDir(hoisted.fakeHome)
        }
      }
    }
    expect(getDefaultCreateProjectParent(seededOverride)).toBe(localProjects())
  })

  it('suggests <home>/workspaces to a paired client for an untouched Workspace Directory', () => {
    const seeded = { workspaceDir: getDefaultWorkspaceDir(hoisted.fakeHome) }
    expect(getRuntimeHostCreateProjectParent(seeded)).toBe(hostWorkspaces())
    expect(getRuntimeHostCreateProjectParent({ workspaceDir: '' })).toBe(hostWorkspaces())
    expect(getRuntimeHostCreateProjectParent({ workspaceDir: '.orca/worktrees' })).toBe(
      hostWorkspaces()
    )
  })

  it('returns a user-set absolute directory to a paired client as is', () => {
    expect(getRuntimeHostCreateProjectParent({ workspaceDir: '/srv/code' })).toBe('/srv/code')
  })
})
