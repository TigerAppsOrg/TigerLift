import Button from "../Button";
import avatar from "../../assets/figma/avatar.svg";
import { getShortPlaceName } from "../../utils/utils";
import { formatRideDay, formatRideTime, getSeatsOpen } from "../../utils/rides";

// A pending request to join the user's ride, from the Figma "Ride Request"
// component (node 134:1140, State=Pending). Accept and Deny call
// onRespond("accept" | "reject"). Accept/Deny use the Request Card success
// and danger button variants (node 132:1596). The design's class year /
// college and "10m ago" aren't stored yet, so they're left out. `disabled`
// blocks both buttons while another request on the page is being answered.
export default function RideRequestCard({
  ride,
  fullName,
  note,
  onRespond,
  isResponding = false,
  disabled = false,
  showRide = true,
  compact = false,
}) {
  const seatsOpen = getSeatsOpen(ride);
  const isFull = seatsOpen === 0;

  return (
    <div
      className={`bg-surface border border-line rounded-lg flex flex-col ${
        compact ? "gap-3 p-3" : "gap-5 p-6"
      }`}
    >
      <div className="flex items-center gap-3">
        <img
          src={avatar}
          alt=""
          width={compact ? 40 : 48}
          height={compact ? 40 : 48}
          className="shrink-0"
        />
        <p
          className={`font-semibold text-content-primary min-w-0 break-words ${
            compact
              ? "text-mobile-body md:text-desktop-body"
              : "text-subhead-m md:text-subhead"
          }`}
        >
          {fullName} wants to join your ride
        </p>
      </div>

      {showRide && (
        <div className="bg-surface-subtle rounded-lg px-4 py-3 flex items-center gap-3">
          <div className="flex flex-col gap-0.5 min-w-0 flex-1">
            <p className="text-desktop-small font-medium text-content-secondary">
              YOUR RIDE
            </p>
            <p className="font-semibold text-mobile-body md:text-desktop-body break-words text-content-primary">
              {getShortPlaceName(ride.origin)} →{" "}
              {getShortPlaceName(ride.destination)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-0.5 text-desktop-small font-medium shrink-0 text-content-primary">
            <p>
              {formatRideDay(ride.arrival_time).split(" • ")[0]} •{" "}
              {formatRideTime(ride.arrival_time)}
            </p>
            <p className="text-content-secondary">
              {seatsOpen} of {ride.max_capacity} seats left
            </p>
          </div>
        </div>
      )}

      {note && (
        <p className="break-words text-mobile-body md:text-desktop-body text-content-primary">
          “{note}”
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3 min-h-[42px]">
        <Button
          variant="success"
          className={compact ? "px-4 py-2" : "px-8 py-4"}
          onClick={() => onRespond("accept")}
          loading={isResponding}
          disabled={disabled || isFull}
          aria-label={`Accept ${fullName}`}
        >
          Accept
        </Button>
        <Button
          variant="danger"
          className={compact ? "px-4 py-2" : "px-4 self-stretch"}
          onClick={() => onRespond("reject")}
          loading={isResponding}
          disabled={disabled}
          aria-label={`Deny ${fullName}`}
        >
          Deny
        </Button>
        {isFull && (
          <p className="text-desktop-small text-content-secondary">
            Your ride is full. Remove a rider or add seats in My Rides to
            accept.
          </p>
        )}
      </div>
    </div>
  );
}
