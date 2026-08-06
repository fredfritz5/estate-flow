import { Clock3, Eye, LineChart } from 'lucide-react'
import { useStaggerReveal } from '../../utils/motion'

const reasons = [
  {
    icon: Clock3,
    title: 'Save time',
    desc: 'Automate the repetitive parts of rental operations (reminders, balance tracking, and payout math) so your team spends less time on manual busywork.',
  },
  {
    icon: LineChart,
    title: 'Collect faster',
    desc: 'Automated SMS reminders reach tenants before and after the due date, on a schedule you control, without anyone chasing manually.',
  },
  {
    icon: Eye,
    title: 'Complete visibility',
    desc: 'Every property, tenant, payment, and maintenance request is visible from one workspace, and deletion is restricted to Super Administrators only.',
  },
]

export function BenefitsSection() {
  const gridRef = useStaggerReveal<HTMLDivElement>('[data-benefit-card]', { trigger: 'scroll', y: 24, stagger: 0.08 })

  return (
    <section className="py-28" id="benefits">
      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--emerald-brand)]">
            Why RazzoProperty
          </span>
          <h2 className="mt-4 text-4xl font-medium leading-[1.05] md:text-5xl">
            Built for property businesses that <span className="text-gradient-brand italic">take operations seriously.</span>
          </h2>
        </div>

        <div className="mt-14 grid gap-6 md:grid-cols-3" ref={gridRef}>
          {reasons.map(({ icon: Icon, title, desc }) => (
            <div className="surface-card rounded-2xl p-8 transition-shadow hover:shadow-elev" data-benefit-card key={title}>
              <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-gradient shadow-glow">
                <Icon className="h-6 w-6 text-white" />
              </div>
              <h3 className="mt-6 text-2xl font-semibold">{title}</h3>
              <p className="mt-3 leading-relaxed text-ink-soft">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
