// aidev02 fork test (kept behavior: mobile-pairing)
// @vitest-environment happy-dom

import '@testing-library/jest-dom/vitest'

import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Fill {{value0}} the way the catalog does, so the label shows which device it revokes.
vi.mock(import('@/i18n/i18n'), async (importOriginal) => ({
  ...(await importOriginal()),
  translate: (_key: string, fallback: string, options?: Record<string, unknown>) =>
    fallback.replace('{{value0}}', String(options?.value0 ?? ''))
}))

import { MobilePairedDevicesSection } from './MobilePairedDevicesSection'

afterEach(cleanup)

describe('aidev02 MobilePairedDevicesSection revoke button', () => {
  const devices = [
    { deviceId: 'pixel', name: 'Pixel 8', pairedAt: 1, lastSeenAt: 2 },
    { deviceId: 'pending', name: 'Pending phone', pairedAt: 1, lastSeenAt: 0 }
  ]

  it('names the device in the accessible label of each revoke button', () => {
    render(<MobilePairedDevicesSection devices={devices} hasQrCode onRevokeDevice={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'Revoke Pixel 8' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Revoke Pending phone' })).toBeInTheDocument()
  })

  it('revokes the device whose labelled button was clicked', async () => {
    const onRevoke = vi.fn()
    render(<MobilePairedDevicesSection devices={devices} hasQrCode onRevokeDevice={onRevoke} />)
    await userEvent.setup().click(screen.getByRole('button', { name: 'Revoke Pending phone' }))
    expect(onRevoke).toHaveBeenCalledExactlyOnceWith('pending')
  })
})
