import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import resumePdf from './assets/resume.pdf';
import RunningPortfolio from './components/RunningPortfolio/RunningPortfolio';

test('renders the systems portfolio', () => {
  render(
    <MemoryRouter>
      <RunningPortfolio />
    </MemoryRouter>
  );
  expect(screen.getByRole('heading', { level: 1, name: /nobody has touched|not answering|has not run in|has been away for/i })).toBeInTheDocument();
  expect(screen.getAllByText('QuantFusion').length).toBeGreaterThan(0);
  expect(screen.getByText('6 live')).toBeInTheDocument();
  expect(screen.getAllByText('Market Radar').length).toBeGreaterThan(0);
  expect(screen.getAllByText('Lab').length).toBeGreaterThan(0);
  expect(screen.getByText('Quantus Labs')).toBeInTheDocument();
  expect(screen.getByText('Software Engineering')).toBeInTheDocument();
  expect(screen.getByText('June 2026 - Present')).toBeInTheDocument();
  expect(screen.getByText('Jan 2026 - June 2026 (Hybrid - Istanbul)')).toBeInTheDocument();
  expect(screen.getByText(/Cloudflare \(R2, DNS, CORS\)/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /read cv/i })).toHaveAttribute('href', `${resumePdf}?v=1`);
  expect(
    within(screen.getByRole('region', { name: /latest outputs/i }))
      .getByRole('link', { name: /no current market read/i })
  ).toHaveAttribute('href', '/market-radar');
});

test('renders the custom 404 page for an unknown route', () => {
  render(
    <MemoryRouter initialEntries={['/not-a-real-route']}>
      <App />
    </MemoryRouter>
  );
  expect(screen.getByRole('banner')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: /this path does not belong to the system/i })).toBeInTheDocument();
  expect(screen.getByText('/not-a-real-route')).toBeInTheDocument();
});
