import { Link } from "react-router-dom";
import { buttonClasses } from "../styles/buttonClasses";
import logo from "../assets/tlift-logo.png";

// Logged out nav: logo plus a log in button. Same top bar on every screen
// size, since the tab bar links (Home, My Rides, Alerts, Profile) all need
// a CAS login.

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-inverse";

export default function LoggedOutNav() {
  return (
    <header className="w-full sticky top-0 flex h-16 md:h-nav px-gutter-mobile md:px-gutter items-center justify-between bg-surface border-b border-line">
      <Link to="/" className={`shrink-0 rounded-control ${FOCUS_RING}`}>
        <img src={logo} width={66} height={38} alt="TigerLift home" />
      </Link>

      {/* Plain <a>, not <Link>: CAS login leaves the React app. */}
      <a href="/api/login" className={buttonClasses({ variant: "primary" })}>
        Log in
      </a>
    </header>
  );
}