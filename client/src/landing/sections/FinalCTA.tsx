import { ArrowRight, LogIn } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { useStaggerReveal } from '../../utils/motion'

export function FinalCTA() {
  const ref = useStaggerReveal<HTMLDivElement>('[data-cta-item]', { trigger: 'scroll', y: 20, stagger: 0.08 })

  return (
    <section className="py-28">
      <div className="mx-auto max-w-6xl px-6">
        <div className="relative overflow-hidden rounded-3xl bg-dark-premium p-12 text-white shadow-elev md:p-20" ref={ref}>
          <div className="absolute -right-32 -top-32 h-[500px] w-[500px] rounded-full bg-[color:var(--emerald-brand)]/25 blur-3xl" />
          <div className="absolute -bottom-32 -left-32 h-[500px] w-[500px] rounded-full bg-[color:var(--royal)]/25 blur-3xl" />

          <div className="relative max-w-2xl">
            <h2 className="text-4xl font-medium leading-[1.05] md:text-5xl" data-cta-item>
              Ready to run your <span className="italic text-[color:var(--gold)]">portfolio properly?</span>
            </h2>
            <p className="mt-5 text-lg leading-relaxed text-white/80" data-cta-item>
              Set up your organization in minutes, or sign in if you're already on RazzoProperty.
            </p>
            <div className="mt-8 flex flex-wrap gap-3" data-cta-item>
              <NavLink
                className="inline-flex items-center gap-2 rounded-full bg-[color:var(--gold)] px-6 py-3.5 font-medium text-[#0F172A] transition hover:opacity-95"
                to="/signup"
              >
                Create your organization <ArrowRight className="h-4 w-4" />
              </NavLink>
              <NavLink
                className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3.5 font-medium text-white transition hover:bg-white/10"
                to="/login"
              >
                <LogIn className="h-4 w-4" /> Log in
              </NavLink>
            </div>
            <NavLink
              className="mt-6 inline-block text-sm font-medium text-white/50 transition-colors hover:text-white/80"
              data-cta-item
              to="/platform-login"
            >
              Razzo staff login
            </NavLink>
          </div>
        </div>
      </div>
    </section>
  )
}
