import CopyEmailButton from "./CopyEmailButton";
import {
  formatPhoneNumber,
  getGoogleCalendarUrl,
  tapTargetInline,
} from "../utils/utils";

// The extras under a ride's shared card on Your Rides: riders, contact
// details, the calendar link and the note. Requests to join are answered in
// the page's Requests section.

const LINK = `underline text-content-primary hover:text-content-secondary ${tapTargetInline}`;
const COPY = `inline-flex items-center text-content-secondary hover:text-content-primary ${tapTargetInline}`;

function Section({ title, children }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-mobile-small-bold md:text-desktop-small text-content-secondary">
        {title}
      </p>
      {children}
    </div>
  );
}

function Note({ note }) {
  if (!note) return null;
  return (
    <Section title="Note">
      <p className="text-mobile-body md:text-desktop-body text-content-primary break-words">
        “{note}”
      </p>
    </Section>
  );
}

function CalendarLink({ ride }) {
  return (
    <a
      href={getGoogleCalendarUrl(ride)}
      target="_blank"
      rel="noopener noreferrer"
      className={`self-start ${LINK}`}
    >
      Add to Google Calendar
    </a>
  );
}

const riderNames = (ride) =>
  ride.current_riders.map((rider) => rider[1]).join(", ");

function PostedDetails({ ride }) {
  const riders = ride.current_riders;

  return (
    <>
      <Section title={`Riders (${riders.length} of ${ride.max_capacity})`}>
        {riders.length > 0 ? (
          <ul className="flex flex-col gap-1">
            {riders.map(([netid, fullName, email]) => (
              <li
                key={netid}
                className="flex flex-wrap items-center justify-between gap-x-3"
              >
                <span className="text-mobile-body md:text-desktop-body text-content-primary">
                  {fullName}
                </span>
                <CopyEmailButton
                  copy={[email]}
                  text="Copy Email"
                  className={COPY}
                />
              </li>
            ))}
            <li>
              <CopyEmailButton
                copy={riders.map((rider) => rider[2])}
                text="Copy All Rider Emails"
                className={COPY}
              />
            </li>
          </ul>
        ) : (
          <p className="text-mobile-small md:text-desktop-small text-content-secondary">
            No riders yet.
          </p>
        )}
      </Section>

      {ride.phone_number && (
        <p className="text-mobile-small md:text-desktop-small text-content-secondary">
          Your phone {formatPhoneNumber(ride.phone_number)}, shown to riders you
          accept
        </p>
      )}
      <Note note={ride.note} />
      <CalendarLink ride={ride} />
    </>
  );
}

function RequestedDetails({ ride }) {
  const accepted = ride.request_status === "accepted";
  return (
    <>
      {ride.request_status === "removed" && (
        <p className="text-mobile-small md:text-desktop-small text-status-danger-text">
          You were removed from this ride. You can request it again from Home.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-x-3">
        <p className="text-mobile-body md:text-desktop-body text-content-primary">
          Posted by {ride.admin_name}
        </p>
        <CopyEmailButton
          copy={[ride.admin_email]}
          text="Copy Email"
          className={COPY}
        />
      </div>
      {/* the card already shows the open seats; list riders only if any */}
      {ride.current_riders.length > 0 && (
        <Section title="Riders">
          <p className="text-mobile-body md:text-desktop-body text-content-primary">
            {riderNames(ride)}
          </p>
        </Section>
      )}
      {accepted && ride.phone_number && (
        <p className="text-mobile-body md:text-desktop-body text-content-primary">
          Phone:{" "}
          <a href={`tel:+1${ride.phone_number}`} className={LINK}>
            {formatPhoneNumber(ride.phone_number)}
          </a>
        </p>
      )}
      <Note note={ride.note} />
      {accepted && <CalendarLink ride={ride} />}
    </>
  );
}

function PastDetails({ ride }) {
  return (
    <p className="text-mobile-small md:text-desktop-small text-content-secondary">
      {ride.kind === "posted"
        ? ride.current_riders.length > 0
          ? `You posted this ride. Rode with: ${riderNames(ride)}`
          : "You posted this ride. No riders."
        : `Posted by ${ride.admin_name}.`}
    </p>
  );
}

/**
 * Props:
 *   ride          a /api/myrides ride tagged with kind "posted" | "requested"
 *   isPast        whether it is a past ride
 *   className     extra classes for the panel
 */
export default function RideDetails({
  ride,
  isPast,
  className = "",
}) {
  return (
    <div
      className={`bg-surface-subtle rounded-lg px-4 py-3 flex flex-col gap-3 ${className}`}
    >
      {isPast ? (
        <PastDetails ride={ride} />
      ) : ride.kind === "posted" ? (
        <PostedDetails ride={ride} />
      ) : (
        <RequestedDetails ride={ride} />
      )}
    </div>
  );
}
