// Edit existing simplified IT request via PUT (requestNumber in URL)
import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import "./ITRequestDetails.css";

const BASE_URL = "https://apodashboard:5050";

const ITRequestEdit = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [reason, setReason] = useState("");
  const [success, setSuccess] = useState(false);

  const currentUser = {
    employeeId: localStorage.getItem("employeeId"),
    name: localStorage.getItem("userName"),
    role: localStorage.getItem("userRole") || "employee",
  };

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetch(`${BASE_URL}/api/simplified-it-request/${id}`, {
      headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
    })
      .then((res) => {
        if (!res.ok) throw new Error("Failed to load request");
        return res.json();
      })
      .then((data) => {
        if (!cancelled) setRequest(data.data || data);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!reason.trim()) {
      setError("Modification reason is required.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`${BASE_URL}/api/simplified-it-request/${id}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          reason: reason.trim(),
          modifiedByEmployeeId: currentUser.employeeId,
          modifiedByName: currentUser.name,
          modifiedByRole: currentUser.role,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Update failed");
      setSuccess(true);
      setTimeout(() => navigate(`/it-requests/${id}`), 1500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="request-details-container" style={{ padding: "2rem", textAlign: "center" }}>
        <p>Loading request...</p>
      </div>
    );
  }

  if (error && !request) {
    return (
      <div className="request-details-container" style={{ padding: "2rem" }}>
        <p style={{ color: "#d32f2f" }}>{error}</p>
        <button type="button" className="request-button request-button-outline" onClick={() => navigate("/it-requests")}>
          Back to list
        </button>
      </div>
    );
  }

  return (
    <div className="request-details-container" style={{ maxWidth: 640, margin: "0 auto", padding: "2rem" }}>
      <div style={{ marginBottom: "1.5rem", display: "flex", alignItems: "center", gap: "1rem" }}>
        <button type="button" className="request-button request-button-outline" onClick={() => navigate(`/it-requests/${id}`)}>
          ← Back to request
        </button>
      </div>
      <h2 style={{ marginBottom: "0.5rem" }}>Edit Request</h2>
      <p style={{ color: "#666", marginBottom: "1.5rem" }}>
        Request: <strong>{request?.requestNumber}</strong> — {request?.firstName} {request?.lastName}
      </p>
      {success && <p style={{ color: "#2e7d32", marginBottom: "1rem" }}>Request updated successfully. Redirecting...</p>}
      {error && <p style={{ color: "#d32f2f", marginBottom: "1rem" }}>{error}</p>}
      <form onSubmit={handleSubmit}>
        <label className="request-dialog-label" style={{ display: "block", marginBottom: "0.5rem" }}>
          Modification reason *
        </label>
        <textarea
          className="request-dialog-textarea"
          rows={4}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          required
          disabled={saving}
          style={{ width: "100%", marginBottom: "1rem" }}
        />
        <div style={{ display: "flex", gap: "0.75rem" }}>
          <button type="submit" className="request-dialog-button request-dialog-button-approve" disabled={saving}>
            {saving ? "Saving..." : "Save changes"}
          </button>
          <button type="button" className="request-dialog-button request-dialog-button-cancel" onClick={() => navigate(`/it-requests/${id}`)} disabled={saving}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
};

export default ITRequestEdit;
