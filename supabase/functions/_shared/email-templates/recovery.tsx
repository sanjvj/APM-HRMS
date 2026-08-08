/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface RecoveryEmailProps {
  siteName: string
  siteUrl: string
  confirmationUrl: string
}

export const RecoveryEmail = ({
  siteName,
  siteUrl,
  confirmationUrl,
}: RecoveryEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Reset your Annapoorna Mithai HRMS password</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={brandBar}>
          <Text style={brandMark}>APM</Text>
          <Text style={brandName}>Annapoorna Mithai · HRMS</Text>
        </Section>
        <Section style={card}>
          <Heading style={h1}>Reset your password</Heading>
          <Text style={text}>
            We received a request to reset the password for your Annapoorna
            Mithai HR account. Click the button below to choose a new one.
          </Text>
          <Button style={button} href={confirmationUrl}>
            Reset password
          </Button>
          <Text style={muted}>
            This link is valid for 1 hour. If you didn't request a reset, you
            can safely ignore this email — your password will not change.
          </Text>
        </Section>
        <Hr style={hr} />
        <Text style={footer}>
          Annapoorna Mithai · <Link href={siteUrl} style={footerLink}>{siteName}</Link>
        </Text>
      </Container>
    </Body>
  </Html>
)

export default RecoveryEmail

const PRIMARY = '#A51E2E'
const GOLD = '#E0A823'
const INK = '#1F1B1A'
const MUTED = '#6B5E5C'
const PAPER = '#FBF7F2'

const main = { backgroundColor: '#ffffff', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif', padding: '24px 0' }
const container = { maxWidth: '560px', margin: '0 auto', padding: '0 16px' }
const brandBar = { textAlign: 'center' as const, padding: '8px 0 20px' }
const brandMark = { display: 'inline-block', backgroundColor: PRIMARY, color: '#ffffff', fontSize: '14px', fontWeight: 700 as const, letterSpacing: '2px', padding: '6px 12px', borderRadius: '4px', margin: '0 0 8px' }
const brandName = { fontSize: '13px', color: MUTED, letterSpacing: '1px', textTransform: 'uppercase' as const, margin: 0 }
const card = { backgroundColor: PAPER, border: `1px solid ${GOLD}33`, borderRadius: '10px', padding: '28px 28px 24px' }
const h1 = { fontSize: '22px', fontWeight: 700 as const, color: INK, margin: '0 0 16px' }
const text = { fontSize: '15px', color: INK, lineHeight: '1.6', margin: '0 0 22px' }
const button = { backgroundColor: PRIMARY, color: '#ffffff', fontSize: '15px', fontWeight: 600 as const, borderRadius: '6px', padding: '12px 22px', textDecoration: 'none', display: 'inline-block' }
const muted = { fontSize: '13px', color: MUTED, lineHeight: '1.5', margin: '22px 0 0' }
const hr = { borderColor: '#EEE7DC', margin: '28px 0 16px' }
const footer = { fontSize: '12px', color: MUTED, textAlign: 'center' as const, margin: 0 }
const footerLink = { color: MUTED, textDecoration: 'underline' }
