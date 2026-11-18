import React from "react";
import { useLoading } from "./context/LoadingContext";
import logo from "./styles/only_logo.png";
import "./GlobalLoadingOverlay.css";

const GlobalLoadingOverlay = () => {
  const { loading } = useLoading();

  if (!loading) return null;

  return (
    <div
      className="global-loader-overlay"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label="Loading"
    >
      <div className="global-loader-container">
        <div className="loader-logo-wrapper">
          <img src={logo} alt="Apothecon" className="loader-logo" />
          <div className="loader-ring" aria-hidden="true" />
        </div>
        <p className="loader-tagline">Good to Great</p>
        <div className="loader-dots" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      </div>
    </div>
  );
};

export default GlobalLoadingOverlay;
