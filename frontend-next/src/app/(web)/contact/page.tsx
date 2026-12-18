import type { Metadata } from 'next'
import Link from 'next/link'

import { EmailHero, SecondaryLinks } from '@/components/web/contact/contact-hero'
import '@/styles/web/pages/contact.css'

export const metadata: Metadata = {
  title: 'Contact',
  description: 'Contact HuntLane for general questions, bugs, or help with your data.',
}

export default function ContactPage() {
  const email = process.env['SUPPORT_EMAIL']?.trim()

  return (
    <main className="subpage contact-page">
      <div className="wrap">
        <div className="contact-stack">
          <span className="eyebrow contact-kicker">Contact</span>

          <h1 className="contact-statement">
            {email ? <>Say it to a person, <em>not a form.</em></> : 'Contact HuntLane'}
          </h1>

          {email ? (
            <>
              <EmailHero email={email} />
              <p className="contact-micro">usually replies within a couple of days</p>
              <SecondaryLinks email={email} />
            </>
          ) : (
            <div className="contact-secondary">
              <Link href="/faq">Read the FAQ</Link>
            </div>
          )}
        </div>
      </div>
    </main>
  )
}
