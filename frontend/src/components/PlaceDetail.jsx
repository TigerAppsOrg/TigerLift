import { getAirport, getAirportFullName, placeToLocation } from "../utils/utils";

// Under a chosen place: the airport's full name (so PHL and EWR are hard to
// confuse) or the place's address. When the field already shows the
// airport's name, the line adds its code and address instead of repeating it.
export default function PlaceDetail({ place }) {
  if (!place?.place_id) return null;
  const location = placeToLocation(place);
  const airportName = getAirportFullName(location);
  const nameShown =
    airportName &&
    place.name &&
    airportName.toLowerCase().includes(place.name.toLowerCase());
  const code = getAirport(location)?.code;
  const text = !airportName
    ? place.formatted_address
    : nameShown
      ? [code, place.formatted_address].filter(Boolean).join(" · ")
      : airportName;
  return (
    <p className="flex items-center gap-1 text-mobile-small md:text-desktop-small text-content-secondary">
      {airportName && (
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="currentColor"
          className="size-4 shrink-0"
          aria-hidden="true"
        >
          <path d="M21 16v-2l-8-5V3.5a1.5 1.5 0 0 0-3 0V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
        </svg>
      )}
      <span className="min-w-0">{text}</span>
    </p>
  );
}