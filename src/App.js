import { useState, useEffect, lazy, memo, Suspense } from 'react';
import { Routes, Route, useLocation, Navigate } from 'react-router-dom';
import './styles/global.css';
import Navigation from './components/Navigation/Navigation';
import NotFound from './components/NotFound/NotFound';
import RunningPortfolio from './components/RunningPortfolio/RunningPortfolio';
import PageMetadata from './components/PageMetadata/PageMetadata';
import { settleSmoothScroll, startSmoothScroll, stopSmoothScroll } from './utils/smoothScroll';

const loadSpotifyBrain = () => import('./components/SpotifyBrain/SpotifyBrain');
const loadMarketRadar = () => import('./components/MarketRadar/MarketRadar');
const loadGameRoute = () => import('./palimpsest/ui/GameRoute');
const loadSystemRunning = () => import('./system-is-running/SystemRunning');
const loadValentine = () => import('./valentine/Valentine');
const loadQuantFusion = () => import('./components/QuantFusion/QuantFusion');
const loadLab = () => import('./lab/LabRoute');
const loadLabExperiment = () => import('./lab/LabExperimentRoute');

const SpotifyBrain = lazy(loadSpotifyBrain);
const MarketRadar = lazy(loadMarketRadar);
const GameRoute = lazy(loadGameRoute);
const SystemRunning = lazy(loadSystemRunning);
const Valentine = lazy(loadValentine);
const QuantFusion = lazy(loadQuantFusion);
const Lab = lazy(loadLab);
const LabExperiment = lazy(loadLabExperiment);

// Routes with special styling (full-screen, no navigation padding)
const SPECIAL_ROUTES = {
  '/': 'home-main',
  '/palimpsest': 'game-main',
  '/system': 'system-main',
  '/be-my-valentine': 'valentine-main',
};

const HOME_SECTION_IDS = ['top', 'projects', 'live', 'experience', 'contact'];

/* Full-screen pieces that handle the wheel themselves: the page's eased scrolling stays out of them. */
const PLAIN_SCROLL_ROUTES = ['/palimpsest', '/system'];

/* Memoised: the nav's scroll state changes above it, and the whole home page should not re-render for that. */
const OnePageHome = memo(function OnePageHome() {
  return <RunningPortfolio />;
});

/* A short fade as a page arrives, in plain CSS (see `.page-fade`). */
function PageTransition({ children }) {
  const location = useLocation();
  return <div className="page-fade" key={location.pathname}>{children}</div>;
}

export default function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState('/');
  const location = useLocation();

  const plainScroll = PLAIN_SCROLL_ROUTES.includes(location.pathname);
  useEffect(() => {
    if (plainScroll) return undefined;
    startSmoothScroll();
    return stopSmoothScroll;
  }, [plainScroll]);

  useEffect(() => {
    settleSmoothScroll();
    if (location.pathname !== '/') {
      setActiveSection(location.pathname);
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      return;
    }

    const sectionId = location.hash.replace('#', '') || 'home';
    const section = document.getElementById(sectionId);

    setActiveSection(sectionId);

    if (section) {
      section.scrollIntoView({ behavior: 'instant', block: 'start' });
    } else {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    let frame = null;

    const measure = () => {
      frame = null;
      setIsScrolled(window.scrollY > 50);

      if (location.pathname !== '/') {
        return;
      }

      const navOffset = 120;
      const scrollPosition = window.scrollY + navOffset;
      let currentSection = HOME_SECTION_IDS[0];

      HOME_SECTION_IDS.forEach((id) => {
        const section = document.getElementById(id);
        if (section && section.offsetTop <= scrollPosition) {
          currentSection = id;
        }
      });

      setActiveSection((previous) => (
        previous === currentSection ? previous : currentSection
      ));
    };

    /* At most one look per frame, however many scroll events arrive. */
    const handleScroll = () => {
      if (frame !== null) return;
      if (typeof window.requestAnimationFrame !== 'function') measure();
      else frame = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (frame !== null) window.cancelAnimationFrame(frame);
    };
  }, [location.pathname]);

  const mainClassName = SPECIAL_ROUTES[location.pathname] || '';

  const routeFallback = (
    <div style={{ minHeight: '40vh' }}></div>
  );

  return (
    <div className="app-container">
      <PageMetadata />
      <Navigation
        activeSection={activeSection}
        menuOpen={menuOpen}
        setMenuOpen={setMenuOpen}
        isScrolled={isScrolled}
      />

      <main className={mainClassName}>
        <Routes location={location}>
          <Route path="/" element={<OnePageHome />} />
          <Route
            path="/projects"
            element={<Navigate to="/#projects" replace />}
          />
          <Route
            path="/resume"
            element={<Navigate to="/#experience" replace />}
          />
          <Route
            path="/contact"
            element={<Navigate to="/#contact" replace />}
          />
          <Route
            path="/spotify-brain"
            element={
              <Suspense fallback={routeFallback}>
                <PageTransition><SpotifyBrain /></PageTransition>
              </Suspense>
            }
          />
          <Route
            path="/quantfusion"
            element={
              <Suspense fallback={routeFallback}>
                <PageTransition><QuantFusion /></PageTransition>
              </Suspense>
            }
          />
          <Route
            path="/market-radar"
            element={
              <Suspense fallback={routeFallback}>
                <PageTransition><MarketRadar /></PageTransition>
              </Suspense>
            }
          />
          <Route
            path="/palimpsest"
            element={
              <Suspense fallback={routeFallback}>
                <PageTransition><GameRoute /></PageTransition>
              </Suspense>
            }
          />
          <Route
            path="/system"
            element={
              <Suspense fallback={routeFallback}>
                <PageTransition><SystemRunning /></PageTransition>
              </Suspense>
            }
          />
          <Route
            path="/lab"
            element={
              <Suspense fallback={routeFallback}>
                <PageTransition><Lab /></PageTransition>
              </Suspense>
            }
          />
          <Route
            path="/lab/:experimentSlug"
            element={
              <Suspense fallback={routeFallback}>
                <PageTransition><LabExperiment /></PageTransition>
              </Suspense>
            }
          />
          <Route
            path="/be-my-valentine"
            element={
              <Suspense fallback={routeFallback}>
                <PageTransition><Valentine /></PageTransition>
              </Suspense>
            }
          />
          <Route path="*" element={<PageTransition><NotFound /></PageTransition>} />
        </Routes>
      </main>
    </div>
  );
}
