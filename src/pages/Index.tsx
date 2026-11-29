import { lazy, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import Hero from "@/components/Hero";
import ClassicFooter from "@/components/Footer";
import CrowdFooter from "@/components/CrowdFooter";
import { CLASSIC_LOOK } from "@/lib/look";

const Footer = CLASSIC_LOOK ? ClassicFooter : CrowdFooter;
import { LazySection } from "@/components/ui/LazySection";
import { DUR } from "@/lib/motion";
import { useScrollReveal } from "@/hooks/useScrollReveal";
import SEO from "@/components/SEO";

const WorkSection = lazy(() => import("@/components/WorkSection"));
const FocusSection = lazy(() => import("@/components/FocusSection"));
const AboutSection = lazy(() => import("@/components/AboutSection"));
const ServicesSection = lazy(() => import("@/components/ServicesSection"));
const VisionSection = lazy(() => import("@/components/VisionSection"));
const ExperienceSection = lazy(() => import("@/components/ExperienceSection"));
const OpenSourceSection = lazy(() => import("@/components/OpenSourceSection"));
const NotesSection = lazy(() => import("@/components/NotesSection"));
const ContactSection = lazy(() => import("@/components/ContactSection"));

/** Home: hero, belief, who, work, what I build, principles, experience, updates, contact. */
const Index = () => {
  const root = useRef<HTMLDivElement>(null);
  useScrollReveal(root);

  // Back from a project page (/?scrollTo=repo): jump to Open source so it mounts and can then
  // centre that repo's row, instead of waiting at the hero until the visitor scrolls there.
  // One instant jump: the section's own effect does the final, precise one.
  const { search } = useLocation();
  const [returning] = useState(() => new URLSearchParams(search).has("scrollTo"));
  useEffect(() => {
    if (returning) document.getElementById("open-source")?.scrollIntoView({ behavior: "instant", block: "start" });
    // Once, on arrival
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <motion.div
      ref={root}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: DUR.base }}
      className="bg-night"
    >
      <SEO />
      <main id="main-content" tabIndex={-1} className="relative z-10 outline-none">
        <Hero />
        {/* Reserved heights are the sections' measured heights (desktop, phone, tablet) so the page
            doesn't shift as they mount. Text wraps onto more lines on narrower screens, so the
            width terms are fitted to heights measured from 1024 to 2000px wide (768 to 1023px on
            tablets, 360 to 430px on phones); re-measure when a section's layout changes */}
        <LazySection minHeight="320vh" minHeightMobile="1200px" minHeightTablet="1577px">
          <FocusSection />
        </LazySection>
        <LazySection
          sectionId="about"
          minHeight="calc(1823px + 130vh + max(0px, (1440px - 100vw) * 0.9))"
          minHeightMobile="calc(3049px + (390px - 100vw) * 4.85)"
          minHeightTablet="max(2474px, 2644px - (100vw - 768px) * 1.47)"
        >
          <AboutSection />
        </LazySection>
        <LazySection
          sectionId="work"
          minHeight="calc(661px + 950vh + (100vw - 1440px) * 0.13)"
          minHeightMobile="calc(565px + 950vh)"
          minHeightTablet="calc(494px + 950vh + (100vw - 768px) * 0.135)"
        >
          <WorkSection />
        </LazySection>
        {/* What I build: left out of the reel look at the owner's request */}
        {CLASSIC_LOOK && (
          <LazySection sectionId="services" minHeight="calc(616px + 600vh)" minHeightMobile="4629px">
            <ServicesSection />
          </LazySection>
        )}
        <LazySection sectionId="vision" minHeight="580vh">
          <VisionSection />
        </LazySection>
        <LazySection
          sectionId="experience"
          minHeight="calc(4215px + 860vh + max(0px, (1440px - 100vw) * 2))"
          minHeightMobile="calc(3756px + 860vh + (390px - 100vw) * 6.8)"
          minHeightTablet="calc(860vh + max(2916px - (100vw - 768px) * 2.4, 2551px + (1023px - 100vw) * 0.6))"
        >
          <ExperienceSection />
        </LazySection>
        <LazySection
          sectionId="open-source"
          minHeight="min(2457px + (100vw - 1024px) * 0.35, 2602px + (100vw - 1440px) * 0.1)"
          minHeightMobile="2460px"
          minHeightTablet="2650px"
        >
          <OpenSourceSection />
        </LazySection>
        {/* About me, editorially: the Elias block with the site's own facts */}
        <LazySection
          sectionId="notes"
          minHeight="100vh"
          minHeightMobile="calc(1559px + (100vw - 390px) * 1.56)"
          minHeightTablet="calc(1552px + (100vw - 768px) * 1.11)"
        >
          <NotesSection />
        </LazySection>
        <LazySection sectionId="contact" minHeight="320vh">
          <ContactSection />
        </LazySection>
      </main>
      <div className="relative z-10">
        <Footer />
      </div>
    </motion.div>
  );
};

export default Index;
