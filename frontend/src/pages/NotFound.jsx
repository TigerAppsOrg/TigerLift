import { Link } from "react-router-dom";
import { buttonClasses } from "../styles/buttonClasses";

// No Figma frame for a bad URL. Centred in the content area, with the wordmark.
const NotFound = () => {
  return (
    <div className="flex flex-col items-center text-center gap-6 mx-auto max-w-md px-gutter-mobile md:px-0 py-16 md:py-24">
      {/* Served from public/, so it's a plain path, not an import. */}
      <img src="/letter_logo.svg" alt="TigerLift" className="h-12 w-auto" />

      <div className="flex flex-col gap-2">
        <p className="text-mobile-label md:text-desktop-label text-content-secondary">
          Error 404
        </p>
        <h1 className="font-display text-mobile-h1 md:text-desktop-h1 text-content-primary">
          Page not found
        </h1>
        <p className="text-mobile-body md:text-desktop-body text-content-secondary">
          The page you're looking for doesn't exist or has moved.
        </p>
      </div>

      <Link to="/" className={buttonClasses({ variant: "primary" })}>
        Back to rides
      </Link>
    </div>
  );
};

export default NotFound;
