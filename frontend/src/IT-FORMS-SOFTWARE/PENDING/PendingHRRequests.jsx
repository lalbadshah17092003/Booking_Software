import React, { useEffect, useState } from "react";
import "./PendingHRRequests.css";
import ModifyRequestModal from "./ModifyRequestModal";
import ModifyAssetModal from "./ModifyAssetModal";
import Timeline from "./Timeline";
const PendingHRRequests = () => {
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

  const token = sessionStorage.getItem("token");

  // 🔄 Load both HR & Asset requests together
  useEffect(() => {
    const loadAll = async () => {
      try {
        setLoading(true);
        await Promise.all([loadRequests(), loadAssetRequests()]);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };
    loadAll();
  }, []);

  // Load HR requests
  const loadRequests = async () => {
    try {
      const res = await fetch(
        "https://01-30225:1010/api/requests/pending/hr",
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!res.ok) throw new Error("Failed to fetch HR requests");
      const data = await res.json();
      setRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error loading HR requests:", err);
    }
  };

  // Load Asset requests
  const loadAssetRequests = async () => {
    try {
      const res = await fetch(
        "https://01-30225:1010/api/asset-request/pending/hr",
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!res.ok) throw new Error("Failed to fetch Asset HR requests");
      const data = await res.json();
      setAssetRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Error loading Asset HR requests:", err);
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

  // HR request action
  const handleAction = async (id, action, customRemarks = "") => {
    setProcessing(true);
    try {
      const res = await fetch(
        `https://01-30225:1010/api/requests/${id}/hra-head`,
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
    } catch (err) {
      console.error("Error handling HR action:", err);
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
  // Asset request action
  const handleAssetAction = async (id, action, customRemarks = "") => {
    setProcessing(true);
    try {
      const res = await fetch(
        `https://01-30225:1010/api/asset-request/${id}/hra-head`,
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

  // Resubmit Asset
  const handleAssetResubmit = async (id) => {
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
    } catch (err) {
      console.error("Error modifying request:", err);
    } finally {
      setProcessing(false);
    }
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

  const formatValue = (val) => {
    if (typeof val === "boolean") return val ? "✔ Yes" : "✖ No";
    if (val == null || val === "") return "—";
    return String(val);
  };

  const formatFolder = (f) =>
    `${f.name || "Unnamed"} (Read ${f.read ? "✔" : "✖"}, Write ${
      f.write ? "✔" : "✖"
    })`;

  // UI states
  if (loading) return <p className="phr-loading">Loading...</p>;
  if (error) return <p className="phr-error">Error: {error}</p>;
  if (!requests.length && !assetRequests.length)
    return <p className="phr-no-requests">No pending requests</p>;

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
              <span className={`phr-status ${req.status}`}>{req.status}</span>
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
                </div>
              </div>
            </div>
          )}
        </div>
      ))}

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

      {/* Asset Requests */}
      {assetRequests.map((req) => (
        <div key={req._id} className="phr-request-card asset-request-card">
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
            <div className="phr-header-annexure">Annexure-2</div>

            <div className="phr-header-status">
              <span className={`phr-status ${req.status}`}>{req.status}</span>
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

              <div className="phr-access-panel glass-panel">
                <h4>Asset Requests</h4>
                <ul>
                  {req.assetRequest?.laptop && <li>💻 Laptop</li>}
                  {req.assetRequest?.desktop && <li>🖥 Desktop</li>}
                  {req.assetRequest?.printer && <li>🖨 Printer</li>}
                  {req.assetRequest?.monitor && <li>🖥 Monitor</li>}
                  {req.assetRequest?.storage && <li>💾 Storage</li>}
                  {req.assetRequest?.other && (
                    <li>Other: {req.assetRequest?.otherText || "-"}</li>
                  )}
                </ul>
              </div>

              {/* Actions Row */}
              <div className="phr-request-actions">
                {/* Left group: Modify + Audit */}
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
                  >
                    🔍 Check Status
                  </button>
                  <button
                    className="dha-modify-btn"
                    onClick={() => enableAssetEdit(req)}
                  >
                    ✏️ Modify
                  </button>
                </div>

                {/* Right group: Approve/Decline */}
                <div className="phr-segmented-control">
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
                </div>

                {req.status === "declined" && (
                  <button
                    className="phr-resubmit-btn"
                    onClick={() => handleAssetResubmit(req._id)}
                  >
                    🔄 Resubmit
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      ))}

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
                    // Normalize remarks: backend may return stringified JSON, an object,
                    // or a plain text remark. Also support `changes` arrays.
                    let parsedRemarks = null;
                    if (log.remarks) {
                      if (typeof log.remarks === "string") {
                        try {
                          parsedRemarks = JSON.parse(log.remarks);
                        } catch {
                          parsedRemarks = log.remarks; // keep raw string
                        }
                      } else if (typeof log.remarks === "object") {
                        parsedRemarks = log.remarks;
                      } else {
                        parsedRemarks = log.remarks;
                      }
                    }

                    // Also accept `log.changes` as an alternate place for structured diffs
                    const changesPayload =
                      parsedRemarks && parsedRemarks.changes
                        ? parsedRemarks.changes
                        : log.changes || null;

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
                          {/* Structured diff: prefer old/new shape */}
                          {((parsedRemarks && parsedRemarks.old && parsedRemarks.new) ||
                          changesPayload ||
                          (parsedRemarks && typeof parsedRemarks === "object" && !Array.isArray(parsedRemarks))) ? (
                            <div className="audit-changes">
                              {/* old/new shape */}
                              {parsedRemarks && parsedRemarks.old && parsedRemarks.new && (
                                Object.keys(parsedRemarks.new).map((rawField) => {
                                  const field = normalizeKey(rawField);
                                  const oldVal = parsedRemarks.old[rawField];
                                  const newVal = parsedRemarks.new[rawField];
                                  const label = fieldLabels[field] || field;

                                  if (field === "folders") {
                                    const oldFolders = oldVal || [];
                                    const newFolders = newVal || [];

                                    const added = newFolders.filter(
                                      (nf) => !oldFolders.some((of) => of.name === nf.name)
                                    );
                                    const removed = oldFolders.filter(
                                      (of) => !newFolders.some((nf) => nf.name === of.name)
                                    );
                                    const modified = newFolders.filter((nf) => {
                                      const of = oldFolders.find((of) => of.name === nf.name);
                                      return of && (of.read !== nf.read || of.write !== nf.write);
                                    });

                                    return (
                                      <div key={field} className="audit-folder-changes">
                                        {added.length > 0 && (
                                          <p>📂 <b>Added Folders:</b> {added.map((f) => formatFolder(f)).join(", ")}</p>
                                        )}
                                        {removed.length > 0 && (
                                          <p>🗑 <b>Removed Folders:</b> {removed.map((f) => formatFolder(f)).join(", ")}</p>
                                        )}
                                        {modified.length > 0 && (
                                          <p>✏️ <b>Updated Folders:</b> {modified.map((f) => {
                                              const of = oldFolders.find((of) => of.name === f.name);
                                              return (<span key={f.name}> {formatFolder(of)} ➝ {formatFolder(f)}</span>);
                                            })}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  }

                                  if (field === "credentials" || field === "permissions") {
                                    const oldCreds = oldVal || [];
                                    const newCreds = newVal || [];
                                    const assigned = newCreds.filter((nc) => !oldCreds.some((oc) => oc.user === nc.user));
                                    const revoked = oldCreds.filter((oc) => !newCreds.some((nc) => nc.user === oc.user));
                                    return (
                                      <div key={field} className="audit-credentials">
                                        {assigned.length > 0 && (<p>🔑 <b>Credentials Assigned:</b> {assigned.map((c) => `${c.user} (${c.role})`).join(", `")}</p>)}
                                        {revoked.length > 0 && (<p>❌ <b>Credentials Revoked:</b> {revoked.map((c) => `${c.user} (${c.role})`).join(", ")}</p>)}
                                      </div>
                                    );
                                  }

                                  return (
                                      <p key={field}>
                                      {label} - {" "}
                                      
                                      <b>{formatValue(newVal)}</b>
                                    </p>
                                  );
                                })
                              )}

                              {/* changes array shape: [{field, old, new}] */}
                              {changesPayload && Array.isArray(changesPayload) && (
                                changesPayload.map((chg, idx) => {
                                  const rawField = chg.field || chg.key || `field-${idx}`;
                                  const field = normalizeKey(rawField);
                                  const label = fieldLabels[field] || field;
                                  const oldVal = chg.old ?? chg.from ?? null;
                                  const newVal = chg.new ?? chg.to ?? chg.value ?? null;
                                  if (field === "folders") {
                                    // best-effort: show folder list differences if provided
                                    const oldFolders = oldVal || [];
                                    const newFolders = newVal || [];
                                    const added = newFolders.filter((nf) => !oldFolders.some((of) => of.name === nf.name));
                                    const removed = oldFolders.filter((of) => !newFolders.some((nf) => nf.name === of.name));
                                    return (
                                      <div key={`chg-${idx}`} className="audit-folder-changes">
                                        {added.length > 0 && (<p>📂 <b>Added Folders:</b> {added.map((f) => formatFolder(f)).join(", ")}</p>)}
                                        {removed.length > 0 && (<p>🗑 <b>Removed Folders:</b> {removed.map((f) => formatFolder(f)).join(", ")}</p>)}
                                      </div>
                                    );
                                  }
                                  return (
                                    <p key={`chg-${idx}`}>{label} - <b>{formatValue(newVal)}</b></p>
                                  );
                                })
                              )}

                              {/* fallback: parsedRemarks as plain object with current values */}
                              {parsedRemarks && !parsedRemarks.old && !parsedRemarks.new && !changesPayload && typeof parsedRemarks === "object" && (
                                Object.keys(parsedRemarks).map((k) => (
                                  <p key={k}>{fieldLabels[normalizeKey(k)] || normalizeKey(k)}: <b>{formatValue(parsedRemarks[k])}</b></p>
                                ))
                              )}
                            </div>
                          ) : (
                            log.remarks && (
                              <p className="audit-remarks">💬 {String(log.remarks)}</p>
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
            if (!res.ok) throw new Error("Asset modification failed");
            await loadAssetRequests();
            setShowAssetModal(false);
          } catch (err) {
            console.error("Error modifying asset request:", err);
          }
        }}
        closeModal={() => setShowAssetModal(false)}
        editId={editId}
      />
    </div>
  );
};

export default PendingHRRequests;
