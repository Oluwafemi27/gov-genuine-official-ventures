import { useCallback, useEffect, useState } from 'react';
import { Brief } from '@/components/Brief';
import { Capabilities } from '@/components/Capabilities';
import { CtaBand } from '@/components/CtaBand';
import { Footer } from '@/components/Footer';
import { Gallery } from '@/components/Gallery';
import { Hero } from '@/components/Hero';
import { Nav } from '@/components/Nav';
import { ProductTour } from '@/components/ProductTour';
import { Roles } from '@/components/Roles';
import { Testimonials } from '@/components/Testimonials';
import { Workflow } from '@/components/Workflow';

export default function App() {
  const [focusSignal, setFocusSignal] = useState(0);

  /**
   * Honour a deep link on first paint.
   *
   * The browser tries to jump to the hash before React has mounted the
   * sections, so the target does not exist yet. Re-run the scroll once the
   * tree is on the page.
   */
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash || hash === '#main') return;

    const target = document.querySelector(hash);
    if (!target) return;

    const frame = window.requestAnimationFrame(() => {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);

  /** Scroll to the sign-up form and nudge it into view. */
  const openContact = useCallback(() => {
    const target = document.getElementById('contact');
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setFocusSignal((signal) => signal + 1);

    window.setTimeout(() => {
      const field = document.getElementById('school');
      field?.focus({ preventScroll: true });
    }, 700);
  }, []);

  return (
    <>
      <Nav onOpenContact={openContact} />

      <main id="main">
        <Hero onOpenContact={openContact} />
        <Brief />
        <Roles />
        <Capabilities />
        <Workflow />
        <ProductTour />
        <Gallery />
        <Testimonials />
        <CtaBand focusSignal={focusSignal} />
      </main>

      <Footer />
    </>
  );
}
