import {
  ArrowRight,
  Building2,
  Home,
  LayoutGrid,
  LogIn,
  MessageSquare,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react'
import { NavLink } from 'react-router-dom'

const features = [
  {
    icon: Wallet,
    title: 'Itemized billing',
    description: 'Rent, water, garbage, and security billed as separate charges, not lumped into one confusing number.',
    wide: true,
  },
  {
    icon: MessageSquare,
    title: 'Automated SMS reminders',
    description: "Tenants get nudged automatically as a due date approaches, and again if they miss it — nobody has to remember to chase anyone.",
  },
  {
    icon: LayoutGrid,
    title: 'Property → unit → tenant',
    description: 'Drill straight from a property down to the exact unit and tenant behind any balance.',
  },
  {
    icon: Users,
    title: 'Owner payout transparency',
    description: "See exactly what an owner nets after management fees and expenses — not just what a tenant paid.",
  },
  {
    icon: ShieldCheck,
    title: 'Role-based access',
    description: 'Property managers, accountants, sales agents, and tenants each see only what they should.',
  },
]

const steps = [
  {
    number: '01',
    title: 'Create your organization',
    description: "Sign up and you're immediately the administrator of your own fully isolated workspace.",
  },
  {
    number: '02',
    title: 'Add properties, units, and tenants',
    description: 'Set your portfolio up the way it actually works — by property, then unit, then tenant.',
  },
  {
    number: '03',
    title: 'Everything gets tracked automatically',
    description: 'Every charge is itemized, every reminder fires on schedule, every payment updates the balance.',
  },
]

const entryChoices = [
  {
    to: '/signup',
    icon: Building2,
    label: 'Create an organization',
    description: 'Set up your own rental portfolio workspace and become its administrator.',
  },
  {
    to: '/login',
    icon: LogIn,
    label: 'Log in to an organization',
    description: 'Sign in with your workspace, email, and password.',
  },
  {
    to: '/platform-login',
    icon: ShieldCheck,
    label: 'Razzo staff',
    description: 'For Razzo platform operators only.',
  },
]

export function WelcomePage() {
  return (
    <main className="landing-page">
      <header className="landing-nav">
        <div className="brand">
          <div className="brand-mark">
            <Home size={20} />
          </div>
          <strong>EstateFlow</strong>
        </div>
        <nav className="landing-nav-links">
          <a href="#features">Features</a>
          <a href="#how-it-works">How it works</a>
        </nav>
        <NavLink className="primary-button landing-nav-cta" to="/signup">
          Get started
        </NavLink>
      </header>

      <section className="landing-hero">
        <div className="landing-hero-copy">
          <p className="eyebrow">Rental management, done properly</p>
          <h1>Rent, water, garbage, and security — billed separately, chased automatically.</h1>
          <p className="landing-hero-lede">
            EstateFlow itemizes every charge, reminds tenants automatically over SMS, and draws a clear
            line between what a tenant pays and what an owner actually receives — all in one place.
          </p>
          <div className="landing-hero-actions">
            <NavLink className="primary-button" to="/signup">
              <Building2 size={18} /> Create your organization
            </NavLink>
            <NavLink className="secondary-action" to="/login">
              <LogIn size={18} /> Log in
            </NavLink>
          </div>
        </div>
        <div className="landing-hero-visual" aria-hidden="true">
          <div className="landing-hero-card landing-hero-card-primary">
            <span>Rent collected</span>
            <strong>KES 165,000</strong>
            <small>of KES 165,000 billed &middot; 100%</small>
          </div>
          <div className="landing-hero-card landing-hero-card-secondary">
            <span>Water</span>
            <strong>KES 1,500</strong>
            <small>Reminder sent 3 days before due</small>
          </div>
          <div className="landing-hero-card landing-hero-card-tertiary">
            <span>Owner payout</span>
            <strong>KES 152,500</strong>
            <small>After management fee &amp; expenses</small>
          </div>
        </div>
      </section>

      <section className="landing-problem">
        <p>
          Most rental owners are stuck chasing payments from memory, with rent, water, and garbage tangled
          into one number and no clear record of who&apos;s actually behind. EstateFlow exists to fix exactly that.
        </p>
      </section>

      <section className="landing-features" id="features">
        <div className="landing-section-heading">
          <p className="eyebrow">What&apos;s actually built</p>
          <h2>Everything a rental operation needs to run itself</h2>
        </div>
        <div className="landing-feature-grid">
          {features.map(({ icon: Icon, title, description, wide }) => (
            <article className={`landing-feature-card ${wide ? 'landing-feature-card-wide' : ''}`} key={title}>
              <span className="landing-feature-icon">
                <Icon size={22} />
              </span>
              <h3>{title}</h3>
              <p>{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-steps" id="how-it-works">
        <div className="landing-section-heading">
          <p className="eyebrow">How it works</p>
          <h2>Three steps to a fully tracked portfolio</h2>
        </div>
        <div className="landing-steps-grid">
          {steps.map(({ number, title, description }, index) => (
            <div className="landing-step" key={number}>
              <span className="landing-step-number">{number}</span>
              <h3>{title}</h3>
              <p>{description}</p>
              {index < steps.length - 1 ? <ArrowRight className="landing-step-arrow" size={20} /> : null}
            </div>
          ))}
        </div>
      </section>

      <section className="landing-cta">
        <div className="landing-section-heading">
          <p className="eyebrow">Get started</p>
          <h2>Choose how you&apos;d like to continue</h2>
        </div>
        <div className="entry-choice-grid landing-entry-grid">
          {entryChoices.map(({ to, icon: Icon, label, description }) => (
            <NavLink className="entry-choice-card" to={to} key={to}>
              <span className="entry-choice-icon">
                <Icon size={20} />
              </span>
              <span>
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
            </NavLink>
          ))}
        </div>
      </section>

      <footer className="landing-footer">
        <div className="brand">
          <div className="brand-mark">
            <Home size={18} />
          </div>
          <strong>EstateFlow</strong>
        </div>
        <p>&copy; {new Date().getFullYear()} EstateFlow. A Razzo platform.</p>
      </footer>
    </main>
  )
}
