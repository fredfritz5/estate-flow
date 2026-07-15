const segments = [
  'Property Managers',
  'Landlords',
  'Real Estate Companies',
  'Commercial Buildings',
  'Student Housing',
  'Estate Developers',
]

export function TrustStrip() {
  return (
    <section className="py-16">
      <div className="mx-auto max-w-7xl px-6">
        <p className="text-center text-xs uppercase tracking-[0.22em] text-ink-soft">
          Built for how rental operations actually run
        </p>
        <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {segments.map((segment) => (
            <div className="surface-card rounded-xl px-4 py-4 text-center text-sm font-medium text-ink" key={segment}>
              {segment}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
