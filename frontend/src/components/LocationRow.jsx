import Autocomplete from "react-google-autocomplete";
import PlaceDetail from "./PlaceDetail";

const AUTOCOMPLETE_OPTIONS = {
  fields: ["formatted_address", "geometry", "name", "place_id"],
  types: ["establishment", "geocode"], // businesses and addresses
};

export default function LocationRow({
  id,
  label,
  placeholder,
  inputRef,
  place,
  onSelect,
  onClear,
  errorId,
  className = "",
  children,
}) {
  return (
    <div
      className={`relative flex flex-col gap-1 p-4 pr-14 md:px-6 md:py-4 md:pr-16 ${className}`}
    >
      <label
        htmlFor={id}
        className="text-mobile-small-bold md:text-desktop-small text-content-primary"
      >
        {label}
      </label>
      <Autocomplete
        id={id}
        ref={inputRef}
        apiKey={import.meta.env.VITE_GOOGLE_API_KEY}
        options={AUTOCOMPLETE_OPTIONS}
        placeholder={placeholder}
        onPlaceSelected={onSelect}
        // typing again means the chosen place no longer matches the text
        onChange={onClear}
        // Enter picks a suggestion; don't let it submit the form
        onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
        aria-invalid={errorId ? true : undefined}
        aria-describedby={errorId}
        className="w-full min-w-0 text-ellipsis bg-transparent border-0 p-0 outline-none font-display text-mobile-h3 md:text-desktop-h4 text-content-primary placeholder:text-content-placeholder"
      />
      <PlaceDetail place={place} />
      {children}
    </div>
  );
}