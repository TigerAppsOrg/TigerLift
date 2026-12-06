import { useState, useRef, useEffect } from "react";
import { Navigate, Routes, Route } from "react-router-dom";
import { ConfigProvider } from "antd";
import Home from "./pages/Home";
import RideDetails from "./pages/RideDetails";
import MyRides from "./pages/MyRides";
import Profile, { PersonalInformation } from "./pages/Profile";
import ScheduleRide from "./pages/ScheduleRide";
import NotFound from "./pages/NotFound";
import Navbar from "./components/Navbar";
import LoggedOutNav from "./components/LoggedOutNav";
import tailwindConfig from "../tailwind.config.js";
import LoadingIcon from "./components/LoadingIcon";
import DateTimePicker from "./components/DateTimePicker";
import LocationRow from "./components/LocationRow";
import Button from "./components/Button";
import switchIcon from "./assets/figma/switch.svg";
import chevronDown from "./assets/figma/chevron-down.svg";
import carFront from '/car_front.webp'
import carEnd from '/car_end.webp'
import { flipFields } from "./utils/utils";

const DATE_FORMAT = ["ddd, MMM D", "M/D/YYYY", "YYYY-MM-DD"];
const SEARCH_ERROR_ID = "search-error";

// Only block a search with nothing filled in.
const validate = ({ origin, destination, date, time }) => {
  const errors = {};
  if (!origin?.place_id && !destination?.place_id && !date && !time)
    errors.search = "Enter a place, date, or time to search.";
  return errors;
};

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [origin, setOrigin] = useState(null);
  const [destination, setDestination] = useState(null);
  const [date, setDate] = useState(null);
  const [time, setTime] = useState(null);
  const [errors, setErrors] = useState({});

  const originRef = useRef(null);
  const destinationRef = useRef(null);

  // checks if user is logged in
  useEffect(() => {
    fetch(`/api/isloggedin`)
      .then((res) => res.json())
      .then((data) => {
        if (data.is_logged_in !== false) {
          setUser(data.user_info);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const clearSearchError = () => setErrors({});

  const swapPlaces = () => {
    flipFields(
      origin,
      destination,
      originRef,
      destinationRef,
      setOrigin,
      setDestination,
    );
  };

  const submit = (event) => {
    event?.preventDefault();

    const found = validate({ origin, destination, date, time });
    setErrors(found);
    if (Object.keys(found).length > 0) {
      // Put the cursor in the first field so they can start typing.
      originRef.current?.focus();
      return;
    }

    const params = new URLSearchParams();
    if (origin?.place_id) {
      params.set("origin", origin.place_id);
      if (origin.name) params.set("origin_name", origin.name);
    }
    if (destination?.place_id) {
      params.set("destination", destination.place_id);
      if (destination.name) params.set("destination_name", destination.name);
    }
    if (date) params.set("date", date.format("YYYY-MM-DD"));
    if (time) params.set("time", time.format("HH:mm"));

    // Where to land after login: the rides page with the search attached.
    const target = `/allrides?${params}`;
    // Leave the React app for the backend's CAS login, carrying the target.
    window.location.href = `/api/login?next=${encodeURIComponent(target)}`;
  };

  if (loading) {
    return <LoadingIcon />;
  }

  return (
    <ConfigProvider
      theme={{
        components: {
          DatePicker: {
            hoverBorderColor: tailwindConfig.theme.extend.colors.theme_medium_1,
            activeBorderColor:
              tailwindConfig.theme.extend.colors.theme_medium_1,
            activeShadow: "none",
            cellRangeBorderColor:
              tailwindConfig.theme.extend.colors.theme_medium_1,
          },
        },
      }}
    >
      <div className="flex flex-col h-full">
        {user ? (
          <div className="h-full">
            <Navbar user_info={user} />
            {/* On mobile the nav is a fixed bottom tab bar; pad the page so
                its last content clears the bar and the create button's
                32px overhang. */}
            <main className="pb-[calc(theme(spacing.tabbar)+theme(spacing.8))] md:pb-0">
              <Routes>
                <Route path="/" element={<Navigate to="/allrides" replace />} />
                <Route path="/allrides" element={<Home user_info={user} />} />
                <Route path="/rides/:rideId" element={<RideDetails />} />
                <Route path="/myrides" element={<MyRides />} />
                <Route
                  path="/schedule"
                  element={<ScheduleRide user={user} />}
                />
                <Route path="/profile" element={<Profile />} />
                <Route
                  path="/profile/personal"
                  element={<PersonalInformation />}
                />
                <Route path="/*" element={<NotFound />} />
              </Routes>
            </main>
          </div>
        ) : (
          <div className="min-h-screen flex flex-col">
            <LoggedOutNav />
            <main className="relative flex-1 min-h-0 overflow-y-auto grid place-items-center px-gutter-mobile md:px-gutter">
              <div>
                <img className="absolute right-0 bottom-4 w-1/4 max-w-sm h-auto hidden lg:block" src={carFront} />
                <img className="absolute left-0 bottom-4 w-1/4 max-w-sm h-auto hidden lg:block" src={carEnd} />
              </div>
              <div className="w-full max-w-xl py-10">
                <p className="font-sans text-center text-mobile-subhead md:text-desktop-subhead">
                  Welcome to Tigerlift
                </p>
                <h1 className="font-display text-center text-mobile-h1 md:text-desktop-h1">
                  Where would you like to go?
                </h1>

                <form
                  noValidate
                  onSubmit={submit}
                  className="flex flex-col items-center gap-6 p-8"
                >
                  <DateTimePicker
                    className="lift-picker"
                    date={date}
                    setDate={(value) => {
                      setDate(value);
                      clearSearchError();
                    }}
                    time={time}
                    setTime={(value) => {
                      setTime(value);
                      clearSearchError();
                    }}
                    datePlaceholder="Date"
                    timePlaceholder="Time"
                    dateId="search-date"
                    timeId="search-time"
                    status={errors.search ? "error" : undefined}
                    suffixIcon={
                      <img src={chevronDown} alt="" width="24" height="24" />
                    }
                    dateProps={{
                      "aria-label": "Date",
                      format: DATE_FORMAT,
                      popupClassName: "lift-picker-popup",
                    }}
                    timeProps={{
                      "aria-label": "Time",
                      popupClassName: "lift-picker-popup",
                    }}
                  />

                  <div
                    className={`w-full bg-surface rounded-lg ${
                      errors.search
                        ? "border-2 border-status-danger"
                        : "border border-line-strong"
                    }`}
                  >
                    <LocationRow
                      id="search-origin"
                      label="From"
                      placeholder="Where from?"
                      inputRef={originRef}
                      place={origin}
                      onSelect={(place) => {
                        setOrigin(place);
                        clearSearchError();
                      }}
                      onClear={() => origin && setOrigin(null)}
                      errorId={errors.search ? SEARCH_ERROR_ID : undefined}
                    />
                    <LocationRow
                      id="search-destination"
                      label="To"
                      placeholder="Where to?"
                      inputRef={destinationRef}
                      place={destination}
                      onSelect={(place) => {
                        setDestination(place);
                        clearSearchError();
                      }}
                      onClear={() => destination && setDestination(null)}
                      errorId={errors.search ? SEARCH_ERROR_ID : undefined}
                      className="border-t border-line"
                    >
                      <button
                        type="button"
                        onClick={swapPlaces}
                        aria-label="Swap origin and destination"
                        className="absolute top-0 right-1 md:right-4 -translate-y-1/2 flex items-center justify-center size-11 md:size-8 rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-line-inverse"
                      >
                        <span className="flex items-center justify-center size-8 p-1 rounded-full bg-fill-accent hover:bg-fill-accent-pressed">
                          <img src={switchIcon} alt="" width="24" height="24" />
                        </span>
                      </button>
                    </LocationRow>
                  </div>

                  {errors.search && (
                    <p
                      id={SEARCH_ERROR_ID}
                      role="alert"
                      className="text-mobile-small text-status-danger-text"
                    >
                      {errors.search}
                    </p>
                  )}

                  <Button
                    variant="primary"
                    type="submit"
                    className="max-md:h-11"
                  >
                    Search
                  </Button>
                </form>
              </div>
            </main>
          </div>
        )}
      </div>
    </ConfigProvider>
  );
}

export default App;