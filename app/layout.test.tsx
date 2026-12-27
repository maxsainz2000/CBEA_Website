import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import RootLayout, { metadata } from './layout'

describe('RootLayout', () => {
  it('exports metadata with default title and title template', () => {
    expect(metadata.title).toEqual({
      default: 'CBEA Budget Transparency Portal',
      template: '%s | CBEA Budget Transparency Portal',
    })
  })

  it('renders children inside the HTML shell with correct lang attribute', () => {
    render(
      <RootLayout>
        <span>Test Child</span>
      </RootLayout>,
      { container: document.documentElement }
    )

    // In JSDOM, React mounts to the document element directly when specified as the container.
    const html = document.documentElement
    const body = document.body

    expect(html.lang).toBe('en')
    expect(body.classList.contains('bg-background')).toBe(true)
    expect(body.classList.contains('text-on-background')).toBe(true)

    // Assert children are rendered inside <body>
    expect(body.textContent).toContain('Test Child')
  })

  it('renders a Skip to main content link as the first child of body', () => {
    render(
      <RootLayout>
        <main id="main-content" tabIndex={-1}>
          Main Content
        </main>
      </RootLayout>,
      { container: document.documentElement }
    )

    const skipLink = screen.getByRole('link', { name: 'Skip to main content' })
    expect(skipLink.getAttribute('href')).toBe('#main-content')
    expect(document.body.firstElementChild).toBe(skipLink)
    expect(skipLink.classList.contains('sr-only')).toBe(true)
    expect(skipLink.classList.contains('focus:not-sr-only')).toBe(true)
    expect(skipLink.classList.contains('skip-link')).toBe(true)
  })
})
