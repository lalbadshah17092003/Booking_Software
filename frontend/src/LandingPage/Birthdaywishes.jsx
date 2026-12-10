import React, { useEffect, useState } from "react";
import axios from "axios";
import "./Birthdaywishes.css"; // ✅ import new CSS

const Birthdaywishes = ({ employeeId }) => {
  const [wishes, setWishes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!employeeId) return;
    const fetchWishes = async () => {
      try {
        const token = sessionStorage.getItem("token");
        const res = await axios.get(
          `https://apodashboard:5050/api/birthday-wishes/${employeeId}`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        setWishes(res.data);
      } catch {
        setError("Failed to load wishes.");
      } finally {
        setLoading(false);
      }
    };
    fetchWishes();
  }, [employeeId]);

  return (
    <div className="birthday-container">
      <h2 className="birthday-title">🎉 Birthday Wishes For You</h2>

      {loading && <div className="birthday-status">Loading...</div>}
      {error && <div className="birthday-error">{error}</div>}
      {!loading && wishes.length === 0 && (
        <div className="birthday-status">No wishes yet.</div>
      )}

      <ul className="birthday-list">
        {wishes.map((w) => (
          <li key={w._id} className="birthday-card">
            <div className="wish-header">
              <strong>{w.fromName}</strong>
              <span className="emp-id">({w.fromEmployeeId})</span>
            </div>
            <p className="wish-text">{w.wish}</p>
            <div className="wish-date">
              {new Date(w.createdAt).toLocaleString()}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default Birthdaywishes;
