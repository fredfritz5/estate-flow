import './landing.css'
import { Navbar } from './Navbar'
import { Footer } from './Footer'
import { Hero } from './sections/Hero'
import { TrustStrip } from './sections/TrustStrip'
import { ProblemsSection } from './sections/ProblemsSection'
import { ModulesSection } from './sections/ModulesSection'
import { DashboardShowcase } from './sections/DashboardShowcase'
import { AutomationSection } from './sections/AutomationSection'
import { BenefitsSection } from './sections/BenefitsSection'
import { MissionSection } from './sections/MissionSection'
import { PricingSection } from './sections/PricingSection'
import { FAQSection } from './sections/FAQSection'
import { FinalCTA } from './sections/FinalCTA'

export function LandingPage() {
  return (
    <main className="landing-root bg-page-gradient">
      <Navbar />
      <Hero />
      <TrustStrip />
      <ProblemsSection />
      <ModulesSection />
      <DashboardShowcase />
      <BenefitsSection />
      <AutomationSection />
      <MissionSection />
      <PricingSection />
      <FAQSection />
      <FinalCTA />
      <Footer />
    </main>
  )
}
