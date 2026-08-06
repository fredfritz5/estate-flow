import { useEffect, useState } from 'react'
import { Building2, Menu, X } from 'lucide-react'
import { NavLink } from 'react-router-dom'

const navLinks = [
  { href: '#modules', label: 'Platform' },
  { href: '#automation', label: 'Automation' },
  { href: '#pricing', label: 'Pricing' },
  { href: '#faq', label: 'FAQ' },
]

export function Navbar() {
  const [isScrolled, setIsScrolled] = useState(false)
  const [isMenuOpen, setIsMenuOpen] = useState(false)

  useEffect(() => {
    let ticking = false
    function onScroll() {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        setIsScrolled(window.scrollY > 24)
        ticking = false
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-500 ${
        isScrolled ? 'border-b border-white/10 bg-[rgba(11,18,32,0.72)] py-3 backdrop-blur-xl' : 'bg-transparent py-5'
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6">
        <NavLink className="flex items-center gap-2.5 text-white" to="/welcome">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-gradient shadow-glow">
            <Building2 className="h-5 w-5 text-white" strokeWidth={2.2} />
          </span>
          <span className="font-display text-xl font-semibold tracking-tight">RazzoProperty</span>
        </NavLink>

        <nav className="hidden items-center gap-9 lg:flex">
          {navLinks.map((link) => (
            <a className="text-sm text-white/80 transition-colors hover:text-white" href={link.href} key={link.href}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="hidden items-center gap-3 lg:flex">
          <NavLink className="px-4 py-2 text-sm text-white/80 transition hover:text-white" to="/login">
            Log in
          </NavLink>
          <NavLink
            className="inline-flex items-center gap-1.5 rounded-full bg-brand-gradient px-5 py-2.5 text-sm font-medium text-white shadow-glow transition hover:opacity-95"
            to="/signup"
          >
            Get started
          </NavLink>
        </div>

        <button
          aria-label="Menu"
          className="p-2 text-white lg:hidden"
          onClick={() => setIsMenuOpen((open) => !open)}
          type="button"
        >
          {isMenuOpen ? <X /> : <Menu />}
        </button>
      </div>

      {isMenuOpen ? (
        <div className="mx-6 mt-3 space-y-4 rounded-2xl border border-white/10 bg-[rgba(11,18,32,0.95)] p-6 lg:hidden">
          {navLinks.map((link) => (
            <a
              className="block text-sm text-white/85"
              href={link.href}
              key={link.href}
              onClick={() => setIsMenuOpen(false)}
            >
              {link.label}
            </a>
          ))}
          <NavLink
            className="block text-center text-sm text-white/85"
            onClick={() => setIsMenuOpen(false)}
            to="/login"
          >
            Log in
          </NavLink>
          <NavLink
            className="block rounded-full bg-brand-gradient py-2.5 text-center text-sm text-white"
            onClick={() => setIsMenuOpen(false)}
            to="/signup"
          >
            Get started
          </NavLink>
        </div>
      ) : null}
    </header>
  )
}
