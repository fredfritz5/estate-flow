import { Building2 } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const columns = [
  { title: 'Platform', items: [{ label: 'Modules', href: '#modules' }, { label: 'Product', href: '#dashboard' }, { label: 'Automation', href: '#automation' }] },
  { title: 'Company', items: [{ label: 'Pricing', href: '#pricing' }, { label: 'FAQ', href: '#faq' }, { label: 'Benefits', href: '#benefits' }] },
  { title: 'Account', items: [{ label: 'Log in', href: '/login' }, { label: 'Create organization', href: '/signup' }, { label: 'Razzo staff', href: '/platform-login' }] },
]

export function Footer() {
  return (
    <footer className="bg-[#0b1220] text-white/80" id="contact">
      <div className="mx-auto grid max-w-7xl gap-14 px-6 py-20 lg:grid-cols-[1.4fr_2fr]">
        <div>
          <div className="flex items-center gap-2.5 text-white">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient">
              <Building2 className="h-5 w-5" />
            </span>
            <span className="font-display text-xl font-semibold">RazzoProperty</span>
          </div>
          <p className="mt-5 max-w-sm text-sm leading-relaxed text-white/60">
            Multi-tenant rental operations for property managers, landlords, and real estate companies.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-8 md:grid-cols-3">
          {columns.map((column) => (
            <div key={column.title}>
              <div className="text-sm font-semibold text-white">{column.title}</div>
              <ul className="mt-4 space-y-2.5 text-sm">
                {column.items.map((item) =>
                  item.href.startsWith('#') ? (
                    <li key={item.label}>
                      <a className="text-white/60 transition hover:text-white" href={item.href}>
                        {item.label}
                      </a>
                    </li>
                  ) : (
                    <li key={item.label}>
                      <NavLink className="text-white/60 transition hover:text-white" to={item.href}>
                        {item.label}
                      </NavLink>
                    </li>
                  ),
                )}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-6 text-xs text-white/50 md:flex-row">
          <div>&copy; {new Date().getFullYear()} RazzoProperty. A Razzo platform.</div>
        </div>
      </div>
    </footer>
  )
}
