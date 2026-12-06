import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "./Button";
import EmptyState from "./lift/EmptyState";
import ErrorBanner from "./lift/ErrorBanner";
import RideRequestCard from "./lift/RideRequestCard";
import { SkeletonBlock } from "./lift/RideCardSkeleton";
import bellIcon from "../assets/figma/bell.svg";
import { respondToRequest } from "../utils/rideApi";
import {
  notifyRidesChanged,
  RIDES_CHANGED_EVENT,
} from "../utils/useRidesData";
import useLockBodyScroll from "../utils/useLockBodyScroll";
import useIsMobile from "../utils/useIsMobile";

const TABS = [
  { id: "all", label: "All" },
  { id: "requests", label: "Requests" },
  { id: "rides", label: "Rides" },
];

// Poster-facing alerts about others joining (or canceling a join request).
const isRequestNotif = (notif) =>
  notif.subject.includes("requested to join your Rideshare") ||
  notif.subject.includes("canceled their request");

const isActionableJoinRequest = (notif) =>
  notif.subject.includes("requested to join your Rideshare");

const formatNotifTime = (iso) =>
  new Date(iso).toLocaleString("en-US", {
    month: "numeric",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "numeric",
    hour12: true,
  });

const displaySubject = (subject) => subject.replace(/^🚗\s*/, "");

function AlertsSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-1">
      <span className="sr-only">Loading notifications</span>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <div key={i} aria-hidden="true" className="flex items-center gap-3 py-3">
          <SkeletonBlock className="size-10 shrink-0 rounded-full" />
          <div className="flex flex-col gap-2 flex-1 min-w-0">
            <SkeletonBlock className="w-[220px] max-w-full h-3.5" />
            <SkeletonBlock className="w-[140px] max-w-full h-2.5" />
          </div>
          <SkeletonBlock className="w-10 h-2.5 shrink-0" />
        </div>
      ))}
    </div>
  );
}

function AlertsEmpty({ tab }) {
  const body =
    tab === "requests"
      ? "No join requests right now."
      : tab === "rides"
        ? "No ride updates right now."
        : "Ride requests and updates about your rides will show up here.";
  return (
    <EmptyState
      container="none"
      size="mobile"
      icon={bellIcon}
      title={tab === "all" ? "No alerts yet" : "You're all caught up"}
      body={body}
      className="max-md:flex-1"
    />
  );
}

function SectionHeading({ id, children }) {
  return (
    <h3
      id={id}
      className="text-desktop-small font-semibold text-content-secondary uppercase tracking-wide pb-2"
    >
      {children}
    </h3>
  );
}

function NotifRow({ notif, onOpen }) {
  const isUnread = notif.status !== "read";
  return (
    <li>
      <button
        type="button"
        onClick={() => onOpen(notif)}
        className={`w-full text-left rounded-control p-3 transition-colors hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-inverse ${
          isUnread ? "" : "opacity-50"
        }`}
      >
        <p className="text-desktop-body font-semibold text-content-primary">
          {displaySubject(notif.subject)}
        </p>
        <p className="text-desktop-small text-content-secondary mt-1 line-clamp-3">
          {notif.message}
        </p>
        <p className="text-desktop-small text-content-placeholder mt-2">
          {formatNotifTime(notif.notification_time)}
        </p>
      </button>
      <hr className="border-line-subtle" />
    </li>
  );
}

// Find the pending rider on a posted ride that matches this join-request alert.
function matchPendingRider(notif, postedRides) {
  if (!notif.ride_id || !postedRides) return null;
  const ride = postedRides.find((r) => r.id === notif.ride_id);
  if (!ride) return null;
  const rider = (ride.requested_riders || []).find(([, fullName]) =>
    notif.subject.includes(fullName)
  );
  if (!rider) return null;
  const [netid, fullName, , note] = rider;
  return { ride, netid, fullName, note };
}

export default function NotificationsModal({
  id,
  isOpen,
  isLoading,
  error,
  onRetry,
  onClose,
  new_notifs,
  past_notifs,
  handleReadNotif,
  markAllRead,
  clearAll,
  fetchNotifs,
}) {
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const panelRef = useRef(null);
  const headingId = `${id}-title`;
  const tablistId = `${id}-tabs`;
  const [tab, setTab] = useState("all");
  const [postedRides, setPostedRides] = useState(null);
  const [respondingTo, setRespondingTo] = useState(null);
  const [actionError, setActionError] = useState(null);

  useLockBodyScroll(isOpen && isMobile);

  useEffect(() => {
    if (isOpen) panelRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;

    let cancelled = false;
    const load = async () => {
      try {
        const response = await fetch("/api/myrides");
        if (!response.ok) throw new Error("Failed to load rides");
        const data = await response.json();
        if (!cancelled) {
          setPostedRides(data.upcoming_posted_rides || []);
        }
      } catch (err) {
        console.error(err);
        if (!cancelled) setPostedRides([]);
      }
    };
    load();

    const onRidesChanged = () => load();
    window.addEventListener(RIDES_CHANGED_EVENT, onRidesChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(RIDES_CHANGED_EVENT, onRidesChanged);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setActionError(null);
      setRespondingTo(null);
      setTab("all");
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const allNotifs = [...new_notifs, ...past_notifs];
  const requestItems = [];
  const rideNotifs = [];

  for (const notif of allNotifs) {
    if (isRequestNotif(notif)) {
      const pending =
        isActionableJoinRequest(notif) && postedRides !== null
          ? matchPendingRider(notif, postedRides)
          : isActionableJoinRequest(notif) && postedRides === null
            ? undefined // still loading
            : null;
      requestItems.push({ notif, pending });
    } else {
      rideNotifs.push(notif);
    }
  }

  const showRequests = tab === "all" || tab === "requests";
  const showRides = tab === "all" || tab === "rides";
  const visibleRequests = showRequests ? requestItems : [];
  const visibleRides = showRides ? rideNotifs : [];
  const isEmpty =
    !isLoading &&
    !error &&
    visibleRequests.length === 0 &&
    visibleRides.length === 0;

  const openRide = (notif) => {
    onClose();
    handleReadNotif(notif);
    navigate(notif.ride_id ? `/myrides?ride=${notif.ride_id}` : "/myrides");
  };

  const handleRespond = async (notif, pending, action) => {
    if (!pending) return;
    const key = `${pending.ride.id}:${pending.netid}`;
    setRespondingTo(key);
    setActionError(null);
    const result = await respondToRequest(pending.ride, pending.netid, action);
    if (!result.success) {
      setActionError(result.message || "Couldn't update that request.");
      setRespondingTo(null);
      return;
    }
    notifyRidesChanged();
    await fetchNotifs?.(true);
    setRespondingTo(null);
  };

  return (
    <div>
      <div
        className="hidden md:block fixed inset-0 z-20 bg-surface-scrim opacity-40 h-full"
        onClick={handleBackdropClick}
      />
      <div
        id={id}
        ref={panelRef}
        role="dialog"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="z-[25] fixed inset-0 flex flex-col md:absolute md:inset-auto md:w-[360px] md:top-[79px] md:right-[128px] md:h-[480px] bg-surface text-content-primary md:rounded-control border-line md:border shadow-elevation-3 focus:outline-none"
      >
        <div className="flex justify-between items-center gap-3 px-4 pt-4">
          <h2
            id={headingId}
            className="text-mobile-subhead md:text-desktop-subhead font-display text-content-primary"
          >
            Alerts
          </h2>
          <div className="flex flex-wrap justify-end gap-x-4 gap-y-1 shrink-0">
            <Button
              onClick={markAllRead}
              className="!px-0 !py-0 text-content-primary hover:text-content-primary underline-offset-2 hover:underline text-desktop-small whitespace-nowrap"
            >
              Mark all as read
            </Button>
            <Button
              onClick={clearAll}
              className="!px-0 !py-0 text-content-primary hover:text-content-primary underline-offset-2 hover:underline text-desktop-small whitespace-nowrap"
            >
              Clear
            </Button>
          </div>
        </div>

        <div
          id={tablistId}
          role="tablist"
          aria-label="Alert filters"
          className="flex gap-4 px-4 mt-3 border-b border-line-subtle"
        >
          {TABS.map(({ id: tabId, label }) => {
            const selected = tab === tabId;
            return (
              <button
                key={tabId}
                type="button"
                role="tab"
                id={`${id}-tab-${tabId}`}
                aria-selected={selected}
                aria-controls={`${id}-panel`}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(tabId)}
                className={`pb-2 text-desktop-small whitespace-nowrap border-b-2 -mb-px transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-inverse ${
                  selected
                    ? "border-content-primary text-content-primary font-semibold"
                    : "border-transparent text-content-secondary hover:text-content-primary"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        <div
          id={`${id}-panel`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${tab}`}
          className="p-4 pb-[calc(theme(spacing.tabbar)+theme(spacing.10))] md:pb-4 overflow-y-auto flex-1 min-h-0 w-full"
        >
          {isLoading ? (
            <AlertsSkeleton />
          ) : error ? (
            <ErrorBanner message={error} onRetry={onRetry} />
          ) : isEmpty ? (
            <AlertsEmpty tab={tab} />
          ) : (
            <div className="flex flex-col gap-6">
              {actionError && (
                <ErrorBanner
                  message={actionError}
                  onRetry={() => setActionError(null)}
                  retryLabel="Dismiss"
                />
              )}

              {visibleRequests.length > 0 && (
                <section aria-labelledby={`${id}-requests`}>
                  {tab === "all" && (
                    <SectionHeading id={`${id}-requests`}>
                      Requests
                    </SectionHeading>
                  )}
                  <ul className="flex flex-col gap-3">
                    {visibleRequests.map(({ notif, pending }) => {
                      const isUnread = notif.status !== "read";
                      // pending === undefined: rides still loading for an actionable join
                      if (pending === undefined) {
                        return (
                          <li key={notif.id}>
                            <div className="animate-pulse h-24 bg-surface-subtle rounded-lg" />
                          </li>
                        );
                      }
                      if (pending) {
                        return (
                          <li
                            key={notif.id}
                            className={isUnread ? "" : "opacity-50"}
                          >
                            <RideRequestCard
                              ride={pending.ride}
                              fullName={pending.fullName}
                              note={pending.note}
                              compact
                              showRide
                              isResponding={
                                respondingTo ===
                                `${pending.ride.id}:${pending.netid}`
                              }
                              disabled={
                                respondingTo !== null &&
                                respondingTo !==
                                  `${pending.ride.id}:${pending.netid}`
                              }
                              onRespond={(action) =>
                                handleRespond(notif, pending, action)
                              }
                            />
                          </li>
                        );
                      }
                      return (
                        <NotifRow
                          key={notif.id}
                          notif={notif}
                          onOpen={openRide}
                        />
                      );
                    })}
                  </ul>
                </section>
              )}

              {visibleRides.length > 0 && (
                <section aria-labelledby={`${id}-rides`}>
                  {tab === "all" && (
                    <SectionHeading id={`${id}-rides`}>Rides</SectionHeading>
                  )}
                  <ul className="flex flex-col">
                    {visibleRides.map((notif) => (
                      <NotifRow
                        key={notif.id}
                        notif={notif}
                        onOpen={openRide}
                      />
                    ))}
                  </ul>
                </section>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
