// @vitest-environment happy-dom

import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock(import('@/i18n/i18n'), async (importOriginal) => ({
  ...(await importOriginal()),
  translate: (_key: string, fallback: string) => fallback
}))

import { HeroPaired } from './MobileHeroPairedDevices'

afterEach(cleanup)

describe('HeroPaired', () => {
  it('labels an unconnected grant as pending and exposes its revoke action', async () => {
    const onRevoke = vi.fn()
    render(
      <HeroPaired
        devices={[{ deviceId: 'pending', name: 'Pending phone', pairedAt: 1, lastSeenAt: 0 }]}
        onPairAnother={vi.fn()}
        onRevoke={onRevoke}
        revokingDeviceIds={[]}
      />
    )
    expect(
      screen.getByText(`Pending — not connected ${new Date(1).toLocaleDateString()}`)
    ).toBeInTheDocument()
    expect(screen.getByRole('heading')).toHaveTextContent('Manage mobile pairings.')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Revoke {{value0}}' }))
    expect(onRevoke).toHaveBeenCalledWith('pending')
  })
})
