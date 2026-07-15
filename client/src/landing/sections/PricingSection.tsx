import { Check } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useStaggerReveal } from '../../utils/motion'

const tiers = [
  {
    name: 'Starter',
    desc: 'For a single portfolio getting off spreadsheets.',
    features: ['Full platform access', 'Self-serve setup, no waiting', 'Automated SMS reminders', 'Role-based access'],
    cta: { label: 'Create your organization', to: '/signup' },
    popular: false,
  },
  {
    name: 'Growth',
    desc: 'For teams managing multiple properties and roles.',
    features: ['Everything in Starter', 'Multiple staff roles & permissions', 'Owner payout reporting', 'Onboarding support'],
    cta: { label: 'Talk to us', to: '/signup' },
    popular: true,
  },
  {
    name: 'Enterprise',
    desc: 'For larger operators with dedicated needs.',
    features: ['Everything in Growth', 'Dedicated support', 'Custom onboarding', 'Service-level agreement'],
    cta: { label: 'Talk to us', to: '/signup' },
    popular: false,
  },
]

export function PricingSection() {
  const gridRef = useStaggerReveal<HTMLDivElement>('[data-pricing-card]', { trigger: 'scroll', y: 24, stagger: 0.08 })

  return (
    <section className="py-28" id="pricing">
      <div className="mx-auto max-w-7xl px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--emerald-brand)]">
            Pricing
          </span>
          <h2 className="mt-4 text-4xl font-medium leading-[1.05] md:text-5xl">
            Plans that scale with your <span className="text-gradient-brand italic">portfolio.</span>
          </h2>
          <p className="mt-4 text-ink-soft">
            We're onboarding organizations directly right now — talk to us and we'll size a plan to
            your portfolio.
          </p>
        </div>

        <div className="mx-auto mt-14 grid max-w-5xl items-stretch gap-6 md:grid-cols-3" ref={gridRef}>
          {tiers.map((tier) => (
            <div
              className={`relative flex flex-col rounded-2xl p-8 transition-all duration-500 hover:-translate-y-1 ${
                tier.popular ? 'bg-dark-premium text-white shadow-elev ring-1 ring-[color:var(--gold)]/40' : 'surface-card hover:shadow-elev'
              }`}
              data-pricing-card
              key={tier.name}
            >
              {tier.popular ? (
                <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[color:var(--gold)] px-3 py-1 text-[11px] font-semibold uppercase tracking-widest text-[#0F172A]">
                  Most popular
                </span>
              ) : null}

              <div className={`text-sm ${tier.popular ? 'text-white/70' : 'text-ink-soft'}`}>{tier.name}</div>
              <p className={`mt-3 text-sm ${tier.popular ? 'text-white/70' : 'text-ink-soft'}`}>{tier.desc}</p>

              <ul className="mt-8 flex-1 space-y-3">
                {tier.features.map((feature) => (
                  <li className="flex items-start gap-3 text-sm" key={feature}>
                    <Check
                      className={`mt-0.5 h-4 w-4 shrink-0 ${tier.popular ? 'text-[color:var(--gold)]' : 'text-[color:var(--emerald-brand)]'}`}
                    />
                    <span className={tier.popular ? 'text-white/90' : 'text-ink'}>{feature}</span>
                  </li>
                ))}
              </ul>

              <NavLink
                className={`mt-8 inline-flex items-center justify-center gap-2 rounded-full py-3 font-medium transition ${
                  tier.popular ? 'bg-[color:var(--gold)] text-[#0F172A] hover:opacity-90' : 'bg-brand-gradient text-white shadow-glow'
                }`}
                to={tier.cta.to}
              >
                {tier.cta.label}
              </NavLink>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
