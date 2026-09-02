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
  /** isJ30SameOfferWindow(offerUsedAt) — true seulement si l'offre -50% n'a JAMAIS été utilisée */
  offerAvailable: boolean
}

/**
 * J+30 post-résiliation (RETENTION-BRIEF.md §2 dernière ligne) : même compteur que le flow
 * in-app — si l'offre -50% a déjà été utilisée un jour, JAMAIS un 2e -50% ici, on propose
 * uniquement le Gratuit ou l'annuel -30%.
 */
export function RetentionFollowupJ30Email({ userName, dashboardUrl, offerAvailable }: Props) {
  return (
    <Html lang="fr">
      <Head />
      <Preview>
        {offerAvailable
          ? `${userName}, -50% pendant 3 mois si tu reviens`
          : `${userName}, reviens quand tu veux sur JurisPurama`}
      </Preview>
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
              Ça fait 30 jours, {userName}
            </Heading>
            {offerAvailable ? (
              <>
                <Text style={p}>
                  Si tu reviens maintenant, on te fait -50% pendant 3 mois — offre valable une
                  seule fois, à saisir quand tu veux.
                </Text>
                <Link href={`${dashboardUrl}?retention=discount50`} style={ctaButton}>
                  Profiter de -50%
                </Link>
              </>
            ) : (
              <>
                <Text style={p}>
                  Tu peux reprendre un abonnement Essentiel quand tu veux, ou repasser au plan
                  annuel (-30%) si tu reviens durablement.
                </Text>
                <Link href={dashboardUrl} style={ctaButton}>
                  Revoir les plans
                </Link>
              </>
            )}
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
