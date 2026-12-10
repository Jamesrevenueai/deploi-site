import { Link } from 'react-router-dom'
import { BRAND } from '../lib/brand'
import { env } from '../lib/env'
import { useSeo } from '../hooks/useSeo'
import { CtaButton } from '../components/Button'
import { EarlyAccessForm } from '../components/EarlyAccessForm'
import { PageHero, Section, Steps } from '../components/Page'
import { STORE_LAUNCH } from '../lib/pricing'

/** Self sign-up once the new app is live (VITE_SELF_SERVE_SIGNUP=on); until then, the paid pilot. */
export default function Signup() {
  return env.selfServeSignup ? <SelfServeSignup /> : <PilotSignup />
}

function SelfServeSignup() {
  useSeo({ title: `Sign up — ${BRAND}`, description: 'Create your Deploi account with your email. Store agents are free during launch.' })
  return (
    <div className="page">
      <PageHero eyebrow="Sign up" title="Get started free." lead={`Create your ${BRAND} account with your email: no password, no card. ${STORE_LAUNCH.free ? `During launch the store agents (${STORE_LAUNCH.agents.join(', ')}) are free. ` : ''}Every agent starts with drafts only, and nothing changes in your business until you allow it.`}>
        <a href={`${env.appUrl}/signup`} className="btn btn-primary" data-testid="app-create">Create your account</a>
        <a href={`${env.appUrl}/login`} className="btn btn-ghost" data-testid="app-signin">Sign in to the app</a>
      </PageHero>
      <Section>
        <Steps level={2} steps={[
          { title: 'Enter your email', body: 'We email you a one-time sign-in link. A new address gets a new account.' },
          { title: 'Name your business', body: 'Pick your industry and time zone. Healthcare, legal and financial businesses get Approval Mode for everything.' },
          { title: 'Connect and review', body: 'Connect your tools, see the work Deploi finds, and approve what it drafts.' },
        ]} />
        <p className="muted pt">Already have an account? <a href={`${env.appUrl}/login`}>Sign in</a>. Questions first? <Link to="/contact">Contact us</Link>.</p>
      </Section>
      <Section id="early-access" title="Apply for a paid pilot" lead="For Deploi Office (home services, property managers, leasing agents) we set up a paid pilot with you. Tell us about your business; we reply by email and you approve any charge before it applies." tone="alt">
        <EarlyAccessForm />
      </Section>
    </div>
  )
}

function PilotSignup() {
  useSeo({ title: `Sign up — ${BRAND}`, description: 'Start with a paid pilot, then sign in to the Deploi app.' })
  return (
    <div className="page">
      <PageHero eyebrow="Sign up" title="Start with a pilot." lead="Deploi is offered to a small number of businesses while it is in pilot. Apply, and we set up your account with you.">
        <CtaButton />
        <a href={`${env.appUrl}/login`} className="btn btn-ghost" data-testid="app-signin">Sign in to the app</a>
      </PageHero>
      <Section>
        <Steps level={2} steps={[
          { title: 'Apply', body: 'Tell us about your business and the tools you use.' },
          { title: 'Agree the pilot', body: 'We confirm the plan and price with you before anything is charged.' },
          { title: 'Sign in', body: 'Sign in to the Deploi app, connect your tools and see the work Deploi finds.' },
        ]} />
        <p className="muted pt">Already a pilot customer? <a href={`${env.appUrl}/login`}>Sign in</a>. Questions first? <Link to="/contact">Contact us</Link>.</p>
      </Section>
      <Section id="early-access" title="Apply for a paid pilot" lead="Tell us about your business. We reply by email; you approve any charge before it applies." tone="alt">
        <EarlyAccessForm />
      </Section>
    </div>
  )
}
