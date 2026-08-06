import { useRef, useState } from 'react'
import { gsap, useGSAP, prefersReducedMotion } from '../../utils/motion'
import { DashboardMock } from '../DashboardMock'

function Counter({ end, suffix = '', decimals = 0 }: { end: number; suffix?: string; decimals?: number }) {
  const [value, setValue] = useState(prefersReducedMotion() ? end : 0)
  const ref = useRef<HTMLSpanElement>(null)

  useGSAP(
    () => {
      if (!ref.current || prefersReducedMotion()) return
      const proxy = { n: 0 }
      const tween = gsap.to(proxy, {
        n: end,
        duration: 1.4,
        ease: 'power2.out',
        onUpdate: () => setValue(proxy.n),
        scrollTrigger: { trigger: ref.current, start: 'top 85%', once: true },
      })
      return () => {
        tween.kill()
      }
    },
    { scope: ref, dependencies: [end] },
  )

  return (
    <span ref={ref}>
      {value.toFixed(decimals)}
      {suffix}
    </span>
  )
}

// Every figure below is a real, verifiable fact about the platform (module count, charge
// types, role count, data-isolation guarantee) — not a fabricated customer outcome stat.
const facts = [
  { label: 'Platform modules', value: 12, suffix: '' },
  { label: 'Charge types billed separately', value: 5, suffix: '' },
  { label: 'Role-based access levels', value: 7, suffix: '' },
  { label: 'Organization data isolation', value: 100, suffix: '%' },
]

export function DashboardShowcase() {
  return (
    <section className="relative overflow-hidden bg-dark-premium py-28 text-white" id="dashboard">
      <div className="absolute -left-40 -top-40 h-[600px] w-[600px] rounded-full bg-[color:var(--emerald-brand)]/20 blur-3xl" />
      <div className="absolute -bottom-40 -right-40 h-[600px] w-[600px] rounded-full bg-[color:var(--royal)]/25 blur-3xl" />

      <div className="relative mx-auto max-w-7xl px-6">
        <div className="grid items-center gap-14 lg:grid-cols-[1fr_1.4fr]">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--gold)]">
              The command center
            </span>
            <h2 className="mt-4 text-4xl font-medium leading-[1.05] md:text-5xl">
              A live view of your <span className="italic text-[color:var(--gold)]">entire portfolio.</span>
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-white/70">
              Occupancy, collection rate, outstanding balances, and owner payouts. Every number is
              derived from real invoices, payments, and leases, not a manual summary someone updates.
            </p>

            <div className="mt-10 grid grid-cols-2 gap-6">
              {facts.map((fact) => (
                <div className="border-l-2 border-[color:var(--gold)]/60 pl-4" key={fact.label}>
                  <div className="font-display text-4xl font-medium">
                    <Counter end={fact.value} suffix={fact.suffix} />
                  </div>
                  <div className="mt-1 text-xs uppercase tracking-widest text-white/60">{fact.label}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="absolute -inset-6 rounded-3xl bg-gradient-to-tr from-[color:var(--emerald-brand)]/30 via-transparent to-[color:var(--royal)]/40 blur-2xl" />
            <DashboardMock animateKpis label="app.razzoproperty.io/portfolio" />
          </div>
        </div>
      </div>
    </section>
  )
}
