
export const MAX_CAPACITY = 5;
export const NOTE_MAX_LENGTH = 300;

// Strips formatting from a US phone number; returns the 10 digits, or null if
// invalid. Mirrors normalize_phone_number in backend/app.py.
export const normalizePhoneNumber = (phoneNumber) => {
  let digits = phoneNumber.replace(/\D/g, "");
  if (digits.length === 11 && digits[0] === "1") digits = digits.slice(1);
  if (
    digits.length !== 10 ||
    "01".includes(digits[0]) ||
    "01".includes(digits[3])
  )
    return null;
  return digits;
};

// Formats 10 stored digits as (609) 555-1234
export const formatPhoneNumber = (digits) =>
  `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;

// 44px minimum tap targets on phones (below md); desktop is unchanged
export const tapTargetInline =
  "max-md:inline-flex max-md:items-center max-md:min-h-11";

export const bigButtonStyling2 =
  "bg-theme_medium_2 text-white px-4 py-2 rounded-md hover:bg-theme_dark_2 hover:text-white text-center max-md:min-h-11 max-md:inline-flex max-md:items-center max-md:justify-center";

export const handleShowPopupMessage = (
  setPopupMessageInfo,
  status,
  message
) => {
  setPopupMessageInfo({ status: status, message: message });
  setTimeout(() => setPopupMessageInfo({ status: "", message: "" }), 1500);
};

// airports riders commonly travel to, matched against a location's name and
// address.
// Zip codes are only used where they cover the airport alone.
const AIRPORTS = [
  {
    code: "PHL",
    city: "Philadelphia",
    short: "PHL Airport",
    name: "Philadelphia International Airport",
    match: /philadelphia international airport|\bPHL\b/i,
  },
  {
    code: "EWR",
    city: "Newark",
    short: "Newark Airport",
    name: "Newark Liberty International Airport",
    match: /newark liberty international airport|\bEWR\b|NJ 07114/i,
  },
  {
    code: "JFK",
    city: "New York JFK",
    short: "JFK Airport",
    name: "John F. Kennedy International Airport",
    match: /kennedy international airport|NY 11430/i,
  },
  {
    code: "LGA",
    city: "New York LaGuardia",
    short: "LaGuardia Airport",
    name: "LaGuardia Airport",
    match: /laguardia airport|NY 11371/i,
  },
  {
    code: "TTN",
    city: "Trenton",
    short: "Trenton Airport",
    name: "Trenton-Mercer Airport",
    match: /trenton[- ]mercer airport/i,
  },
];

// returns the airport a location ({ name, address }) is at, or null
export const getAirport = (location) => {
  if (!location) return null;
  const text = `${location.name || ""} ${location.address || ""}`;
  return AIRPORTS.find((airport) => airport.match.test(text)) || null;
};

// a short name for ride cards, e.g. "Newark Airport" instead of
// "Newark Liberty International Airport"
export const getShortPlaceName = (location) =>
  getAirport(location)?.short || location.name;

// The full name of an airport location, e.g. "Newark Liberty International
// Airport (EWR)" for airports the app knows, or the place's own name for any
// other place with "Airport" in its name. Null if the location isn't an
// airport.
export const getAirportFullName = (location) => {
  if (!location) return null;
  const airport = getAirport(location);
  if (airport) return `${airport.name} (${airport.code})`;
  const name = location.name || "";
  return /\bairport\b/i.test(name) ? name : null;
};

// converts a Google Places result into the { address, name, id } shape rides store
export const placeToLocation = (place) => ({
  address: place.formatted_address,
  name: place.name,
  id: place.place_id,
});

// used in AllRides for flipping origin/dest fields
export const flipFields = (
  origin,
  dest,
  originRef,
  destinationRef,
  setOrigin,
  setDest
) => {
  const tempOrigin = origin;

  setOrigin(dest);
  setDest(tempOrigin);

  if (originRef.current && destinationRef.current) {
    const tempOriginValue = originRef.current.value;
    originRef.current.value = destinationRef.current.value;
    destinationRef.current.value = tempOriginValue;
  }
};

// builds a Google Calendar prefilled event link for a ride (no API needed)
// event ends at the ride's arrival time and starts one hour before
export const getGoogleCalendarUrl = (ride) => {
  const toGoogleDate = (date) =>
    date
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const end = new Date(ride.arrival_time);
  const start = new Date(end.getTime() - 60 * 60 * 1000);
  const riderNames = [
    ride.admin_name,
    ...(ride.current_riders || []).map((rider) => rider[1]),
  ];
  const details = `Riders: ${riderNames.join(", ")}\n\nRide page: ${
    window.location.origin
  }/myrides`;
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: `Rideshare to ${ride.destination["name"]}`,
    dates: `${toGoogleDate(start)}/${toGoogleDate(end)}`,
    location: `${ride.origin["name"]}, ${ride.origin["address"]}`,
    details: details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
};
