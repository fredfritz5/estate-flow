import { CircleDollarSign, MessagesSquare, SplitSquareVertical, Wallet } from 'lucide-react'
import { useStaggerReveal } from '../../utils/motion'

const problems = [
  {
    icon: SplitSquareVertical,
    title: 'One number, no breakdown',
    description:
      'Rent, water, garbage, and security get lumped into a single figure, so nobody can say exactly what a tenant owes for what.',
  },
  {
    icon: MessagesSquare,
    title: 'Manual chasing, easy to forget',
    description:
      'Reminders depend on someone remembering to send them. Miss a week and the arrears quietly pile up with no record of what was said.',
  },
  {
    icon: Wallet,
    title: 'Owners see collected, not net',
    description:
      "Owners are told what came in, rarely what they actually take home after management fees and expenses are accounted for.",
  },
  {
    icon: CircleDollarSign,
    title: 'Records scattered everywhere',
    description:
      'Spreadsheets, WhatsApp threads, and paper receipts each hold half the picture — there is no single source of truth from property to tenant.',
  },
]

export function ProblemsSection() {
  const gridRef = useStaggerReveal<HTMLDivElement>('[data-problem-card]', { trigger: 'scroll', y: 24 })

  return (
    <section className="py-28">
      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-xl">
          <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--emerald-brand)]">
            The problem
          </span>
          <h2 className="mt-4 text-4xl font-medium leading-[1.05] md:text-5xl">
            Most rental operations run on <span className="text-gradient-brand italic">memory, not records.</span>
          </h2>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2" ref={gridRef}>
          {problems.map(({ icon: Icon, title, description }) => (
            <div
              className="surface-card rounded-2xl p-7 transition-shadow duration-500 hover:shadow-elev"
              data-problem-card
              key={title}
            >
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-dark-premium">
                <Icon className="h-5 w-5 text-[color:var(--gold)]" strokeWidth={2} />
              </span>
              <h3 className="mt-5 text-lg font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-soft">{description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
