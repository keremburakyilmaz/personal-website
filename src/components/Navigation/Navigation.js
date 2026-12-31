import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun } from 'lucide-react';
import useTheme from '../../theme/useTheme';
import { glideToElement } from '../../utils/glideTo';
import { pauseSmoothScroll } from '../../utils/smoothScroll';
import './Navigation.css';

const primaryLinks = [
  { to: '/#top', section: 'top', label: 'Home', index: '01' },
  { to: '/#projects', section: 'projects', label: 'Projects', index: '02' },
  { to: '/#experience', section: 'experience', label: 'Experience', index: '03' },
  { to: '/#contact', section: 'contact', label: 'Contact', index: '04' },
];

const secondaryLinks = [
  { to: '/quantfusion', label: 'QuantFusion', index: '05' },
  { to: '/spotify-brain', label: 'Spotify', index: '06' },
  { to: '/market-radar', label: 'Radar', index: '07' },
  { to: '/palimpsest', label: 'Palimpsest', index: '08' },
  { to: '/system', label: 'System', index: '09' },
  { to: '/lab', label: 'Lab', index: '10' },
];

const navigationLinks = [...primaryLinks, ...secondaryLinks];

function useLiveStatus() {
  const [now, setNow] = useState(() => new Date());
  const [online, setOnline] = useState(() => (
    typeof navigator === 'undefined' ? true : navigator.onLine
  ));

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const istanbulTime = useMemo(() => new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(now), [now]);

  return { istanbulTime, online };
}

/* The clock ticks every second. It lives here so that only this pill re-renders, not the whole bar. */
function NavTelemetry() {
  const { istanbulTime, online } = useLiveStatus();
  return (
    <div className="nav-telemetry" aria-label={`Istanbul time ${istanbulTime}. You are ${online ? 'online' : 'offline'}.`}>
      <span>Istanbul</span>
      <time className="nav-telemetry__clock">{istanbulTime}</time>
      <span className={`nav-live-state ${online ? '' : 'nav-live-state--offline'}`}>
        <i aria-hidden="true" />{online ? 'Online' : 'Offline'}
      </span>
    </div>
  );
}

function NavLinkItem({ to, label, index, isActive, onClick }) {
  return (
    <Link
      to={to}
      className={`nav-item ${isActive ? 'active' : ''}`}
      onClick={onClick}
    >
      <span className="nav-item__index" aria-hidden="true">{index}</span>
      <span className="nav-item__label">{label}</span>
    </Link>
  );
}

export default function Navigation({ activeSection, menuOpen, setMenuOpen, isScrolled }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  /* The menu stays mounted for a moment after it closes, long enough to fade out. */
  const [menuSeen, setMenuSeen] = useState(menuOpen);
  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  const scrollToSection = (section) => {
    const targetHash = `#${section}`;

    if (location.pathname !== '/') {
      navigate(`/${targetHash}`);
      setMenuOpen(false);
      return;
    }

    const target = document.getElementById(section);
    if (target) {
      window.history.replaceState(null, '', targetHash);
      glideToElement(target);
    }
    setMenuOpen(false);
  };

  const isActive = (path, section) => {
    if (section) {
      return location.pathname === '/' && activeSection === section;
    }

    return location.pathname === path
      || (path === '/lab' && location.pathname.startsWith('/lab/'));
  };

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    pauseSmoothScroll(menuOpen);
    return () => {
      document.body.style.overflow = '';
      pauseSmoothScroll(false);
    };
  }, [menuOpen]);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash, setMenuOpen]);

  useEffect(() => {
    if (menuOpen) {
      setMenuSeen(true);
      return undefined;
    }
    if (!menuSeen) return undefined;
    const timer = window.setTimeout(() => setMenuSeen(false), 180);
    return () => window.clearTimeout(timer);
  }, [menuOpen, menuSeen]);

  const renderLink = (link) => (
    <NavLinkItem
      key={link.to}
      to={link.to}
      label={link.label}
      index={link.index}
      isActive={isActive(link.to, link.section)}
      onClick={link.section
        ? (event) => {
          event.preventDefault();
          scrollToSection(link.section);
        }
        : () => setMenuOpen(false)}
    />
  );

  return (
    <>
      <header className={`nav-container ${isScrolled ? 'scrolled' : ''} ${menuOpen ? 'menu-open' : ''}`}>
        <div className="nav-content">
          <Link
            to="/#top"
            className="nav-brand"
            aria-label="Kerem Burak Yilmaz, back to top"
            onClick={(event) => {
              event.preventDefault();
              scrollToSection('top');
            }}
          >
            <span className="nav-brand__mark">KBY</span>
          </Link>

          <NavTelemetry />

          <nav className="desktop-nav" aria-label="Primary navigation">
            {primaryLinks.map(renderLink)}
            <span className="nav-divider" aria-hidden="true" />
            {secondaryLinks.map(renderLink)}
          </nav>

          <button
            className="nav-theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label={`Switch to ${nextTheme} theme`}
            title={`Switch to ${nextTheme} theme`}
          >
            {theme === 'dark'
              ? <Sun size={17} strokeWidth={1.8} aria-hidden="true" />
              : <Moon size={17} strokeWidth={1.8} aria-hidden="true" />}
          </button>

          <button
            className="menu-button"
            type="button"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-expanded={menuOpen}
            aria-controls="mobile-navigation"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            <span className={`menu-icon ${menuOpen ? 'open' : ''}`} aria-hidden="true">
              <span></span>
              <span></span>
              <span></span>
            </span>
          </button>
        </div>
      </header>

      {(menuOpen || menuSeen) && (
        <nav
          id="mobile-navigation"
          className={`mobile-nav ${menuOpen ? '' : 'is-leaving'}`}
          aria-label="Primary navigation"
        >
          <div className="mobile-nav__inner">
            {navigationLinks.map((link, order) => (
              <div style={{ '--order': order }} key={link.to}>{renderLink(link)}</div>
            ))}
          </div>
        </nav>
      )}
    </>
  );
}
