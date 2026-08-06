import { useStaggerReveal } from '../../utils/motion'

export function MissionSection() {
  const ref = useStaggerReveal<HTMLDivElement>('[data-mission-line]', { trigger: 'scroll', y: 20, stagger: 0.14 })

  return (
    <section className="bg-[#0b1220] py-28 text-white">
      <div className="mx-auto max-w-4xl px-6 text-center" ref={ref}>
        <p className="font-display text-4xl leading-tight text-[color:var(--gold)]" data-mission-line aria-hidden="true">
          &ldquo;
        </p>
        <p className="font-display text-2xl font-medium italic leading-snug sm:text-3xl" data-mission-line>
          We built RazzoProperty because rental owners deserve to know exactly what they're owed, exactly
          when a tenant was reminded, and exactly what they'll take home, without opening five
          different spreadsheets to find out.
        </p>
        <p className="mt-6 text-sm font-medium uppercase tracking-[0.2em] text-white/50" data-mission-line>
          Why we built this
        </p>
      </div>
    </section>
  )
}
