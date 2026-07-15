import { Bell, CalendarClock, MessageSquare, RefreshCcw } from 'lucide-react'
import { useStaggerReveal } from '../../utils/motion'

const timeline = [
  { offset: '5 days before due', label: 'Friendly reminder sent by SMS' },
  { offset: 'Due date', label: 'Due-today notice sent automatically' },
  { offset: '3 days overdue', label: 'Overdue reminder, balance included' },
  { offset: '10 days overdue', label: 'Final warning, no manual follow-up needed' },
]

const points = [
  {
    icon: CalendarClock,
    title: 'Runs on a schedule, not a memory',
    description: 'Reminder timing is configurable per organization and fires automatically every day.',
  },
  {
    icon: MessageSquare,
    title: 'Delivered where tenants actually see it',
    description: 'SMS reminders, not an email that sits unread — sent directly to the tenant on file.',
  },
  {
    icon: RefreshCcw,
    title: 'Never sends the same reminder twice',
    description: 'Every reminder is logged, so a tenant is never double-messaged for the same invoice.',
  },
]

export function AutomationSection() {
  const pointsRef = useStaggerReveal<HTMLDivElement>('[data-automation-point]', { trigger: 'scroll', y: 20 })
  const timelineRef = useStaggerReveal<HTMLOListElement>('[data-timeline-row]', { trigger: 'scroll', y: 12, stagger: 0.1 })

  return (
    <section className="bg-[#F5F7FA] py-28" id="automation">
      <div className="mx-auto max-w-7xl px-6">
        <div className="grid items-start gap-14 lg:grid-cols-2">
          <div>
            <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--emerald-brand)]">
              Automated operations
            </span>
            <h2 className="mt-4 text-4xl font-medium leading-[1.05] md:text-5xl">
              Collections that <span className="text-gradient-brand italic">chase themselves.</span>
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-ink-soft">
              A rules-based reminder engine tracks every invoice's due date and sends the right SMS at
              the right offset — before due, on due date, and after — without anyone touching a phone.
            </p>

            <div className="mt-10 space-y-6" ref={pointsRef}>
              {points.map(({ icon: Icon, title, description }) => (
                <div className="flex gap-4" data-automation-point key={title}>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-gradient shadow-glow">
                    <Icon className="h-[18px] w-[18px] text-white" strokeWidth={2} />
                  </span>
                  <div>
                    <h3 className="text-sm font-semibold text-ink">{title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-ink-soft">{description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="surface-card rounded-2xl p-7">
            <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-ink-soft">
              <Bell size={14} /> Reminder timeline &middot; example invoice
            </p>
            <ol className="mt-6 space-y-0" ref={timelineRef}>
              {timeline.map((step, index) => (
                <li className="relative flex gap-4 pb-8 last:pb-0" data-timeline-row key={step.offset}>
                  <div className="flex flex-col items-center">
                    <span className="z-10 h-2.5 w-2.5 shrink-0 rounded-full bg-brand-gradient" />
                    {index < timeline.length - 1 ? <span className="w-px flex-1 bg-black/10" /> : null}
                  </div>
                  <div className="-mt-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-soft">{step.offset}</p>
                    <p className="mt-0.5 text-sm font-medium text-ink">{step.label}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  )
}
