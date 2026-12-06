import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import TextField from "../components/lift/TextField.jsx";
import ErrorBanner from "../components/lift/ErrorBanner.jsx";
import FullErrorState from "../components/lift/FullErrorState.jsx";
import { buttonClasses } from "../styles/buttonClasses";
import chevronRight from "../assets/figma/chevron-right.svg";
import arrowLeft from "../assets/figma/arrow-left.svg";
import useProfile, { formatClassYear } from "../utils/useProfile";
import { OPEN_ALERTS_EVENT } from "../utils/useNotifications";
import { normalizePhoneNumber, formatPhoneNumber } from "../utils/utils";

const FOCUS_RING =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-inverse";

// Figma "Skeleton/Block" (node 211:179), pulsing while the profile loads.
const SkeletonBlock = ({ className }) => (
  <div
    aria-hidden="true"
    className={`bg-surface-muted animate-pulse ${className}`}
  />
);

// Avatar, name, class year and rides completed (Figma "Profile" group in
// Web/07 Profile and Mobile/12 Profile).
// addYearLink: link a missing class year to Personal Information (off on
// that screen itself)
function ProfileHeader({ profile, isLoading, addYearLink = true }) {
  if (isLoading) {
    return (
      <div className="flex flex-col items-center gap-3">
        <SkeletonBlock className="size-[120px] md:size-40 rounded-full" />
        <SkeletonBlock className="h-6 md:h-8 w-40 md:w-[200px] rounded" />
        <SkeletonBlock className="h-3 md:h-3.5 w-[200px] md:w-60 rounded" />
        <span className="sr-only">Loading your profile…</span>
      </div>
    );
  }

  const classYear = formatClassYear(profile.class_year);
  const rides = profile.rides_completed;

  return (
    <div className="flex flex-col items-center gap-2">
      {/* photo placeholder, as in Figma */}
      <div
        aria-hidden="true"
        className="size-[173px] rounded-full bg-surface-placeholder"
      />
      <h1 className="font-display text-mobile-h1 md:text-desktop-h1 text-content-primary text-center break-words">
        {profile.display_name}
      </h1>
      <p className="flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-mobile-label md:text-desktop-label text-content-primary">
        {classYear ? (
          <span>{classYear}</span>
        ) : !addYearLink ? (
          <span className="text-content-secondary">No class year yet</span>
        ) : (
          <Link
            to="/profile/personal"
            className={`underline text-content-secondary hover:text-content-primary rounded-control ${FOCUS_RING}`}
          >
            Add your class year
          </Link>
        )}
        <span>
          {rides} {rides === 1 ? "ride" : "rides"} completed
        </span>
      </p>
    </div>
  );
}

// One row of the profile menu (Figma "Rides" rows with Icon/Chevron Right).
function ProfileRow({ label, to, onClick, comingSoon = false }) {
  const content = (
    <>
      <span className="text-mobile-subhead md:text-desktop-subhead">
        {label}
      </span>
      {comingSoon ? (
        <span className="text-mobile-small md:text-desktop-small text-content-secondary">
          Coming soon
        </span>
      ) : (
        <img src={chevronRight} alt="" width="24" height="24" />
      )}
    </>
  );
  const classes = `flex w-full items-center justify-between gap-4 py-4 text-left rounded-control ${FOCUS_RING}`;

  if (comingSoon) {
    return (
      <li>
        <div className={`${classes} text-content-secondary`}>{content}</div>
      </li>
    );
  }
  return (
    <li>
      {to ? (
        <Link
          to={to}
          className={`${classes} text-content-primary hover:text-content-primary hover:bg-surface-subtle`}
        >
          {content}
        </Link>
      ) : (
        <button
          type="button"
          onClick={onClick}
          className={`${classes} text-content-primary hover:bg-surface-subtle`}
        >
          {content}
        </button>
      )}
    </li>
  );
}

// /profile: Figma "Web/07 Profile" and "Mobile/12 Profile" (with
// "Web/15 Profile, Loading" and "Mobile/21 Profile, Loading").
export default function Profile() {
  const { profile, isLoading, error, reload } = useProfile();

  return (
    <div className="max-w-[1184px] mx-auto px-gutter-mobile md:px-8 lg:px-0 py-8 md:py-12 flex flex-col items-center gap-6 md:gap-20 md:min-h-[calc(100vh-theme(spacing.nav))]">
      {error ? (
        <FullErrorState message={error} onAction={reload} />
      ) : (
        <ProfileHeader profile={profile} isLoading={isLoading} />
      )}

      <nav aria-label="Profile" className="w-full">
        <ul className="flex flex-col">
          <ProfileRow label="My rides" to="/myrides" />
          <ProfileRow label="Personal Information" to="/profile/personal" />
          <ProfileRow
            label="Notifications"
            onClick={() => window.dispatchEvent(new Event(OPEN_ALERTS_EVENT))}
          />
          <ProfileRow label="Saved Routes" comingSoon />
        </ul>
      </nav>

      <a
        href="/api/logout"
        className={`${buttonClasses({ variant: "primary" })} md:mt-auto`}
      >
        Log out
      </a>
    </div>
  );
}

// "Enter your class year as four digits…" -> which field the server's
// message is about
const fieldForMessage = (message = "") =>
  /phone/i.test(message) ? "phone" : /year/i.test(message) ? "year" : null;

// /profile/personal: name and email from Princeton (read only), phone number
// and class year (editable). Builds on Figma "Mobile/12 Profile" (Personal)
// with the "Text Input" component (node 205:159).
export function PersonalInformation() {
  const navigate = useNavigate();
  const { profile, isLoading, error, reload, save } = useProfile();
  const [phone, setPhone] = useState("");
  const [classYear, setClassYear] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [saveError, setSaveError] = useState("");
  const [saved, setSaved] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // fill the form once the profile loads
  useEffect(() => {
    if (profile) {
      setPhone(
        profile.phone_number ? formatPhoneNumber(profile.phone_number) : ""
      );
      setClassYear(profile.class_year ? String(profile.class_year) : "");
    }
  }, [profile]);

  const onChange = (setter, field) => (e) => {
    setter(e.target.value);
    setSaved(false);
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaveError("");
    setSaved(false);

    // same checks as the server, for instant feedback
    const errors = {};
    if (phone.trim() && !normalizePhoneNumber(phone)) {
      errors.phone = "Enter a valid 10-digit phone number.";
    }
    if (classYear.trim() && !/^\d{4}$/.test(classYear.trim())) {
      errors.year = "Enter your class year as four digits, like 2028.";
    }
    setFieldErrors(errors);
    if (Object.keys(errors).length) return;

    setIsSaving(true);
    const result = await save({
      phone_number: phone.trim(),
      class_year: classYear.trim(),
    });
    setIsSaving(false);

    if (result.success) {
      setSaved(true);
      return;
    }
    const field = fieldForMessage(result.message);
    if (field) {
      setFieldErrors({ [field]: result.message });
    } else {
      setSaveError(result.message || "Couldn't save your profile.");
    }
  };

  const goBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
    } else {
      navigate("/profile");
    }
  };

  return (
    <div className="max-w-[640px] mx-auto px-gutter-mobile md:px-8 py-8 md:py-12 flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={goBack}
          aria-label="Back to profile"
          className={`size-8 flex items-center justify-center rounded-control hover:bg-surface-subtle ${FOCUS_RING}`}
        >
          <img src={arrowLeft} alt="" width="24" height="24" />
        </button>
        <h1 className="font-display text-mobile-h1 md:text-desktop-h2 text-content-primary">
          Personal
        </h1>
      </div>

      {error ? (
        <FullErrorState message={error} onAction={reload} />
      ) : (
        <>
          <ProfileHeader
            profile={profile}
            isLoading={isLoading}
            addYearLink={false}
          />

          {isLoading ? (
            <div className="flex flex-col gap-6" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex flex-col gap-2">
                  <SkeletonBlock className="h-3 w-24 rounded" />
                  <SkeletonBlock className="h-control w-full rounded-lg" />
                </div>
              ))}
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="flex flex-col gap-6"
              noValidate
            >
              <TextField
                label="Name"
                value={profile.display_name || ""}
                disabled
                helper="From your Princeton account"
              />
              <TextField
                label="Email"
                type="email"
                value={profile.email || ""}
                disabled
                helper="From your Princeton account"
              />
              <TextField
                label="Phone number"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="(609) 555-1234"
                value={phone}
                onChange={onChange(setPhone, "phone")}
                error={fieldErrors.phone}
                helper="Filled in for you when you schedule a ride. Only riders you accept see it."
                maxLength={20}
              />
              <TextField
                label="Class year"
                inputMode="numeric"
                placeholder="2028"
                value={classYear}
                onChange={onChange(setClassYear, "year")}
                error={fieldErrors.year}
                helper="Princeton doesn't share this, so add it here."
                maxLength={4}
              />

              {saveError && <ErrorBanner message={saveError} />}

              <div className="flex flex-col-reverse items-stretch gap-3 md:flex-row md:items-center md:justify-end">
                <p
                  role="status"
                  className="text-mobile-small md:text-desktop-small text-status-success-text text-center md:text-right"
                >
                  {saved ? "Saved" : ""}
                </p>
                <button
                  type="submit"
                  disabled={isSaving}
                  aria-busy={isSaving || undefined}
                  className={`${buttonClasses({ variant: "primary", disabled: isSaving })} max-md:h-11`}
                >
                  {isSaving ? "Saving…" : "Save"}
                </button>
              </div>
            </form>
          )}
        </>
      )}
    </div>
  );
}
