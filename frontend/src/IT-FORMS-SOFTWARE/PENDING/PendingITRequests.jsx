import React, { useEffect, useState } from "react";
import "./PendingHRRequests.css";
import ModifyRequestModal from "./ModifyRequestModal";
import ModifyAssetModal from "./ModifyAssetModal";
import Timeline from "./Timeline";
import StatusDialog from "../components/StatusDialog";

const PendingITRequests = () => {
  const [requests, setRequests] = useState([]); // HR Requests
  const [assetRequests, setAssetRequests] = useState([]); // Asset Requests
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [remarks, setRemarks] = useState({});
  const [auditLogs, setAuditLogs] = useState({});

  const [showModal, setShowModal] = useState(false); // HR modify modal
  const [showAssetModal, setShowAssetModal] = useState(false); // Asset modify modal
  const [editData, setEditData] = useState({});
  const [editId, setEditId] = useState(null);
  const [processing, setProcessing] = useState(false);

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditReqId, setAuditReqId] = useState(null);
  const [selectedAuditRequest, setSelectedAuditRequest] = useState(null);
  const [nextApprovalStage, setNextApprovalStage] = useState("");

  // ✅ Confirmation modal state
  const [confirmAction, setConfirmAction] = useState(null);
  // { type: "approve" | "decline", id: string, requestType: "hr" | "asset" }
  const [confirmRemarks, setConfirmRemarks] = useState("");

  const [showTimeline, setShowTimeline] = useState(false);
  const [timelineRequestId, setTimelineRequestId] = useState(null);
  const [timelineRequestType, setTimelineRequestType] = useState("");
  const [statusDialog, setStatusDialog] = useState({
    open: false,
    title: "",
    message: "",
    severity: "success",
  });

  const token = sessionStorage.getItem("token");

  // 🔄 Load both HR & Asset requests together
  useEffect(() => {
    const loadAll = async () => {
      try {
        setLoading(true);
        // Load held requests first so we can merge them into the main lists
        const held = await loadHeldRequests();
        await Promise.all([loadRequests(), loadAssetRequests()]);

        // Merge held HR requests into pending list so held items appear inline
        if (held && Array.isArray(held.hr)) {
          setRequests((prev) => {
            // avoid duplicates by _id
            const ids = new Set(prev.map((r) => r._id));
            const extras = held.hr.filter((h) => !ids.has(h._id));
            return [...prev, ...extras];
          });
        }

        // Merge held Asset requests into asset list
        if (held && Array.isArray(held.asset)) {
          setAssetRequests((prev) => {
            const ids = new Set(prev.map((r) => r._id));
            const extras = held.asset.filter((h) => !ids.has(h._id));
            return [...prev, ...extras];
          });
        }
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadAll();
  }, []);

  // Fetch IT requests (Annexure-1)
  const loadRequests = async () => {
    try {
      setLoading(true);
      const res = await fetch(
        "https://01-30225:1010/api/requests/pending/it",
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!res.ok) throw new Error("Failed to fetch IT requests");
      const data = await res.json();
      setRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
      console.error("Error loading IT requests:", err);
    } finally {
      setLoading(false);
    }
  };

  // Fetch Asset IT requests (Annexure-2)
  const loadAssetRequests = async () => {
    try {
      const res = await fetch(
        "https://01-30225:1010/api/asset-request/pending/it",
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!res.ok) throw new Error("Failed to fetch Asset IT requests");
      const data = await res.json();
      setAssetRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error loading Asset IT requests:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Load Audit Logs
  const loadAuditLogs = async (id) => {
    if (auditLogs[id]) return; // prevent duplicate fetch
    try {
      const res = await fetch(`https://01-30225:1010/api/audit/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      const logs = await res.json();
      setAuditLogs((prev) => ({ ...prev, [id]: logs }));
    } catch (err) {
      console.error("Error fetching audit logs:", err);
    }
  };

  // Approve/Decline for regular IT requests (Annexure-1)
  const handleAction = async (id, action, customRemarks = "") => {
    setProcessing(true);
    try {
      const res = await fetch(
        `https://01-30225:1010/api/requests/${id}/it-head`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            remarks: customRemarks || remarks[id] || "",
          }),
        }
      );
      if (!res.ok) throw new Error("Action failed");
      await loadRequests();
      setStatusDialog({
        open: true,
        title: "Success",
        message: `Asset request ${action}d successfully`,
        severity: "success",
      });
    } catch (err) {
      console.error("Error handling IT action:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: err.message || "Action failed",
        severity: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  const [holdModal, setHoldModal] = useState(false);
  const [holdData, setHoldData] = useState({
    holdRemarks: "",
  });
  const [selectedHoldId, setSelectedHoldId] = useState(null);
  const [selectedHoldType, setSelectedHoldType] = useState(""); // "hr" or "asset"

  const [revertModal, setRevertModal] = useState(false);
  const [revertRemarks, setRevertRemarks] = useState("");
  const [selectedRevertId, setSelectedRevertId] = useState(null);
  const [selectedRevertType, setSelectedRevertType] = useState(""); // "hr" or "asset"

  const openRevertModal = (id, type) => {
    setSelectedRevertId(id);
    setSelectedRevertType(type);
    setRevertRemarks("");
    setRevertModal(true);
  };

  const handleRevertAction = async () => {
    if (!revertRemarks.trim()) {
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Please provide remarks for reverting this request",
        severity: "error",
      });
      return;
    }

    setProcessing(true);
    try {
      const endpoint =
        selectedRevertType === "hr"
          ? `https://01-30225:1010/api/requests/${selectedRevertId}/revert`
          : `https://01-30225:1010/api/asset-request/${selectedRevertId}/revert`;

      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ remarks: revertRemarks.trim() }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Revert action failed");
      }

      if (selectedRevertType === "hr") {
        await loadRequests();
      } else {
        await loadAssetRequests();
      }

      setRevertModal(false);
      setRevertRemarks("");
      setStatusDialog({
        open: true,
        title: "Success",
        message:
          data.message ||
          "Request reverted. Edit password has been emailed to the requester.",
        severity: "success",
      });
    } catch (err) {
      console.error("Error reverting request:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: err.message || "Revert action failed",
        severity: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  const openHoldModal = (id, type) => {
    setSelectedHoldId(id);
    setSelectedHoldType(type);
    setHoldData({
      holdRemarks: "",
    });
    setHoldModal(true);
  };

  // Add these state variables to your existing state declarations
  const [showHeldRequests, setShowHeldRequests] = useState(false);
  const [heldRequests, setHeldRequests] = useState([]);
  const [heldAssetRequests, setHeldAssetRequests] = useState([]);
  const [loadingHeld, setLoadingHeld] = useState(false);

  // Add this function to load held requests
  const loadHeldRequests = async () => {
    setLoadingHeld(true);
    let hrData = [];
    let assetData = [];
    try {
      // Backend exposes a combined endpoint that returns both HR and Asset held requests
      const res = await fetch("https://01-30225:1010/api/requests/onhold", {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        const data = await res.json();
        // backend returns { hrRequests: [...], assetRequests: [...] }
        hrData = Array.isArray(data.hrRequests) ? data.hrRequests : [];
        assetData = Array.isArray(data.assetRequests) ? data.assetRequests : [];
        setHeldRequests(hrData);
        setHeldAssetRequests(assetData);
      } else {
        const txt = await res.text();
        throw new Error(txt || "Failed to fetch held requests");
      }
    } catch (err) {
      console.error("Error loading held requests:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Failed to load held requests",
        severity: "error",
      });
    } finally {
      setLoadingHeld(false);
      return {
        hr: Array.isArray(hrData) ? hrData : [],
        asset: Array.isArray(assetData) ? assetData : [],
      };
    }
  };

  // Update the resume function to handle both HR and Asset requests
  const handleResumeAction = async (id, type) => {
    if (!window.confirm("Are you sure you want to resume this request?"))
      return;

    setProcessing(true);
    try {
      let endpoint;
      if (type === "hr") {
        endpoint = `https://01-30225:1010/api/requests/${id}/resume`;
      } else {
        endpoint = `https://01-30225:1010/api/asset-request/${id}/resume`;
      }

      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          remarks: "Request resumed by IT Head",
        }),
      });

      if (!res.ok) {
        const errorText = await res.text();
        throw new Error(errorText || "Resume action failed");
      }

      // Reload appropriate requests
      if (type === "hr") {
        await loadRequests();
        if (showHeldRequests) {
          await loadHeldRequests();
        }
      } else {
        await loadAssetRequests();
        if (showHeldRequests) {
          await loadHeldRequests();
        }
      }

      setStatusDialog({
        open: true,
        title: "Success",
        message: "Request resumed successfully!",
        severity: "success",
      });

      // Email notifications will be sent automatically by the backend
      // to requester and department head
    } catch (err) {
      console.error("Error resuming request:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: err.message || "Failed to resume request",
        severity: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  // Asset request action
  const handleAssetAction = async (id, action, customRemarks = "") => {
    setProcessing(true);
    try {
      const res = await fetch(
        `https://01-30225:1010/api/asset-request/${id}/it-head`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action,
            remarks: customRemarks || remarks[id] || "",
          }),
        }
      );
      if (!res.ok) throw new Error("Asset action failed");
      await loadAssetRequests();
    } catch (err) {
      console.error("Error handling Asset action:", err);
    } finally {
      setProcessing(false);
    }
  };

  // Function to show timeline
  const handleShowTimeline = (requestId, requestType) => {
    setTimelineRequestId(requestId);
    setTimelineRequestType(requestType);
    setShowTimeline(true);
  };

  // Function to close timeline
  const handleCloseTimeline = () => {
    setShowTimeline(false);
    setTimelineRequestId(null);
    setTimelineRequestType("");
  };

  // Resubmit Asset
  const handleAssetResubmit = async (id) => {
    setProcessing(true);
    try {
      const res = await fetch(
        `https://01-30225:1010/api/asset-request/${id}/resubmit`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            remarks: remarks[id] || "Resubmitted by user",
          }),
        }
      );
      if (!res.ok) throw new Error("Resubmit failed");
      await loadAssetRequests();
    } catch (err) {
      console.error("Error resubmitting asset:", err);
    } finally {
      setProcessing(false);
    }
  };

  // Toggle expand/collapse
  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
    if (expandedId !== id) loadAuditLogs(id);
  };

  // Enable edit HR
  const enableEdit = (req) => {
    setEditId(req._id);
    setEditData({
      windowId: req.windowId || false,
      internetId: req.internetId || false,
      emailId: req.emailId || false,
      internalAccess: req.internalAccess || false,
      otherDomainAccess: req.otherDomainAccess || false,
      mobileEmailAccess: req.mobileEmailAccess || false,
      remark: req.remark || req.remarks || "",
      folders: req.folders ? req.folders.map((f) => ({ ...f })) : [],
    });
    setShowModal(true);
  };

  // Enable edit Asset
  const enableAssetEdit = (req) => {
    setEditId(req._id);
    setEditData({
      laptop: req.assetRequest?.laptop || false,
      desktop: req.assetRequest?.desktop || false,
      printer: req.assetRequest?.printer || false,
      monitor: req.assetRequest?.monitor || false,
      storage: req.assetRequest?.storage || false,
      other: req.assetRequest?.other || false,
      otherText: req.assetRequest?.otherText || "",
      remark: req.remark || req.remarks || "",
    });
    setShowAssetModal(true);
  };

  // Save HR modification
  const saveModification = async (id) => {
    setProcessing(true);
    try {
      const res = await fetch(
        `https://01-30225:1010/api/requests/${id}/modify`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(editData),
        }
      );
      if (!res.ok) throw new Error("Modification failed");
      await loadRequests();
      setShowModal(false);
      setStatusDialog({
        open: true,
        title: "Success",
        message: "Request modified successfully",
        severity: "success",
      });
    } catch (err) {
      console.error("Error modifying request:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: err.message || "Modification failed",
        severity: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  // Mapping of backend field names -> user-friendly labels
  const fieldLabels = {
    windowId: "Windows Access",
    internetId: "Internet Access",
    emailId: "Email Access",
    internalAccess: "Internal Domain Access",
    otherDomainAccess: "Outside Mail Access",
    mobileEmailAccess: "Email access on Mobile phone",
    folders: "Folders",
    laptop: "Laptop",
    desktop: "Desktop",
    printer: "Printer",
    monitor: "Monitor",
    storage: "Storage",
    other: "Other Asset",
    otherText: "Other Asset Description",
    location: "Location",
    justification: "Justification",
    remark: "Remarks",
  };

  // Normalize keys like "assetRequest.laptop" → "laptop"
  const normalizeKey = (key) => {
    if (key.startsWith("assetRequest.")) {
      return key.replace("assetRequest.", "");
    }
    return key;
  };

  const [modalError, setModalError] = useState(""); // For remark validation

  // ✅ Handle confirmation modal action
  const handleConfirm = async () => {
    if (!confirmRemarks.trim()) {
      setModalError(
        "❌ Please enter the remark before approving or declining."
      );
      return; // Stop the action
    }

    setProcessing(true);
    setModalError(""); // clear previous error

    const { id, type, requestType } = confirmAction;

    try {
      if (requestType === "hr") {
        await handleAction(id, type, confirmRemarks);
      } else {
        await handleAssetAction(id, type, confirmRemarks);
      }

      // Optional success message
      setModalError(`✅ Request ${type}d successfully!`);

      // Auto close after 1.5 sec
      setTimeout(() => {
        setConfirmAction(null);
        setConfirmRemarks("");
        setModalError("");
      }, 1500);
    } catch (err) {
      setModalError(err.message || "❌ Action failed!");
    } finally {
      setProcessing(false);
    }
  };

  const formatValue = (val) => {
    if (typeof val === "boolean") return val ? "✔ Yes" : "✖ No";
    if (val == null || val === "") return "—";
    return String(val);
  };

  const formatFolder = (f) =>
    `${f.name || "Unnamed"} (Read ${f.read ? "✔" : "✖"}, Write ${
      f.write ? "✔" : "✖"
    })`;

  // Updated handleHoldAction function
  const handleHoldAction = async () => {
    if (!holdData.holdRemarks.trim()) {
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Please provide hold remarks and reason",
        severity: "error",
      });
      return;
    }

    setProcessing(true);
    try {
      let endpoint;
      if (selectedHoldType === "hr") {
        endpoint = `https://01-30225:1010/api/requests/${selectedHoldId}/hold`;
      } else {
        endpoint = `https://01-30225:1010/api/asset-request/${selectedHoldId}/hold`;
      }

      const res = await fetch(endpoint, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(holdData),
      });

      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.error || "Hold action failed");
      }

      // Reload requests
      if (selectedHoldType === "hr") {
        await loadRequests();
      } else {
        await loadAssetRequests();
      }

      setStatusDialog({
        open: true,
        title: "Success",
        message: "Request put on hold successfully",
        severity: "success",
      });
      setHoldModal(false);

      // Reload held requests if viewing them
      if (showHeldRequests) {
        await loadHeldRequests();
      }
    } catch (err) {
      console.error("Error putting request on hold:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: err.message || "Hold action failed",
        severity: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  // UI states
  if (loading) return <p className="phr-loading">Loading...</p>;
  if (error) return <p className="phr-error">Error: {error}</p>;
  if (!requests.length && !assetRequests.length)
    return <p className="phr-no-requests">No pending requests </p>;

  return (
    <div className="phr-requests-container">
      {/* HR Requests */}
      {requests.map((req) => (
        <div key={req._id} className="phr-request-card">
          <div
            className="phr-request-header"
            onClick={() => toggleExpand(req._id)}
          >
            <div className="phr-header-left">
              <b>
                {req.firstName} {req.lastName}
              </b>{" "}
              / {req.department}
            </div>

            <div className="phr-header-annexure">Annexure-1</div>

            <div className="phr-header-status">
              <span className={`phr-status ${req.status}`}>
                {req.status}
              </span>
            </div>
            <div className="phr-header-toggle">
              {expandedId === req._id ? "▲" : "▼"}
            </div>
          </div>

          {expandedId === req._id && (
            <div className="phr-request-body expanded">
              {/* Info */}
              <div className="phr-info-grid">
                <p>
                  First Name: <b>{req.firstName || "—"}</b>
                </p>
                <p>
                  Middle Name: <b>{req.secondName || "—"}</b>
                </p>
                <p>
                  Last Name: <b>{req.lastName || "—"}</b>
                </p>
                <p>
                  Employee ID: <b>{req.employeeId}</b>
                </p>
                <p>
                  Designation: <b>{req.designation || "—"}</b>
                </p>
                <p>
                  Department: <b>{req.department || "—"}</b>
                </p>
              </div>
              <div className="phr-info-grid">
                <p>
                  Requester ID: <b>{req.requesterEmpId}</b>
                </p>
                <p>
                  Requester Name: <b>{req.requesterName || "---"}</b>
                </p>
                <p>
                  Submitted:{" "}
                  {new Date(req.submittedAt).toLocaleString("en-GB", {
                    day: "2-digit",
                    month: "2-digit",
                    year: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                    hour12: false, // 24-hour format
                  })}
                </p>
              </div>

              {/* Justification Section */}
              {req.justification && (
                <div className="phr-justification-panel glass-panel">
                  <h4>Justification :</h4>
                  <p>{req.justification}</p>
                </div>
              )}

              {/* Panels */}
              {/* Panels */}
              <div className="phr-panels-row">
                {/* ================= ACCESS REQUESTS ================= */}
                <div className="phr-access-requests glass-panel">
                  <h4>Access Requests</h4>

                  {req.windowId || req.internetId || req.emailId ? (
                    <table className="access-table">
                      <tbody>
                        {req.windowId && (
                          <tr>
                            <td>Windows Access</td>
                            <td>✔</td>
                          </tr>
                        )}

                        {req.internetId && (
                          <tr>
                            <td>Internet Access</td>
                            <td>✔</td>
                          </tr>
                        )}

                        {req.emailId && (
                          <>
                            <tr>
                              <td>Email Access</td>
                              <td>✔</td>
                            </tr>

                            {req.internalAccess && (
                              <tr className="sub-row">
                                <td>— Internal Domain Access</td>
                                <td>✔</td>
                              </tr>
                            )}

                            {req.otherDomainAccess && (
                              <tr className="sub-row">
                                <td>— Outside Mail Access</td>
                                <td>✔</td>
                              </tr>
                            )}

                            {req.mobileEmailAccess && (
                              <tr className="sub-row">
                                <td>— Email access on Mobile phone</td>
                                <td>✔</td>
                              </tr>
                            )}
                          </>
                        )}
                      </tbody>
                    </table>
                  ) : (
                    <div className="no-data">No access request selected</div>
                  )}
                </div>

                {/* ================= FOLDER ACCESS ================= */}
                <div className="phr-folder-section glass-panel">
                  <h4>Folders</h4>

                  {req.folders?.length > 0 ? (
                    <table className="access-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Read</th>
                          <th>Write</th>
                        </tr>
                      </thead>
                      <tbody>
                        {req.folders.map((f, i) => (
                          <tr key={i}>
                            <td>{f.name}</td>
                            <td>{f.read ? "✔" : "✖"}</td>
                            <td>{f.write ? "✔" : "✖"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div className="no-data">No folder access requested</div>
                  )}
                </div>
              </div>

              {/* Actions Row */}
              <div className="phr-request-actions">
                {/* Left group: Modify + Audit */}
                <div className="phr-action-group">
                  <button
                    className="phr-timeline-btn"
                    onClick={() => handleShowTimeline(req._id, "Annexure-1")}
                    title="View Timeline"
                  >
                    📅 Timeline
                  </button>
                  <button
                    className="phr-audit-btn"
                    onClick={() => {
                      setAuditReqId(req._id);
                      setSelectedAuditRequest(req);
                      setNextApprovalStage(
                        req.nextApprovalStage ||
                        req.nextStage ||
                        req.currentStage ||
                        req.stage ||
                        ""
                      );
                      setShowAuditModal(true);
                      if (!auditLogs[req._id]) loadAuditLogs(req._id);
                    }}
                  >
                    🔍 Check Status
                  </button>

                  <button
                    className="dha-modify-btn"
                    onClick={() => enableEdit(req)}
                  >
                    ✏️ Modify
                  </button>
                </div>
                {/* Right group: Approve/Decline */}
                <div className="phr-segmented-control">
                  {/* Status-specific actions */}

                    {req.status === "onhold" && (
                      <button
                        className="held-action-btn resume-btn"
                        onClick={() => handleResumeAction(req._id, "hr")}
                      >
                        ▶️ Resume
                      </button>
                    )}

                    {req.status === "pending" && (
                      <button
                        className="segment hold"
                        onClick={() => openHoldModal(req._id, "hr")}
                      >
                        ⏸️ Hold
                      </button>
                    )}

                    {(req.status === "pending" || req.status === "onhold") && (
                      <button
                        className="segment revert"
                        onClick={() => openRevertModal(req._id, "hr")}
                      >
                        ↩️ Revert
                      </button>
                    )}

                  {/* Show Approve/Decline only for pending or onhold status */}
                  {(req.status === "pending" || req.status === "onhold") && (
                    <>
                      <button
                        className="segment approve"
                        onClick={() =>
                          setConfirmAction({
                            type: "approve",
                            id: req._id,
                            requestType: "hr",
                          })
                        }
                      >
                        ✅ Approve
                      </button>
                      <button
                        className="segment decline"
                        onClick={() =>
                          setConfirmAction({
                            type: "decline",
                            id: req._id,
                            requestType: "hr",
                          })
                        }
                      >
                        ❌ Decline
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Asset Requests */}
      {assetRequests.map((req) => {
        const normalizedStatus = (req.status || "")
          .toLowerCase()
          .replace(/[^a-z]/g, "");
        console.log("Asset Request Status:", {
          id: req._id,
          status: req.status,
          normalizedStatus: normalizedStatus,
        });
        const isExpanded = expandedId === req._id;

        // Check if request has any assets
        const hasAssetRequests =
          req.assetRequest &&
          (req.assetRequest.laptop ||
            req.assetRequest.desktop ||
            req.assetRequest.printer ||
            req.assetRequest.monitor ||
            req.assetRequest.storage ||
            req.assetRequest.other);

        return (
          <div key={req._id} className="phr-request-card asset-request-card">
            {/* Header */}
            <div
              className="phr-request-header"
              onClick={() => toggleExpand(req._id)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && toggleExpand(req._id)}
            >
              <div className="phr-header-left">
                <b>
                  {req.firstName} {req.lastName}
                </b>{" "}
                / {req.department}
              </div>
              <div className="phr-header-annexure">Annexure-2</div>
              <div className="phr-header-status">
                <span className={`phr-status ${req.status}`}>{req.status}</span>
              </div>
              <div className="phr-header-toggle">{isExpanded ? "▲" : "▼"}</div>
            </div>

            {/* Expanded Content */}
            {isExpanded && (
              <div className="phr-request-body expanded">
                {/* Personal Information */}
                <div className="phr-info-section">
                  <h4>Personal Information</h4>
                  <div className="phr-info-grid">
                    <div className="info-item">
                      <span className="info-label">First Name:</span>
                      <span className="info-value">{req.firstName || "—"}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Middle Name:</span>
                      <span className="info-value">
                        {req.secondName || "—"}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Last Name:</span>
                      <span className="info-value">{req.lastName || "—"}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Employee ID:</span>
                      <span className="info-value">{req.employeeId}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Designation:</span>
                      <span className="info-value">
                        {req.designation || "—"}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Department:</span>
                      <span className="info-value">
                        {req.department || "—"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Request Information */}
                <div className="phr-info-section">
                  <h4>Request Information</h4>
                  <div className="phr-info-grid">
                    <div className="info-item">
                      <span className="info-label">Requester ID:</span>
                      <span className="info-value">{req.requesterEmpId}</span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Requester Name:</span>
                      <span className="info-value">
                        {req.requesterName || "—"}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Submitted:</span>
                      <span className="info-value">
                        {req.submittedAt
                          ? new Date(req.submittedAt).toLocaleString("en-GB", {
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                              hour12: false,
                            })
                          : "Not available"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Justification Section */}
                {req.justification && (
                  <div className="phr-justification-panel glass-panel">
                    <h4>Justification :</h4>
                    <p>{req.justification}</p>
                  </div>
                )}

                {/* Asset Requests */}
                <div className="phr-access-panel glass-panel">
                  <h4>Requested Assets</h4>
                  {hasAssetRequests ? (
                    <ul className="asset-list">
                      {req.assetRequest?.laptop && <li>💻 Laptop</li>}
                      {req.assetRequest?.desktop && <li>🖥️ Desktop</li>}
                      {req.assetRequest?.printer && <li>🖨️ Printer</li>}
                      {req.assetRequest?.monitor && <li>🖥️ Monitor</li>}
                      {req.assetRequest?.storage && <li>💾 Storage Device</li>}
                      {req.assetRequest?.other && (
                        <li>📦 Other: {req.assetRequest?.otherText || "—"}</li>
                      )}
                    </ul>
                  ) : (
                    <p className="no-assets">No assets requested</p>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="phr-request-actions">
                  {/* Left Action Group: Timeline, Audit, Modify */}
                  <div className="phr-action-group">
                    <button
                      className="phr-timeline-btn"
                      onClick={() => handleShowTimeline(req._id, "Annexure-2")}
                      title="View Timeline"
                    >
                      📅 Timeline
                    </button>

                    <button
                      className="phr-audit-btn"
                      onClick={() => {
                        setAuditReqId(req._id);
                        setSelectedAuditRequest(req);
                        setNextApprovalStage(
                          req.nextApprovalStage ||
                          req.nextStage ||
                          req.currentStage ||
                          req.stage ||
                          ""
                        );
                        setShowAuditModal(true);
                        if (!auditLogs[req._id]) loadAuditLogs(req._id);
                      }}
                      title="Check Status History"
                    >
                      🔍 Audit Log
                    </button>

                    <button
                      className="dha-modify-btn"
                      onClick={() => enableAssetEdit(req)}
                      title="Modify Request"
                    >
                      ✏️ Modify
                    </button>
                  </div>

                  {/* Right Action Group: Status Actions */}
                  <div className="phr-action-group">
                    {/* Status-specific actions */}
                    {req.status === "onhold" && (
                      <button
                        className="held-action-btn resume-btn"
                        onClick={() => handleResumeAction(req._id, "asset")}
                      >
                        ▶️ Resume
                      </button>
                    )}

                    {req.status === "pending" && (
                      <button
                        className="segment hold"
                        onClick={() => openHoldModal(req._id, "asset")}
                      >
                        ⏸️ Hold
                      </button>
                    )}

                    {["pending", "onhold","reverted"].includes(normalizedStatus) && (
                      <button
                        className="segment revert"
                        onClick={() => openRevertModal(req._id, "asset")}
                      >
                        ↩️ Revert
                      </button>
                    )}

                    {normalizedStatus === "declined" && (
                      <button
                        className="phr-resubmit-btn"
                        onClick={() => handleAssetResubmit(req._id)}
                      >
                        🔄 Resubmit
                      </button>
                    )}

                    {/* Approval/Decline actions (show for pending and onhold) */}
                    {["pending", "onhold"].includes(normalizedStatus) && (
                      <>
                        <button
                          className="segment approve"
                          onClick={() =>
                            setConfirmAction({
                              type: "approve",
                              id: req._id,
                              requestType: "asset",
                            })
                          }
                        >
                          ✅ Approve
                        </button>

                        <button
                          className="segment decline"
                          onClick={() =>
                            setConfirmAction({
                              type: "decline",
                              id: req._id,
                              requestType: "asset",
                            })
                          }
                        >
                          ❌ Decline
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}

      {revertModal && (
        <div
          className="phr-modal-overlay"
          onClick={() => setRevertModal(false)}
        >
          <div
            className="phr-modal glass-modal hold-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="confirm-title">↩️ Revert Request to Requester</h3>
            <p className="confirm-text">
              This will email the requester a one-time edit password with the
              request number so they can update and resubmit from the IT Forms
              Dashboard. Approval will restart from the beginning after
              resubmit.
            </p>
            <div className="hold-form">
              <div className="form-group">
                <label>Remarks *</label>
                <textarea
                  placeholder="Explain why this request is being reverted..."
                  value={revertRemarks}
                  onChange={(e) => setRevertRemarks(e.target.value)}
                  className="hold-textarea"
                  rows="4"
                />
              </div>
            </div>
            <div className="phr-modal-actions">
              <button
                className="phr-btn hold-confirm-btn"
                onClick={handleRevertAction}
                disabled={processing || !revertRemarks.trim()}
              >
                {processing ? "Processing..." : "↩️ Confirm Revert"}
              </button>
              <button
                className="phr-btn cancel-btn11"
                onClick={() => setRevertModal(false)}
                disabled={processing}
              >
                ✖ Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add this modal at the end of your component */}
      {holdModal && (
        <div className="phr-modal-overlay" onClick={() => setHoldModal(false)}>
          <div
            className="phr-modal glass-modal hold-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="confirm-title">⏸️ Put Request On Hold</h3>

            <p className="confirm-text">
              Please provide details for putting this request on hold.
            </p>

            <div className="hold-form">

              <div className="form-group">
                <label>Remarks *</label>
                <textarea
                  placeholder="Provide detailed remarks for putting this request on hold..."
                  value={holdData.holdRemarks}
                  onChange={(e) =>
                    setHoldData({ ...holdData, holdRemarks: e.target.value })
                  }
                  className="hold-textarea"
                  rows="4"
                />
              </div>
            </div>

            <div className="phr-modal-actions">
              <button
                className="phr-btn hold-confirm-btn"
                onClick={handleHoldAction}
                disabled={
                  processing ||
                  !holdData.holdRemarks.trim() 
                }
              >
                {processing ? "Processing..." : "⏸️ Confirm Hold"}
              </button>
              <button
                className="phr-btn cancel-btn11"
                onClick={() => setHoldModal(false)}
                disabled={processing}
              >
                ✖ Cancel
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Confirmation Modal */}
      {confirmAction && (
        <div
          className="phr-modal-overlay"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="phr-modal glass-modal confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="confirm-title">
              {confirmAction.type === "approve"
                ? "✅ Approve Request"
                : "❌ Decline Request"}
            </h3>

            <p className="confirm-text">
              You are about to{" "}
              <b
                className={
                  confirmAction.type === "approve"
                    ? "text-approve"
                    : "text-decline"
                }
              >
                {confirmAction.type}
              </b>{" "}
              this request. Please add remarks before confirming.
            </p>

            {/* ERROR MESSAGE INSIDE MODAL */}
            {modalError && (
              <p
                className={`modal-error ${
                  modalError.startsWith("✅") ? "success" : "error"
                }`}
              >
                {modalError}
              </p>
            )}

            <textarea
              placeholder="Enter remarks..."
              value={confirmRemarks}
              onChange={(e) => {
                setConfirmRemarks(e.target.value);
                if (modalError) setModalError(""); // clear error on typing
              }}
              className="phr-remarks-box confirm-remarks"
            />

            <div className="phr-modal-actions">
              <button
                className={`phr-btn confirm-btn ${
                  confirmAction.type === "approve" ? "approve" : "decline"
                }`}
                onClick={handleConfirm}
              >
                {confirmAction.type === "approve"
                  ? "✅ Confirm Approve"
                  : "❌ Confirm Decline"}
              </button>
              <button
                className="phr-btn cancel-btn11"
                onClick={() => {
                  setConfirmAction(null); // close modal
                  setConfirmRemarks(""); // clear remarks
                  setModalError(""); // clear any modal error/success
                }}
              >
                ✖ Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Timeline Modal */}
      {showTimeline && timelineRequestId && (
        <div className="tlm-overlay" onClick={handleCloseTimeline}>
          <div className="tlm-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tlm-header">
              <h3 className="tlm-title">Request Timeline</h3>
              <button
                className="tlm-close-btn"
                onClick={handleCloseTimeline}
                aria-label="Close Timeline"
              >
                ✖
              </button>
            </div>

            <div className="tlm-content">
              <Timeline
                requestId={timelineRequestId}
                requestType={timelineRequestType}
                token={token}
              />
            </div>
          </div>
        </div>
      )}

      {showAuditModal && auditReqId && (
        <div
          className="phr-modal-overlay"
          onClick={() => {
            setShowAuditModal(false);
            setSelectedAuditRequest(null);
            setNextApprovalStage("");
          }}
        >
          <div
            className="phr-modal glass-modal audit-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="audit-header">
              <h3>📜 Check Status</h3>
              <button
                className="audit-close"
                onClick={() => {
                  setShowAuditModal(false);
                  setSelectedAuditRequest(null);
                  setNextApprovalStage("");
                }}
              >
                ✖
              </button>
            </div>
            {/* Content */}
            <div className="audit-content">
              <p style={{ marginBottom: "0.75rem", fontWeight: 600 }}>
                Next approval stage is: <span style={{ color: "#333" }}>
                  {(selectedAuditRequest?.status || "").toLowerCase() ===
                  "approved"
                    ? "Request is approved"
                    : nextApprovalStage ||
                      selectedAuditRequest?.nextStage?.name ||
                      selectedAuditRequest?.nextApprovalStage ||
                      selectedAuditRequest?.currentStage ||
                      selectedAuditRequest?.stage ||
                      "(not set)"}
                </span>
              </p>
              {auditLogs[auditReqId] ? (
                <ul className="audit-timeline">
                  {auditLogs[auditReqId].map((log, i) => {
                    let parsedRemarks = null;
                    try {
                      parsedRemarks = JSON.parse(log.remarks);
                    } catch {
                      parsedRemarks = null;
                    }

                    return (
                      <li key={i} className="audit-item">
                        <div className="audit-dot" />
                        <div className="audit-details">
                          <p className="audit-action">
                            <b>{log.action}</b> —{" "}
                            {new Date(log.createdAt)
                              .toLocaleString("en-GB", {
                                day: "2-digit",
                                month: "2-digit",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                                second: "2-digit",
                                hour12: false,
                              })
                              .replace(/\//g, "-")}
                          </p>
                          <p className="audit-meta">
                            by {log.approverName}-{log.approverEmployeeId} (
                            {log.approverRole})
                          </p>

                          {/* Human-readable changes */}
                          {parsedRemarks &&
                          parsedRemarks.old &&
                          parsedRemarks.new ? (
                            <div className="audit-changes">
                              {Object.keys(parsedRemarks.new).map(
                                (rawField) => {
                                  const field = normalizeKey(rawField); // ✅ cleanup key
                                  const oldVal = parsedRemarks.old[rawField];
                                  const newVal = parsedRemarks.new[rawField];
                                  const label = fieldLabels[field] || field;

                                  // Handle folders separately
                                  if (field === "folders") {  
                                    const oldFolders = oldVal || [];
                                    const newFolders = newVal || [];

                                    const added = newFolders.filter(
                                      (nf) =>
                                        !oldFolders.some(
                                          (of) => of.name === nf.name
                                        )
                                    );
                                    const removed = oldFolders.filter(
                                      (of) =>
                                        !newFolders.some(
                                          (nf) => nf.name === of.name
                                        )
                                    );
                                    const modified = newFolders.filter((nf) => {
                                      const of = oldFolders.find(
                                        (of) => of.name === nf.name
                                      );
                                      return (
                                        of &&
                                        (of.read !== nf.read ||
                                          of.write !== nf.write)
                                      );
                                    });

                                    return (
                                      <div key={field}>
                                        {added.map((f) => (
                                          <p key={`add-${f.name}`}>
                                            📂 New folder added:{" "}
                                            {formatFolder(f)}
                                          </p>
                                        ))}
                                        {removed.map((f) => (
                                          <p key={`rem-${f.name}`}>
                                            🗑 Folder removed: {formatFolder(f)}
                                          </p>
                                        ))}
                                        {modified.map((f) => {
                                          const of = oldFolders.find(
                                            (of) => of.name === f.name
                                          );
                                          
                                          return (
                                            <p key={`mod-${f.name}`}>
                                              ✏️ Folder updated:{" "}
                                              {formatFolder(of)} ➝{" "}
                                              {formatFolder(f)}
                                            </p>

                                          );
                                        })}
                                      </div>
                                    );
                                  }

                                  // Handle all other fields
                                  return (
                                    <p key={field}>
                                      {label} - {" "}
                                      
                                      <b>{formatValue(newVal)}</b>
                                    </p>
                                  );
                                }
                              )}
                            </div>
                          ) : (
                            log.remarks && (
                              <p className="audit-remarks">
                                💬 {String(log.remarks)}
                              </p>
                            )
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p>Loading...</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HR Modify Modal */}
      <ModifyRequestModal
        show={showModal}
        editData={editData}
        setEditData={setEditData}
        saveModification={saveModification}
        closeModal={() => setShowModal(false)}
        handleFolderChange={(i, field) => {
          const updated = [...editData.folders];
          updated[i][field] = !updated[i][field];
          setEditData({ ...editData, folders: updated });
        }}
        handleFolderNameChange={(i, value) => {
          const updated = [...editData.folders];
          updated[i].name = value;
          setEditData({ ...editData, folders: updated });
        }}
        addFolder={() =>
          setEditData({
            ...editData,
            folders: [
              ...editData.folders,
              { name: "", read: false, write: false },
            ],
          })
        }
        removeFolder={(i) => {
          const updated = [...editData.folders];
          updated.splice(i, 1);
          setEditData({ ...editData, folders: updated });
        }}
        editId={editId}
      />

      {processing && (
        <div className="fullscreen-overlay">
          <div className="loader-content">
            <div className="spinner"></div>
            <p>Processing your request...</p>
          </div>
        </div>
      )}

      {/* Asset Modify Modal */}
      <ModifyAssetModal
        show={showAssetModal}
        editData={editData}
        setEditData={setEditData}
        saveModification={async (id) => {
          try {
            const payload = {
              assetRequest: {
                laptop: editData.laptop || false,
                desktop: editData.desktop || false,
                printer: editData.printer || false,
                monitor: editData.monitor || false,
                storage: editData.storage || false,
                other: editData.other || false,
                otherText: editData.otherText || "",
              },
              remark: editData.remark || "",
            };

            const res = await fetch(
              `https://01-30225:1010/api/asset-request/${id}/modify`,
              {
                method: "PATCH",
                headers: {
                  Authorization: `Bearer ${token}`,
                  "Content-Type": "application/json",
                },
                body: JSON.stringify(payload),
              }
            );

            const text = await res.text();
            let data;
            try {
              data = JSON.parse(text);
            } catch {
              data = { message: text };
            }

            if (!res.ok) {
              console.error("Modify asset failed:", data);
              setStatusDialog({
                open: true,
                title: "Error",
                message:
                  data.error ||
                  data.message ||
                  "Asset modification failed",
                severity: "error",
              });
              return;
            }

            setStatusDialog({
              open: true,
              title: "Success",
              message: data.message || "Asset request updated successfully",
              severity: "success",
            });
            await loadAssetRequests();
            setShowAssetModal(false);
          } catch (err) {
            console.error("Error modifying asset request:", err);
            setStatusDialog({
              open: true,
              title: "Error",
              message: "Something went wrong while saving changes",
              severity: "error",
            });
          }
        }}
        closeModal={() => setShowAssetModal(false)}
        editId={editId}
      />

      <StatusDialog
        open={statusDialog.open}
        onClose={() =>
          setStatusDialog({ open: false, title: "", message: "", severity: "success" })
        }
        title={statusDialog.title}
        message={statusDialog.message}
        severity={statusDialog.severity}
      />
    </div>
  );
};

export default PendingITRequests;
