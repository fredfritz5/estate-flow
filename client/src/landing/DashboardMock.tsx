import { useRef } from 'react'
import { Droplet, Home, ShieldCheck, Trash2 } from 'lucide-react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { animateCountUpElement, gsap, useGSAP, prefersReducedMotion } from '../utils/motion'

const kpis = [
  { label: 'Portfolio value', value: 'KES 8,450,000' },
  { label: 'Collection rate', value: '97%' },
  { label: 'Occupied units', value: '112' },
  { label: 'Open work orders', value: '3' },
]

const trend = [52, 61, 58, 74, 69, 88, 94]

const charges = [
  { label: 'Rent', amount: 'KES 612,000', icon: Home, dot: 'bg-emerald-500' },
  { label: 'Water', amount: 'KES 18,400', icon: Droplet, dot: 'bg-sky-500' },
  { label: 'Garbage', amount: 'KES 9,200', icon: Trash2, dot: 'bg-amber-500' },
  { label: 'Security', amount: 'KES 24,000', icon: ShieldCheck, dot: 'bg-violet-500' },
]

export function DashboardMock({
  compact = false,
  animateKpis = false,
  label = 'app.razzoproperty.io/dashboard',
}: {
  compact?: boolean
  animateKpis?: boolean
  label?: string
}) {
  const containerRef = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      const container = containerRef.current
      if (!container) return
      const reduceMotion = prefersReducedMotion()

      const bars = container.querySelectorAll<HTMLElement>('[data-bar]')
      if (bars.length) {
        if (reduceMotion) {
          gsap.set(bars, { scaleY: 1 })
        } else {
          gsap.set(bars, { transformOrigin: 'bottom center' })
          gsap.fromTo(
            bars,
            { scaleY: 0 },
            {
              scaleY: 1,
              duration: 0.7,
              ease: 'power3.out',
              stagger: 0.06,
              scrollTrigger: { trigger: container, start: 'top 80%', once: true },
            },
          )
        }
      }

      if (animateKpis && !reduceMotion) {
        const kpiValues = container.querySelectorAll<HTMLElement>('[data-countup]')
        ScrollTrigger.create({
          trigger: container,
          start: 'top 80%',
          once: true,
          onEnter: () => kpiValues.forEach(animateCountUpElement),
        })
      }
    },
    { scope: containerRef },
  )

  return (
    <div
      aria-hidden="true"
      className="w-full overflow-hidden rounded-2xl border border-white/40 bg-white/95 shadow-elev backdrop-blur"
      ref={containerRef}
    >
      <div className="flex items-center gap-2 border-b border-black/5 bg-[#f3f5f8] px-4 py-3">
        <span className="h-3 w-3 rounded-full bg-[#ff5f57]" />
        <span className="h-3 w-3 rounded-full bg-[#febc2e]" />
        <span className="h-3 w-3 rounded-full bg-[#28c840]" />
        <span className="mx-auto rounded-md border border-black/5 bg-white/80 px-3 py-1 text-[11px] font-medium text-slate-500">
          {label}
        </span>
      </div>

      <div className={`grid grid-cols-2 gap-3 p-5 ${compact ? '' : 'sm:grid-cols-4'}`}>
        {kpis.map((kpi) => (
          <div className="rounded-xl border border-slate-100 bg-slate-50/60 p-3.5" key={kpi.label}>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{kpi.label}</p>
            <p className="mt-1 text-lg font-semibold text-slate-900" data-countup>
              {kpi.value}
            </p>
          </div>
        ))}
      </div>

      {!compact ? (
        <div className="grid gap-4 border-t border-slate-100 p-5 sm:grid-cols-[1.3fr_1fr]">
          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Rent collected &middot; last 7 weeks
            </p>
            <div className="flex h-28 items-end gap-2">
              {trend.map((height, index) => (
                <div className="h-full flex-1 rounded-t-md bg-slate-100" key={index}>
                  <div
                    className="h-full w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400"
                    data-bar
                    style={{ height: `${height}%` }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400">Billed this month</p>
            <ul className="space-y-2.5">
              {charges.map(({ label, amount, icon: Icon, dot }) => (
                <li className="flex items-center justify-between text-sm" key={label}>
                  <span className="flex items-center gap-2 text-slate-600">
                    <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
                    <Icon size={14} strokeWidth={2} />
                    {label}
                  </span>
                  <span className="font-medium text-slate-900">{amount}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}
    </div>
  )
}
