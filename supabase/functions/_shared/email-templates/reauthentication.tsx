/// <reference types="npm:@types/react@18.3.1" />

import * as React from 'npm:react@18.3.1'

import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Preview,
  Section,
  Text,
} from 'npm:@react-email/components@0.0.22'

interface ReauthenticationEmailProps {
  token: string
}

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <Html lang="en" dir="ltr">
    <Head />
    <Preview>Your Annapoorna Mithai HRMS verification code</Preview>
    <Body style={main}>
      <Container style={container}>
        <Section style={brandBar}>
          <Text style={brandMark}>APM</Text>
          <Text style={brandName}>Annapoorna Mithai · HRMS</Text>
        </Section>
        <Section style={card}>
          <Heading style={h1}>Confirm it's you</Heading>
          <Text style={text}>
            Use the code below to confirm your identity on the Annapoorna
            Mithai HR portal:
          </Text>
          <Text style={codeStyle}>{token}</Text>
          <Text style={muted}>
            This code will expire shortly. If you didn't request it, you can
            safely ignore this email.
          </Text>
        </Section>
        <Hr style={hr} />
        <Text style={footer}>Annapoorna Mithai · HR portal</Text>
      </Container>
    </Body>
  </Html>
)

export default ReauthenticationEmail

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
const card = { backgroundColor: PAPER, border: `1px solid ${GOLD}33`, borderRadius: '10px', padding: '28px 28px 24px', textAlign: 'center' as const }
const h1 = { fontSize: '22px', fontWeight: 700 as const, color: INK, margin: '0 0 16px' }
const text = { fontSize: '15px', color: INK, lineHeight: '1.6', margin: '0 0 18px' }
const codeStyle = {
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
  fontSize: '28px',
  fontWeight: 700 as const,
  letterSpacing: '6px',
  color: PRIMARY,
  backgroundColor: '#ffffff',
  border: `1px solid ${GOLD}66`,
  borderRadius: '8px',
  padding: '14px 18px',
  margin: '0 auto 22px',
  display: 'inline-block',
}
const muted = { fontSize: '13px', color: MUTED, lineHeight: '1.5', margin: '0' }
const hr = { borderColor: '#EEE7DC', margin: '28px 0 16px' }
const footer = { fontSize: '12px', color: MUTED, textAlign: 'center' as const, margin: 0 }
