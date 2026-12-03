import { useCallback, useEffect, useState } from "react";

// Loads the signed-in student's profile from /api/profile: netid,
// display_name, email, phone_number, class_year and rides_completed.
// save({ phone_number, class_year }) resolves to the server's
// { success, message }, and updates the profile when it succeeds.
export default function useProfile() {
  const [profile, setProfile] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/profile");
      if (!response.ok) {
        throw new Error(`/api/profile failed: ${response.status}`);
      }
      setProfile(await response.json());
    } catch (err) {
      console.error("Error loading profile:", err);
      setError(
        "We couldn't load your profile. Check your connection and try again."
      );
    }
    setIsLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = async (fields) => {
    try {
      const response = await fetch("/api/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      const result = await response.json();
      if (result.success && result.profile) {
        setProfile(result.profile);
      }
      return result;
    } catch (err) {
      console.error("Error saving profile:", err);
      return {
        success: false,
        message: "Couldn't save. Check your connection and try again.",
      };
    }
  };

  return { profile, isLoading, error, reload: load, save };
}

// 2028 -> "’28"
export const formatClassYear = (year) =>
  year ? `’${String(year).slice(-2)}` : null;
