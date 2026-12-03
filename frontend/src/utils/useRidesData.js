import { useCallback, useEffect, useState } from "react";
import useAutoRefresh from "./useAutoRefresh";

const fetchJson = async (url) => {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} failed: ${response.status}`);
  }
  return response.json();
};

// Loads everything Home and Ride Details need: all upcoming rides with the
// user's request statuses (/api/dashboard) and the user's own rides
// (/api/myrides). Refreshes in the background like the other pages.
export default function useRidesData() {
  const [dashboard, setDashboard] = useState(null);
  const [myRides, setMyRides] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(false); // first load failed

  // silent: refresh without showing loading or replacing data with an error
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setIsLoading(true);
      setError(false);
    }
    try {
      const [dashboardData, myRidesData] = await Promise.all([
        fetchJson("/api/dashboard"),
        fetchJson("/api/myrides"),
      ]);
      setDashboard(dashboardData);
      setMyRides(myRidesData);
      setError(false);
    } catch (err) {
      console.error("Error loading rides:", err);
      if (!silent) {
        setError(true);
      }
    }
    if (!silent) {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useAutoRefresh(() => load({ silent: true }));

  return {
    dashboard,
    myRides,
    isLoading,
    error,
    reload: load,
    refresh: () => load({ silent: true }),
  };
}
