import { useRef } from 'react'
import { ArrowRight, Check, LogIn, ShieldCheck } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { gsap, useGSAP, prefersReducedMotion } from '../../utils/motion'
import heroEstate from '../../assets/hero-estate.jpg'
import { DashboardMock } from '../DashboardMock'

export function Hero() {
  const bgRef = useRef<HTMLDivElement>(null)
  const dashRef = useRef<HTMLDivElement>(null)
  const textRef = useRef<HTMLDivElement>(null)

  useGSAP(
    () => {
      if (prefersReducedMotion()) return

      // Parallax background, only the image drifts (transform), never triggers layout.
      if (bgRef.current) {
        gsap.to(bgRef.current, {
          yPercent: 18,
          ease: 'none',
          scrollTrigger: { trigger: bgRef.current, start: 'top top', end: 'bottom top', scrub: true },
        })
      }

      // Dashboard preview: rises in once, then settles into a slow continuous float —
      // the one signature motion moment for the hero, everything else is a quick fade.
      if (dashRef.current) {
        gsap.fromTo(
          dashRef.current,
          { y: 40, opacity: 0 },
          { y: 0, opacity: 1, duration: 1.2, delay: 0.4, ease: 'power3.out' },
        )
        gsap.to(dashRef.current, {
          y: -14,
          duration: 3.6,
          ease: 'sine.inOut',
          repeat: -1,
          yoyo: true,
          delay: 1.6,
        })
      }

      if (textRef.current) {
        gsap.from(textRef.current.querySelectorAll('[data-hero-el]'), {
          y: 24,
          opacity: 0,
          duration: 0.9,
          ease: 'power3.out',
          stagger: 0.12,
          delay: 0.15,
        })
      }
    },
    { scope: bgRef, dependencies: [] },
  )

  return (
    <section className="relative isolate min-h-screen overflow-hidden pb-24">
      <div className="absolute inset-0 -z-10 scale-110" ref={bgRef}>
        <img
          alt="Residential estate at golden hour"
          className="h-full w-full object-cover"
          fetchPriority="high"
          height={1200}
          src={heroEstate}
          width={1920}
        />
        <div className="hero-overlay absolute inset-0" />
      </div>

      <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-14 px-6 pt-40 lg:grid-cols-[1.05fr_1fr] lg:pt-48">
        <div className="text-white" ref={textRef}>
          <div
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 text-xs tracking-wide backdrop-blur"
            data-hero-el
          >
            <ShieldCheck className="h-3.5 w-3.5 text-[color:var(--gold)]" />
            <span className="uppercase text-white/85">Multi-tenant property operations platform</span>
          </div>

          <h1 className="mt-6 max-w-3xl text-[42px] font-medium leading-[1.05] sm:text-6xl lg:text-[64px]" data-hero-el>
            Rent, water, garbage, security.
            <br />
            Billed separately, chased automatically.
            <span className="mt-2 block font-normal italic text-[color:var(--gold)]">
              From one operations platform.
            </span>
          </h1>

          <p className="mt-7 max-w-xl text-lg leading-relaxed text-white/80" data-hero-el>
            EstateFlow brings your entire rental operation together — properties, units, tenants,
            payments, maintenance, and accounting — with automated SMS reminders and a clear line
            between what a tenant pays and what an owner actually nets.
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-3" data-hero-el>
            <NavLink
              className="inline-flex items-center gap-2 rounded-full bg-brand-gradient px-6 py-3.5 font-medium text-white shadow-glow transition hover:translate-y-[-1px]"
              to="/signup"
            >
              Create your organization <ArrowRight className="h-4 w-4" />
            </NavLink>
            <NavLink
              className="inline-flex items-center gap-2 rounded-full border border-white/25 px-6 py-3.5 font-medium text-white backdrop-blur transition hover:bg-white/10"
              to="/login"
            >
              <LogIn className="h-4 w-4" /> Log in
            </NavLink>
          </div>

          <div className="mt-10 flex flex-wrap items-center gap-6 text-xs text-white/70" data-hero-el>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-[color:var(--gold)]" /> No credit card required
            </div>
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-[color:var(--gold)]" /> Live in minutes
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <Check className="h-4 w-4 text-[color:var(--gold)]" /> Full platform access
            </div>
          </div>
        </div>

        <div className="relative" ref={dashRef}>
          <DashboardMock />
        </div>
      </div>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-b from-transparent to-[#E8F1EC]" />
    </section>
  )
}
