import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import axios from "axios";
import {
  attachGlobalLoading,
  registerLoadingHandlers,
} from "./loadingBridge";

const LoadingContext = createContext(null);

export const LoadingProvider = ({ children }) => {
  const [loading, setLoading] = useState(false);
  const countRef = useRef(0);

  const showLoading = useCallback(() => {
    countRef.current += 1;
    setLoading(true);
  }, []);

  const hideLoading = useCallback(() => {
    countRef.current = Math.max(0, countRef.current - 1);
    if (countRef.current === 0) {
      setLoading(false);
    }
  }, []);

  const resetLoading = useCallback(() => {
    countRef.current = 0;
    setLoading(false);
  }, []);

  /** Run an async job under the global overlay (for non-axios work). */
  const withLoading = useCallback(
    async (fn) => {
      showLoading();
      try {
        return await fn();
      } finally {
        hideLoading();
      }
    },
    [showLoading, hideLoading]
  );

  useEffect(() => {
    registerLoadingHandlers(showLoading, hideLoading);
    attachGlobalLoading(axios);

    return () => {
      registerLoadingHandlers(() => {}, () => {});
      resetLoading();
    };
  }, [showLoading, hideLoading, resetLoading]);

  const value = useMemo(
    () => ({
      loading,
      setLoading,
      showLoading,
      hideLoading,
      resetLoading,
      withLoading,
    }),
    [loading, showLoading, hideLoading, resetLoading, withLoading]
  );

  return (
    <LoadingContext.Provider value={value}>{children}</LoadingContext.Provider>
  );
};

export const useLoading = () => {
  const context = useContext(LoadingContext);
  if (!context) {
    throw new Error("useLoading must be used within a LoadingProvider");
  }
  return context;
};

export { attachGlobalLoading } from "./loadingBridge";
