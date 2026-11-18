import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import axios from "axios";

const API_URL = "https://01-30225:1010";

const usePageTracker = () => {
  const location = useLocation();
  const lastPageRef = useRef(null);

  useEffect(() => {
    // Prevent duplicate calls (React StrictMode fix)
    if (lastPageRef.current === location.pathname) return;
    lastPageRef.current = location.pathname;

    const trackPageVisit = async () => {
      try {
        await axios.post(
          `${API_URL}/api/track/visit`,
          {
            page: location.pathname,
          },
          {
            headers: {
              "Content-Type": "application/json",
            },
            timeout: 5000,
          }
        );

        
      } catch (error) {
        // Log detailed error information
        const errorDetails = {
          page: location.pathname,
          message: error.message,
          status: error.response?.status,
          responseData: error.response?.data,
          code: error.code,
        };
      
      }
    };

    trackPageVisit();
  }, [location.pathname]);
};

export default usePageTracker;
