import { LifeBuoy, ShieldCheck, UserRound } from 'lucide-react';
import { PageHeader } from '../components/UI';
export function Help() {
  return (
    <>
      <PageHeader
        title="A little help goes a long way."
        description="CampusFix is for everyone in our community."
      />
      <div className="help-grid">
        <article className="panel help-card">
          <LifeBuoy />
          <h2>No device? No problem.</h2>
          <p>
            Visit the campus maintenance desk and ask for a staff-assisted report. A coordinator can
            help you submit using your reporter account and consent.
          </p>
          <p>
            If you do not have an account, the desk can help you register or accept a paper report.
          </p>
        </article>
        <article className="panel help-card">
          <ShieldCheck />
          <h2>If the system is unavailable</h2>
          <p>
            Give the maintenance desk a written description, category, location, and a way to
            contact you. Ask for a paper reference number.
          </p>
          <p>
            The coordinator keeps the paper log securely and reconciles it with CampusFix when
            service returns, recording the paper reference in the description.
          </p>
        </article>
        <article className="panel help-card">
          <UserRound />
          <h2>Use it your way.</h2>
          <p>
            Navigate with Tab and Shift+Tab. Activate buttons with Enter or Space. Use your
            browser’s zoom to enlarge text. Statuses include words as well as colors.
          </p>
          <p>Screen-reader users can use the “Skip to content” link at the start of every page.</p>
        </article>
      </div>
    </>
  );
}
