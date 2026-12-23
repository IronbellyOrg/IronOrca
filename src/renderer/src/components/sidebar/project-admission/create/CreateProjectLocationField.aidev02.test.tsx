// aidev02 fork test (kept behavior: defaults-and-floating-workspace)
// @vitest-environment happy-dom

import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TooltipProvider } from '@/components/ui/tooltip'

vi.mock(import('@/i18n/i18n'), async (importOriginal) => ({
  ...(await importOriginal()),
  translate: (_key: string, fallback: string) => fallback
}))

import { CreateProjectLocationField } from './CreateProjectLocationField'

afterEach(cleanup)

describe('aidev02 CreateProjectLocationField manual entry', () => {
  it('suggests /home/coder/workspaces as the example location for a typed host path', () => {
    render(
      <TooltipProvider>
        <CreateProjectLocationField
          createParent=""
          attempted={false}
          isCreating={false}
          manualParentEntry
          runtimeEnvironmentId="env-1"
          onParentChange={vi.fn()}
          onPickParent={vi.fn()}
          onBrowseServer={vi.fn()}
        />
      </TooltipProvider>
    )
    expect(screen.getByPlaceholderText('/home/coder/workspaces')).toBeInTheDocument()
  })
})
