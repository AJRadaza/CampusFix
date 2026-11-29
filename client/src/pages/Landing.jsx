import { Link } from 'react-router-dom';
import {
  Check,
  ClipboardList,
  MapPin,
  Wrench,
  ShieldCheck,
  Leaf,
  Camera,
  Eye,
  HeartHandshake,
} from 'lucide-react';
import { Logo } from '../components/UI';
export default function Landing() {
  return (
    <div className="landing">
      <header className="landing-header">
        <Logo />
        <nav aria-label="Site navigation">
          <a href="#how-it-works">How it works</a>
          <a href="#why-campusfix">Why CampusFix</a>
          <Link to="/login">Sign in</Link>
          <Link className="button primary" to="/register">
            Join the community
          </Link>
        </nav>
      </header>
      <main id="main-content">
        <section className="hero">
          <div className="hero-copy">
            <p className="eyebrow">
              <span className="tiny-dot" /> MADE FOR YOUR CAMPUS COMMUNITY
            </p>
            <h1>
              A better campus.
              <br />
              One <em>fix</em> at a time.
            </h1>
            <p>
              See something that needs fixing? Speak up.
              <br />
              Report campus issues, follow their progress, and help create a space we’re all proud
              of.
            </p>
            <div className="hero-actions">
              <Link className="button primary" to="/register">
                Let’s make it better
              </Link>
              <a className="text-button" href="#how-it-works">
                See how it works
              </a>
            </div>
            <div className="hero-community">
              <div className="avatar-stack">
                <span>JR</span>
                <span>AM</span>
                <span>KL</span>
                <span>+ YOU</span>
              </div>
              <p>
                For students. For staff.
                <br />
                <strong>For a campus that cares.</strong>
              </p>
            </div>
          </div>
          <div
            className="campus-illustration"
            aria-label="Illustration of a cared-for university campus"
          >
            <p className="eyebrow">A BETTER CAMPUS STARTS HERE</p>
            <svg viewBox="0 0 600 400" aria-hidden="true">
              <defs>
                <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
                  <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#dbe4d8" strokeWidth=".6" />
                </pattern>
              </defs>
              <rect width="600" height="400" fill="url(#grid)" />
              <ellipse cx="300" cy="352" rx="245" ry="24" fill="#d2ddcc" />
              <path d="M90 280 300 170 510 280 300 390Z" fill="#cad8c1" />
              <path d="m147 225 151 77 155-78v87l-155 78-151-77Z" fill="#e6e8d7" />
              <path d="m115 214 183-96 187 96-187 95Z" fill="#6f8b70" />
              <path d="m215 155 83 43 83-43v87l-83 44-83-44Z" fill="#f3f1e2" />
              <path d="m201 150 97-51 99 51-99 52Z" fill="#325c45" />
              <path d="M298 100V45" stroke="#3a5e43" strokeWidth="4" />
              <path d="M300 45q24-12 43 0v28q-20-10-43 0Z" fill="#9fb466" />
              <ellipse
                cx="299"
                cy="222"
                rx="16"
                ry="22"
                transform="rotate(-19 299 222)"
                fill="#fcfcf4"
                stroke="#6b8761"
                strokeWidth="3"
              />
              <path d="m298 205 0 17 10 8" fill="none" stroke="#6b8761" strokeWidth="3" />
              {[176, 206, 390, 420].map((x, i) => (
                <path
                  key={x}
                  d={`m${x} ${254 + (i < 2 ? i * 15 : -(i - 2) * 15)} 15 8v25l-15-8Z`}
                  fill="#8b9d81"
                />
              ))}
              <path d="m278 327 20 10 20-10v51l-20 11-20-11Z" fill="#6c8565" />
              {[
                [94, 260],
                [510, 270],
              ].map(([x, y]) => (
                <g key={x}>
                  <path d={`M${x} ${y}v65`} stroke="#66805a" strokeWidth="8" />
                  <ellipse cx={x} cy={y} rx="29" ry="43" fill="#7e9c69" />
                  <ellipse cx={x - 9} cy={y - 5} rx="21" ry="37" fill="#94ab7b" />
                </g>
              ))}
            </svg>
            <div className="floating-care">
              <Check size={20} />
              <div>
                <strong>Small fixes. Big difference.</strong>
                <small>Better spaces for everyone.</small>
              </div>
              <Leaf size={20} />
            </div>
            <div className="activity-card">
              <div className="activity-top">
                CAMPUS ACTIVITY <span>PREVIEW</span>
              </div>
              <div className="activity-main">
                <span className="category-icon">
                  <Wrench size={22} />
                </span>
                <div>
                  <strong>Flickering hallway light</strong>
                  <small>
                    <MapPin size={12} /> Science Building · 2nd floor
                  </small>
                </div>
                <span className="badge status-in-progress">In Progress</span>
              </div>
              <div className="activity-bottom">
                <span>
                  <i />
                  <i />
                  <i />
                </span>{' '}
                Every report moves us forward
              </div>
            </div>
          </div>
        </section>
        <div className="value-strip">
          <span className="eyebrow">A LITTLE CARE GOES A LONG WAY.</span>
          <span>
            <Camera size={18} /> Easy to report
          </span>
          <span>
            <Eye size={18} /> Clear at every step
          </span>
          <span>
            <Leaf size={18} /> Better for everyone
          </span>
        </div>
        <section className="section-wrap" id="how-it-works">
          <p className="eyebrow">LESS HASSLE. MORE ACTION.</p>
          <h2>
            A small report can
            <br />
            make a big difference.
          </h2>
          <div className="steps-grid">
            {[
              [
                ClipboardList,
                'Report what needs attention',
                'Tell us what happened, choose a category, and add the campus location.',
              ],
              [
                Wrench,
                'The right people take it from here',
                'Your coordinator reviews the report and connects it with maintenance personnel.',
              ],
              [
                ShieldCheck,
                'Follow every step',
                'Receive updates as work progresses and see when the repair is verified.',
              ],
            ].map(([Icon, title, copy]) => (
              <article key={title}>
                <span className="step-icon">
                  <Icon />
                </span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="why-campusfix" className="community-section">
          <HeartHandshake size={42} />
          <div>
            <p className="eyebrow">BUILT FOR CAMPUS LIFE</p>
            <h2>Everyone has a part to play.</h2>
            <p>
              No device? Visit the campus maintenance desk for staff-assisted reporting. CampusFix
              is here for the whole community.
            </p>
          </div>
          <Link className="button primary" to="/register">
            Be part of the change
          </Link>
        </section>
      </main>
      <footer className="landing-footer">
        <Logo />
        <span>CTU Argao Campus · A better campus, together.</span>
        <Link to="/privacy">Privacy & accessibility</Link>
      </footer>
    </div>
  );
}
