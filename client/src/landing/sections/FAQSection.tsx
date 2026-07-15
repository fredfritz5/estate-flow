import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { useStaggerReveal } from '../../utils/motion'

const faqs = [
  {
    question: 'Is our data separate from other organizations on the platform?',
    answer:
      "Yes. Every organization's properties, tenants, invoices, and payments are fully isolated. Nothing is ever visible across workspaces, even though EstateFlow runs as one shared platform.",
  },
  {
    question: 'How do tenants get reminded to pay?',
    answer:
      'Automatically, by SMS. Reminders fire on a schedule you configure — before the due date, on the due date, and after — with no one having to remember to send them.',
  },
  {
    question: 'How are payments recorded today?',
    answer:
      'Payments are recorded against invoices and reconciled by your team, and the balance updates immediately. Direct payment-gateway checkout is on our roadmap.',
  },
  {
    question: 'Can anyone delete records?',
    answer:
      'No. Deletion is restricted to Super Administrators only, across every module — properties, units, tenants, leases, and payments included.',
  },
  {
    question: 'What happens when I sign up?',
    answer:
      "You get your own isolated organization immediately and become its administrator — no waiting on approval, no setup call required to get started.",
  },
]

export function FAQSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0)
  const listRef = useStaggerReveal<HTMLDivElement>('[data-faq-item]', { trigger: 'scroll', y: 16, stagger: 0.06 })

  return (
    <section className="bg-[#F5F7FA] py-28" id="faq">
      <div className="mx-auto max-w-3xl px-6">
        <div className="text-center">
          <span className="text-xs font-semibold uppercase tracking-[0.22em] text-[color:var(--emerald-brand)]">FAQ</span>
          <h2 className="mt-4 text-4xl font-medium leading-[1.05] md:text-5xl">
            Everything you need to <span className="text-gradient-brand italic">know.</span>
          </h2>
        </div>

        <div className="mt-12 space-y-3" ref={listRef}>
          {faqs.map((faq, index) => {
            const isOpen = openIndex === index
            return (
              <div
                className="surface-card overflow-hidden rounded-2xl transition-shadow hover:shadow-elev"
                data-faq-item
                key={faq.question}
              >
                <button
                  aria-controls={`faq-panel-${index}`}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-6 px-6 py-5 text-left"
                  onClick={() => setOpenIndex(isOpen ? null : index)}
                  type="button"
                >
                  <span className="text-[17px] font-medium text-ink">{faq.question}</span>
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-black/5 bg-white">
                    {isOpen ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  </span>
                </button>
                <div
                  className="grid transition-all duration-500 ease-out"
                  id={`faq-panel-${index}`}
                  style={{ gridTemplateRows: isOpen ? '1fr' : '0fr' }}
                >
                  <div className="overflow-hidden">
                    <p className="px-6 pb-6 leading-relaxed text-ink-soft">{faq.answer}</p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
