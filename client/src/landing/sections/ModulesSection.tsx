import {
  ArrowRight,
  Building2,
  CircleDollarSign,
  CreditCard,
  FolderArchive,
  Home,
  Landmark,
  MessageSquare,
  ReceiptText,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react'
import { useStaggerReveal } from '../../utils/motion'

const modules = [
  { icon: Building2, title: 'Properties', desc: 'Inventory records, ownership details, and every unit tied to the right building.' },
  { icon: Home, title: 'Units', desc: 'Availability, occupancy, amenities, and readiness tracked from one queue.' },
  { icon: Users, title: 'Tenants', desc: 'Profiles, lease history, balances, and communication in one place.' },
  { icon: ShieldCheck, title: 'Owners', desc: 'Portfolio visibility, management fees, statements, and payout approvals.' },
  { icon: CreditCard, title: 'Payments', desc: 'Reconcile payments against invoices and keep every balance current.' },
  { icon: Landmark, title: 'Accounting', desc: 'Journals, property ledgers, trial balance, and month-end close.' },
  { icon: Wrench, title: 'Maintenance', desc: 'Repair tickets, vendor assignments, and completion proof, prioritized.' },
  { icon: FolderArchive, title: 'Documents', desc: 'Leases, IDs, inspection records, and receipts, stored securely.' },
  { icon: MessageSquare, title: 'SMS Notifications', desc: 'Automated tenant reminders before and after every due date.' },
  { icon: ReceiptText, title: 'Itemized Billing', desc: 'Rent, water, garbage, and security billed and tracked separately.' },
  { icon: CircleDollarSign, title: 'Sales', desc: 'Buyer leads, reservations, and closings for units listed for sale.' },
  { icon: Building2, title: 'Reports', desc: 'Occupancy, collections, and maintenance analytics across your portfolio.' },
]

export function ModulesSection() {
  const gridRef = useStaggerReveal<HTMLDivElement>('[data-module-card]', { trigger: 'scroll', y: 24, stagger: 0.06 })

  return (
    <section className="relative py-28" id="modules">
      <div className="mx-auto max-w-7xl px-6">
        <div className="max-w-3xl">
          <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--emerald-brand)]">
            The Platform
          </span>
          <h2 className="mt-4 text-4xl font-medium leading-[1.05] md:text-5xl">
            Everything you need to run <span className="text-gradient-brand italic">modern rental operations.</span>
          </h2>
          <p className="mt-5 max-w-2xl text-lg text-ink-soft">
            Twelve tightly integrated modules replace a stack of spreadsheets, disconnected apps, and
            manual workflows — so your team operates like a much larger one.
          </p>
        </div>

        <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" ref={gridRef}>
          {modules.map(({ icon: Icon, title, desc }) => (
            <div
              className="surface-card group rounded-2xl p-7 transition-all duration-500 hover:-translate-y-1 hover:shadow-elev"
              data-module-card
              key={title}
            >
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-brand-gradient shadow-glow">
                <Icon className="h-5 w-5 text-white" strokeWidth={2} />
              </div>
              <h3 className="mt-5 text-xl font-semibold text-ink">{title}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-ink-soft">{desc}</p>
              <div className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-[color:var(--emerald-brand)] opacity-0 transition-opacity group-hover:opacity-100">
                Learn more <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
