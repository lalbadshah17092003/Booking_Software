import React, { useState, useContext, useEffect, useRef } from "react";
import "./Login2.css";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { jwtDecode } from "jwt-decode";
import { FaUserAlt, FaLock, FaHistory } from "react-icons/fa";
import { MdLockClock } from "react-icons/md";
import { RiShieldKeyholeFill } from "react-icons/ri";
import imagelogin from "../../styles/newwlogo.jpg";

const Login2 = () => {
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [warning, setWarning] = useState("");
  const [loading, setLoading] = useState(false);
  const [failedAttempts, setFailedAttempts] = useState(0);
  const navigate = useNavigate();
  const { setUser } = useContext(AuthContext);
  const particleContainerRef = useRef(null);

  const shimmerRef = useRef(null);
  // Particle Effect Generator
  useEffect(() => {
    const createParticles = () => {
      if (!particleContainerRef.current) return;

      const container = particleContainerRef.current;
      const particleCount = 30;

      for (let i = 0; i < particleCount; i++) {
        const particle = document.createElement("div");
        particle.className = "lp-particle";

        // Random properties
        const size = Math.random() * 10 + 5;
        const posX = Math.random() * 100;
        const duration = Math.random() * 20 + 10;
        const delay = Math.random() * 5;

        particle.style.width = `${size}px`;
        particle.style.height = `${size}px`;
        particle.style.left = `${posX}%`;
        particle.style.animationDuration = `${duration}s`;
        particle.style.animationDelay = `${delay}s`;
        particle.style.opacity = Math.random() * 0.3 + 0.1;

        // Random gradient background
        particle.style.background = `
          radial-gradient(
            circle at 30% 30%,
            rgba(255, 255, 255, 0.3),
            rgba(168, 237, 234, 0.2)
          )
        `;

        container.appendChild(particle);
      }
    };

    createParticles();

    return () => {
      if (particleContainerRef.current) {
        particleContainerRef.current.innerHTML = "";
      }
    };
  }, []);

  const isLocked = failedAttempts >= 3;

  useEffect(() => {
    setFailedAttempts(0);
    setError("");
    setWarning("");
  }, [employeeId]);

  // Clear session on mount
  useEffect(() => {
    const hasActiveSession = sessionStorage.getItem("token");
    if (!hasActiveSession) {
      sessionStorage.clear();
    }
  }, []);

  // Error formatting
  const formatErrorMessage = (errorMessage) => {
    const errorMap = {
      "Invalid Employee ID or password": "Incorrect credentials",
      "Already logged in elsewhere": "Active session detected",
      "Account is deactivated": "Account deactivated",
      "Too many login attempts": "Too many attempts",
    };
    return errorMap[errorMessage] || errorMessage;
  };

  // Login handler
  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setWarning("");

    if (!employeeId.trim()) {
      setError("Employee ID is required");
      return;
    }

    let timeoutId;

    try {
      setLoading(true);

      const controller = new AbortController();
      timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await axios.post(
        "https://apodashboard:5050/api/login2",
        { employeeId, password },
        {
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
        },
      );

      clearTimeout(timeoutId);

      const {
        token,
        roles,
        requiresPasswordReset,
        employeeId: id,
        firstName,
        lastName,
      } = response.data;

      if (!token) throw new Error("No authentication token received");

      // Save session
      sessionStorage.setItem("token", token);
      sessionStorage.setItem("roles", JSON.stringify(roles));
      sessionStorage.setItem("requiresPasswordReset", requiresPasswordReset);
      sessionStorage.setItem("employeeId", id);
      sessionStorage.setItem(
        "userName",
        `${firstName || ""} ${lastName || ""}`.trim(),
      );
      sessionStorage.setItem("loginTime", new Date().toISOString());

      setFailedAttempts(0);

      // Set user context
      try {
        const decoded = jwtDecode(token);
        setUser(decoded);
      } catch (decodeErr) {
        setUser({ employeeId: id, roles });
      }

      // Navigation
      if (requiresPasswordReset) {
        sessionStorage.setItem("hasCompletedPasswordReset", "false");
        navigate("/newpassword2", {
          state: { employeeId: id, requiresForcedReset: true },
        });
      } else {
        navigate("/it-annexure-approval-dasboard", {
          replace: true,
          state: { freshLogin: true },
        });
      }
    } catch (err) {
      if (timeoutId) clearTimeout(timeoutId);

      if (err.code === "ERR_CANCELED" || err.name === "AbortError") {
        setError("Request timeout. Check your connection.");
        return;
      }

      if (err.response) {
        const status = err.response.status;
        const backendError = err.response.data?.error || "";

        switch (status) {
          case 400:
            setFailedAttempts((prev) => {
              const next = prev + 1;
              const attemptsRemaining = 3 - next;

              if (attemptsRemaining > 0) {
                setError(
                  `${formatErrorMessage(backendError)} (Invalid Password - ${attemptsRemaining} attempt${attemptsRemaining > 1 ? "s" : ""} left)`,
                );
              } else {
                setError("Account locked for 15 minutes");
              }

              return next;
            });
            break;

          case 423:
            const lockedUntil = err.response.data?.lockedUntil;
            const timeLeft = err.response.data?.timeLeftMinutes;
            setError(
              <div className="lp-error-box lp-error-locked">
                <div className="lp-error-content">
                  <MdLockClock className="lp-error-icon" />
                  <div className="lp-error-text">
                    Account temporarily locked
                    <small>
                      {lockedUntil
                        ? `Available at ${new Date(lockedUntil).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
                        : `Wait ${timeLeft || 15} minutes`}
                    </small>
                  </div>
                </div>
              </div>,
            );
            break;

          case 403:
            setError(
              <div className="lp-error-box lp-error-deactivated">
                <div className="lp-error-content">
                  <RiShieldKeyholeFill className="lp-error-icon" />
                  <div className="lp-error-text">
                    Account deactivated
                    <small>Contact administrator for reactivation</small>
                  </div>
                </div>
              </div>,
            );
            break;

          case 409:
            setError(
              <div className="lp-error-box lp-error-duplicate">
                <div className="lp-error-content">
                  <FaHistory className="lp-error-icon" />
                  <div className="lp-error-text">
                    Active session detected
                    <small>Wait 3 minutes or contact IT support</small>
                  </div>
                </div>
              </div>,
            );
            break;

          case 429:
            setError("Too many requests. Please wait.");
            break;

          case 500:
            setError("Server error. Try again later.");
            break;

          default:
            setError(formatErrorMessage(backendError));
        }
      } else if (err.request) {
        setError("Network error. Check connection.");
      } else {
        setError("Login failed");
      }
    } finally {
      setLoading(false);
    }
  };

  // Enter key handler
  const handleKeyPress = (e) => {
    if (e.key === "Enter" && !loading) {
      handleSubmit(e);
    }
  };

  return (
    <div className="login2-container">
      {/* Background Elements */}
      <div ref={particleContainerRef} className="l3-particle-container" />
      <div className="l3-background-glow" />
      <div className="l3-shimmer-effect" ref={shimmerRef} />
      <div className="background-overlay" />
      <div className="login-content">
        <div className="login2-box glass-effect">
          <div className="login-header">
            <img src={imagelogin} alt="Logo" className="login-logo" />
            <h2>Sign In</h2>
          </div>
          <form
            onSubmit={handleSubmit}
            autoComplete="off"
            onKeyPress={handleKeyPress}
          >
            <div className="input-field fade-in">
              <label htmlFor="UserID">UserID:</label>
              <span className="input-icon-wrapper">
                <FaUserAlt className="input-icon" />
                <input
                  type="text"
                  placeholder="Employee ID"
                  value={employeeId}
                  onChange={(e) => {
                    const value = e.target.value;
                    setEmployeeId(value);
                    if (error) setError("");
                  }}
                  required
                  maxLength={6}
                  disabled={loading}
                  autoFocus
                />
              </span>
            </div>
            <div className="input-field fade-in">
              <label htmlFor="password">Password:</label>
              <span className="input-icon-wrapper">
                <FaLock className="input-icon" />
                <input
                  type="password"
                  id="password"
                  name="password"
                  placeholder="Password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (error) setError("");
                  }}
                  required
                  disabled={loading}
                  autoComplete="current-password"
                />
              </span>
              <div className="lp-input-focus-line"></div>
              {error && <p className="error modern-error">{error}</p>}
            </div>

            <div className="button-login fade-in">
              <button
                type="submit"
                disabled={loading || isLocked}
                className="modern-login-btn"
              >
                {loading ? <span className="login-spinner"></span> : "Login"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Login2;
