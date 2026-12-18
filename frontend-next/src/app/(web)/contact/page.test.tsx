import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import ContactPage from './page'

describe('ContactPage', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('uses the configured support address for email links', () => {
    vi.stubEnv('SUPPORT_EMAIL', 'support@example.test')
    render(<ContactPage />)
    expect(screen.getByRole('link', { name: 'support@example.test' })).toHaveAttribute(
      'href',
      'mailto:support@example.test',
    )
    expect(screen.getByRole('link', { name: 'Report a bug' })).toHaveAttribute(
      'href',
      'mailto:support@example.test?subject=Bug%20report',
    )
  })

  it('links to the FAQ when an email address is unavailable', () => {
    vi.stubEnv('SUPPORT_EMAIL', '')
    render(<ContactPage />)
    expect(screen.queryByRole('link', { name: 'Report a bug' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Read the FAQ' })).toHaveAttribute('href', '/faq')
  })
})
