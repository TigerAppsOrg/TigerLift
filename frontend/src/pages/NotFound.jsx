import { ErrorState } from "../components/lift/PageStates";

// No Figma frame for a bad URL: reuse the full-page Error State, centred in
// the content area like "Rideshare Detail, Not Available" (214:1280).
const NotFound = () => {
  return (
    <div className="min-h-[60vh] md:min-h-[calc(100vh-theme(spacing.nav))] px-5 md:px-16 py-12 flex items-center justify-center">
      <ErrorState
        title="Page not found"
        message="The page you're looking for doesn't exist."
        action={{ label: "Back to rides", to: "/allrides" }}
      />
    </div>
  );
};

export default NotFound;
