import * as React from 'react'
import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from '@react-email/components'
import { main, container, headerBar, brandTitle, goldLine, body, h1, p, footer, ctaButton } from './styles'

interface Props {
  userName: string
  dashboardUrl: string
}

/** J+7 post-résiliation — rappel simple, PAS de nouvelle offre (RETENTION-BRIEF.md §2). */
export function RetentionFollowupJ7Email({ userName, dashboardUrl }: Props) {
  return (
    <Html lang="fr">
      <Head />
      <Preview>Ton accès JurisPurama reste actif jusqu&apos;à la fin de la période</Preview>
      <Body style={main}>
        <Container style={container}>
          <Section style={headerBar}>
            <Heading as="h1" style={brandTitle}>
              ⚖ JurisPurama
            </Heading>
            <Hr style={goldLine} />
          </Section>
          <Section style={body}>
            <Heading as="h2" style={h1}>
              On voulait juste confirmer, {userName}
            </Heading>
            <Text style={p}>
              Ta résiliation est bien prise en compte. Ton accès premium reste actif jusqu&apos;à la
              fin de ta période en cours — rien ne change d&apos;ici là.
            </Text>
            <Text style={p}>
              Si tu changes d&apos;avis, tu peux réactiver ton abonnement à tout moment depuis ton
              espace.
            </Text>
            <Link href={dashboardUrl} style={ctaButton}>
              Voir mon espace
            </Link>
          </Section>
          <Section style={footer}>
            <Text style={{ margin: 0 }}>
              Pour ne plus recevoir ces rappels, désabonne-toi dans ton espace.
            </Text>
          </Section>
        </Container>
      </Body>
    </Html>
  )
}
