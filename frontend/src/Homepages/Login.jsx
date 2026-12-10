import React, { useState, useContext } from "react";
import "./Login.css";
import axios from "axios";
import { useNavigate } from "react-router-dom";
import { AuthContext } from "../context/AuthContext"; // adjust path if needed
import { jwtDecode } from "jwt-decode";
import { FaUserAlt, FaLock } from 'react-icons/fa';
import imagelogin from "../styles/newwlogo.jpg";
const Login = () => {
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { setUser } = useContext(AuthContext); // 👈 this is important

  const validatePassword = (value) => {
    const passwordPattern = /^(?=.*[!@#$%^&*])(?=.{6,})/;
    return passwordPattern.test(value);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validatePassword(password)) {
      setError(
        "Invalid Password"
      );
      return;
    }

    try {
      setLoading(true);
      const response = await axios.post("https://apodashboard:5050/api/login", {
        employeeId,
        password,
      });

      const {
        token,
        role,
        requiresPasswordReset,
        employeeId: id,
      } = response.data;

      // Save session info
      sessionStorage.setItem("token", token);
      sessionStorage.setItem("role", role);
      sessionStorage.setItem("requiresPasswordReset", requiresPasswordReset);
      sessionStorage.setItem("employeeId", id);

      // Decode token and set user
      const decoded = jwtDecode(token);
      setUser(decoded);

      if (requiresPasswordReset) {
        sessionStorage.setItem("hasCompletedPasswordReset", "false");
        navigate("/newpassword");
      } else {
        navigate("/dashboard");
      }
    } catch (err) {
      if (err.response?.status === 409) {
        setError("It appears that this account is currently active on another device, or you may have forgotten to log out from a previous session.Please wait 3 minutes before attempting to log in again.We appreciate your patience.");
      } else {
        setError(
          err.response?.data?.error ||
          "An error occurred during login. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }

  };

  return (
    <div className="login-container">
      <div className="background-overlay" />
      <div className="login-content">
        <div className="login-box glass-effect">
          <div className="login-header">
            <img src={imagelogin} alt="Logo" className="login-logo" />
            <h2>Sign In</h2>
          </div>
          <form onSubmit={handleSubmit} autoComplete="off">
            <div className="input-field fade-in">
              <label htmlFor="UserID">UserID:</label>
              <span className="input-icon-wrapper">
                <FaUserAlt className="input-icon" />
                <input
                  type="text"
                  placeholder="Employee ID"
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  required
                  maxLength={6}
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
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  autoComplete="current-password"
                />
              </span>
              {error && <p className="error modern-error">{error}</p>}
            </div>
            <div className="button-login fade-in">
              <button type="submit" disabled={loading} className="modern-login-btn">
                {loading ? <span className="login-spinner"></span> : "Login"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default Login;
