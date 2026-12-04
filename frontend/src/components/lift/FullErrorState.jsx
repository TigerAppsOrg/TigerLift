import alertIcon from "../../assets/figma/alert-circle.svg";
import { buttonClasses } from "../../styles/buttonClasses";

// Full-page error from the Figma "Error State" component (node 211:178,
// Type=Full): replaces the content area when it can't load at all. Use
// ErrorBanner instead when older content can stay on screen.
export default function FullErrorState({
  title = "Something went wrong",
  message = "We couldn't load this. Check your connection and try again.",
  actionLabel = "Try again",
  onAction,
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center gap-4 text-center px-6 py-10 md:px-8 md:py-16"
    >
      <div className="size-12 md:size-14 rounded-full bg-status-danger-bg flex items-center justify-center">
        <img src={alertIcon} alt="" width="24" height="24" />
      </div>
      <div className="flex flex-col gap-1">
        <p className="text-mobile-button md:text-desktop-subhead text-content-primary">
          {title}
        </p>
        <p className="text-mobile-small md:text-desktop-small text-content-secondary">
          {message}
        </p>
      </div>
      {onAction && (
        <button
          type="button"
          onClick={onAction}
          className={`${buttonClasses({ variant: "secondary" })} px-6 md:px-8 md:py-4 md:h-auto md:text-desktop-button`}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
