import { Link } from "react-router-dom";
import alertIcon from "../../assets/figma/alert-circle.svg";
import { buttonClasses } from "../../styles/buttonClasses";

// Full-page error from the Figma "Error State" component, Type=Full (node
// 211:178; mobile 211:136, desktop 211:147). It replaces the content area,
// e.g. a ride that is not found or failed to load. For an inline error above
// content that failed to refresh, use ErrorBanner instead.
//   title    heading (Figma default "Something went wrong")
//   message  body text
//   icon     image URL for the circle (alert-circle by default; Figma swaps
//            in Wifi Off when offline)
//   action   { label, to } for a link or { label, onClick } for a button
//   onRetry  shorthand for action { label: "Try again", onClick: onRetry }
export function ErrorState({
  title = "Something went wrong",
  message = "We couldn't load this. Check your connection and try again.",
  icon = alertIcon,
  action,
  onRetry,
  className = "",
}) {
  const resolvedAction =
    action || (onRetry && { label: "Try again", onClick: onRetry });
  // Figma Secondary button: Medium on mobile, Large on desktop
  const actionClasses = `${buttonClasses({ variant: "secondary" })} max-md:h-11 max-md:px-6 md:h-auto md:px-8 md:py-4 md:text-desktop-button`;

  return (
    <div
      role="alert"
      className={`w-full max-w-[640px] mx-auto flex flex-col items-center justify-center gap-4 text-center px-6 py-10 md:px-8 md:py-16 ${className}`}
    >
      <div className="size-12 md:size-14 rounded-full bg-status-danger-bg flex items-center justify-center">
        <img src={icon} alt="" width="24" height="24" />
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-mobile-button md:text-desktop-subhead text-content-primary">
          {title}
        </p>
        {message && (
          <p className="text-mobile-small md:text-desktop-small text-content-secondary">
            {message}
          </p>
        )}
      </div>
      {resolvedAction &&
        (resolvedAction.to ? (
          <Link to={resolvedAction.to} className={actionClasses}>
            {resolvedAction.label}
          </Link>
        ) : (
          <button
            type="button"
            onClick={resolvedAction.onClick}
            className={actionClasses}
          >
            {resolvedAction.label}
          </button>
        ))}
    </div>
  );
}

// Placeholder blocks shown while ride data loads.
export function RideCardSkeleton() {
  return (
    <div
      className="bg-lift-surface border border-lift-border rounded-lg p-5 flex flex-col gap-6 animate-pulse"
      aria-hidden="true"
    >
      <div className="flex justify-between">
        <div className="flex flex-col gap-2">
          <div className="h-7 w-28 bg-lift-subtle rounded" />
          <div className="h-4 w-20 bg-lift-subtle rounded" />
        </div>
        <div className="h-9 w-24 bg-lift-subtle rounded-full" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="h-7 w-40 bg-lift-subtle rounded" />
        <div className="h-7 w-52 bg-lift-subtle rounded" />
      </div>
      <div className="flex flex-col gap-2">
        <div className="h-4 w-36 bg-lift-subtle rounded" />
        <div className="h-[52px] w-full bg-lift-subtle rounded" />
      </div>
    </div>
  );
}
