import React, { useEffect, useState } from "react";
import axios from "axios";
import ModifyRequestModal from "../../PENDING/ModifyRequestModal";
import ModifyAssetModal from "../../PENDING/ModifyAssetModal";
import Timeline from "../../PENDING/Timeline";
import StatusDialog from "../../components/StatusDialog";
function CompleteRequest() {
  const [requests, setRequests] = useState([]);
  const [assetRequests, setAssetRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);
  const [remarks, setRemarks] = useState({});
  const [auditLogs, setAuditLogs] = useState({});
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditReqId, setAuditReqId] = useState(null);

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedAssetRequest, setSelectedAssetRequest] = useState(null);

  const [assignedWindowsId, setAssignedWindowsId] = useState("");
  const [assignedEmailId, setAssignedEmailId] = useState("@apotheconpharma.com");
  const [assignedInternetId, setAssignedInternetId] = useState("");
  const [assetCompleteRemarks, setAssetCompleteRemarks] = useState("");
  const [completionData, setCompletionData] = useState("");
  const [processing, setProcessing] = useState(false);

  const [showDeclineModal, setShowDeclineModal] = useState(false);
  const [declineId, setDeclineId] = useState(null);
  const [declineType, setDeclineType] = useState("");

  const [showModal, setShowModal] = useState(false);
  const [editData, setEditData] = useState({});
  const [editId, setEditId] = useState(null);
  const [showAssetModal, setShowAssetModal] = useState(false); // Asset modify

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

  useEffect(() => {
    fetchAllApprovedRequests();
  }, []);

  const fetchAllApprovedRequests = async () => {
    setLoading(true);
    try {
      const res1 = await axios.get(
        "https://apodashboard:5050/api/requests/approved",
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setRequests(Array.isArray(res1.data) ? res1.data : []);

      const res2 = await axios.get(
        "https://apodashboard:5050/api/asset-request/approved",
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setAssetRequests(Array.isArray(res2.data) ? res2.data : []);
    } catch (err) {
      console.error("Error fetching requests:", err);
    } finally {
      setLoading(false);
    }
  };

  const loadAuditLogs = async (id) => {
    if (auditLogs[id]) return;
    try {
      const res = await axios.get(`https://apodashboard:5050/api/audit/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setAuditLogs((prev) => ({ ...prev, [id]: res.data }));
    } catch (err) {
      console.error("Error fetching audit logs:", err);
    }
  };

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
    if (expandedId !== id) loadAuditLogs(id);
  };

  const [emailError, setEmailError] = useState("");
  const handleEmailChange = (e) => {
    const value = e.target.value;
    setAssignedEmailId(value);

    const domain = "@apotheconpharma.com";
    if (value && !value.endsWith(domain)) {
      setEmailError(`Email must end with ${domain}`);
    } else {
      setEmailError("");
    }
  };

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
      folders: req.folders
        ? req.folders.map((f) => ({
          name: f.name || "",
          read: !!f.read,
          write: !!f.write,
        }))
        : [],
    });
    setShowModal(true);
  };

  const saveModification = async (id) => {
    setProcessing(true);
    try {
      const res = await fetch(
        `https://apodashboard:5050/api/requests/${id}/modify`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(editData),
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
        throw new Error(data.error || data.message || "Modification failed");
      }

      await fetchAllApprovedRequests();
      setShowModal(false);
      setStatusDialog({
        open: true,
        title: "Success",
        message: data.message || "Request modified successfully",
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

  const saveAssetModification = async (id) => {
    setProcessing(true);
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
        `https://apodashboard:5050/api/asset-request/${id}/modify`,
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
        throw new Error(
          data.error || data.message || "Asset modification failed"
        );
      }

      await fetchAllApprovedRequests();
      setShowAssetModal(false);
      setStatusDialog({
        open: true,
        title: "Success",
        message: data.message || "Asset request updated successfully",
        severity: "success",
      });
    } catch (err) {
      console.error("Error modifying asset request:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: err.message || "Asset modification failed",
        severity: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  // ========== VALIDATION: Regular Request Completion ==========
  const submitCompletion = async () => {
    // ✅ Validation check
    if (!assignedWindowsId || !assignedEmailId || !assignedInternetId) {
      setStatusDialog({
        open: true,
        title: "Error",
        message:
          "Please fill in all required IDs (Windows, Email, Internet) before submitting.",
        severity: "error",
      });
      return;
    }

    try {
      await axios.patch(
        `https://apodashboard:5050/api/requests/${selectedRequest._id}/complete`,
        {
          remarks: remarks[selectedRequest._id] || "",
          assignedWindowsId,
          assignedEmailId,
          assignedInternetId,
        },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      await fetchAllApprovedRequests();
      setSelectedRequest(null);
      setAssignedWindowsId("");
      setAssignedEmailId("");
      setAssignedInternetId("");
    } catch (err) {
      console.error(err);
    }
  };

  // ========== VALIDATION: Asset Request Completion ==========
  const submitAssetCompletion = async () => {
    const { asset, model, serialNumber, remarks } = completionData;

    // ✅ Validation check
    if (!asset || !model || !serialNumber || !remarks) {
      setStatusDialog({
        open: true,
        title: "Error",
        message:
          "Please fill in all required fields before submitting (Make, Model, Serial Number, Remarks).",
        severity: "error",
      });
      return;
    }

    try {
      const res = await fetch(
        `https://apodashboard:5050/api/asset-request/${selectedAssetRequest._id}/complete`,
        {
          method: "PATCH",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(completionData),
        }
      );

      if (!res.ok) throw new Error("Completion failed");

      await fetchAllApprovedRequests();
      setSelectedAssetRequest(null);
      setCompletionData({
        asset: "",
        model: "",
        serialNumber: "",
        otherDetails: "",
        assignedAssetTag: "",
        remarks: "",
      });
      console.log("Asset request completed successfully");
    } catch (err) {
      console.error("Error completing asset request:", err);
    }
  };
  const handleDecline = (id, type) => {
    setDeclineId(id);
    setDeclineType(type);
    setShowDeclineModal(true);
  };
  const confirmDecline = async () => {
    try {
      setProcessing(true);

      const url =
        declineType === "asset"
          ? `https://apodashboard:5050/api/asset-request/${declineId}/decline`
          : `https://apodashboard:5050/api/requests/${declineId}/decline`;

      const res = await fetch(url, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ remarks: "Declined by admin" }),
      });

      if (!res.ok) throw new Error("Decline failed");

      setStatusDialog({
        open: true,
        title: "Success",
        message: "Request declined successfully!",
        severity: "success",
      });

      await fetchAllApprovedRequests();
    } catch (err) {
      console.error("Decline error:", err);
    } finally {
      setProcessing(false);
      setShowDeclineModal(false);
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
    remarks: "Remarks",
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
    `${f.name || "Unnamed"} (Read ${f.read ? "✔" : "✖"}, Write ${f.write ? "✔" : "✖"
    })`;

  if (loading) return <p className="phr-loading">Loading requests...</p>;
  if (!requests.length && !assetRequests.length)
    return <p className="phr-no-requests">No approved requests</p>;

  return (
    <div className="phr-requests-container">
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
              <span className="phr-status-ap">pending</span>
            </div>
            <div className="phr-header-toggle">
              {expandedId === req._id ? "▲" : "▼"}
            </div>
          </div>

          {expandedId === req._id && (
            <div className="phr-request-body expanded">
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


              {/* Access Requests */}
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

              <div className="phr-request-actions">
                <div className="phr-action-left">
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
                      setShowAuditModal(true);
                      if (!auditLogs[req._id]) loadAuditLogs(req._id);
                    }}
                  >
                    🔍 Check Status
                  </button>
                  <button
                    className="phr-modify-btn"
                    onClick={() => enableEdit(req)}
                  >
                    ✏️ Modify
                  </button>
                </div>
                <div className="phr-action-right">
                  <button
                    className="phr-complete-btn"
                    onClick={() => {
                      setSelectedRequest(req);
                      setRemarks((prev) => ({
                        ...prev,
                        [req._id]: req.remarks || "",
                      }));
                    }}
                  >
                    ✅ Complete
                  </button>
                  <button
                    className="phr-decline-btn"
                    onClick={() => handleDecline(req._id, "request")}
                  >
                    ❌ Decline
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ))}

      {/* Asset Requests */}
      {assetRequests.map((req) => (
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
            <div className="phr-header-annexure">Annexure-2</div>
            <div className="phr-header-status">
              <span className="phr-status-ap">pending</span>
            </div>
            <div className="phr-header-toggle">
              {expandedId === req._id ? "▲" : "▼"}
            </div>
          </div>

          {expandedId === req._id && (
            <div className="phr-request-body expanded">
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

              <div className="phr-access-requests glass-panel">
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

              <div className="phr-request-actions">
                <div className="phr-action-left">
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
                <div className="phr-action-right">
                  <button
                    className="phr-complete-btn"
                    onClick={() => {
                      setSelectedAssetRequest(req);
                      setAssetCompleteRemarks(req.remarks || "");
                    }}
                  >
                    ✅ Complete
                  </button>
                  <button
                    className="phr-decline-btn"
                    onClick={() => handleDecline(req._id, "asset")}
                  >
                    ❌ Decline
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      ))}

      {showDeclineModal && (
        <div
          className="cr-modal-overlay"
          onClick={() => setShowDeclineModal(false)}
        >
          <div
            className="cr-modal glass-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="cr-modal-title">
              <h3>❗ Confirm Decline</h3>
            </div>

            <div className="cr-modal-content">
              <p>Are you sure you want to decline this request?</p>
            </div>

            <div className="cr-modal-actions">
              <button className="cr-btn cr-btn-save" onClick={confirmDecline}>
                ✔ Yes, Decline
              </button>

              <button
                className="cr-btn cr-btn-cancel"
                onClick={() => setShowDeclineModal(false)}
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
          onClick={() => setShowAuditModal(false)}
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
                onClick={() => setShowAuditModal(false)}
              >
                ✖
              </button>
            </div>
            {/* Content */}
            <div className="audit-content">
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
                                      {label} changed from{" "}
                                      <b>{formatValue(oldVal)}</b> ➝{" "}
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

      {/* Completion Modal (Regular) */}
      {selectedRequest && (
        <div
          className="cr-modal-overlay"
          onClick={() => setSelectedRequest(null)}
        >
          <div
            className="cr-modal glass-modal"
            onClick={(e) => e.stopPropagation()} // prevent closing when clicking inside
          >
            <div className="cr-modal-title">
              <h3>
                {" "}
                🔑 Assign Credentials to{" "}
                <span>{selectedRequest.employeeId}</span>
              </h3>
            </div>

            <div className="cr-modal-content">
              <div className="cr-form-row">
                <label className="cr-label">Windows ID</label>
                <input
                  type="text"
                  className="cr-input"
                  value={assignedWindowsId}
                  onChange={(e) => setAssignedWindowsId(e.target.value)}
                  placeholder="Enter Windows ID"
                />
              </div>

              <div className="cr-form-row">
                <label className="cr-label">Email ID</label>
                <input
                  type="text"
                  className="cr-input"
                  value={assignedEmailId}
                  onChange={handleEmailChange}
                  placeholder="Enter Email ID"
                />
                {emailError && <p className="error-text">{emailError}</p>}
              </div>

              <div className="cr-form-row">
                <label className="cr-label">Internet ID</label>
                <input
                  type="text"
                  className="cr-input"
                  value={assignedInternetId}
                  onChange={(e) => setAssignedInternetId(e.target.value)}
                  placeholder="Enter Internet ID"
                />
              </div>

              <div className="cr-form-row">
                <label className="cr-label">Remarks</label>
                <textarea
                  className="cr-input"
                  value={remarks[selectedRequest._id] || ""}
                  onChange={(e) =>
                    setRemarks({
                      ...remarks,
                      [selectedRequest._id]: e.target.value,
                    })
                  }
                  placeholder="Enter completion remarks (optional)"
                  rows="4"
                />
              </div>
            </div>

            <div className="cr-modal-actions">
              <button className="cr-btn cr-btn-save" onClick={submitCompletion}>
                💾 Submit
              </button>
              <button
                className="cr-btn cr-btn-cancel"
                onClick={() => setSelectedRequest(null)}
              >
                ✖ Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Completion Modal (Asset) */}
      {selectedAssetRequest && (
        <div className="cr-modal-overlay">
          <div className="cr-modal glass-modal">
            <div className="cr-modal-title">
              <h3>
                {" "}
                Complete Asset Request for {selectedAssetRequest.employeeId}
              </h3>
            </div>
            <div className="cr-modal-content">
              <div className="cr-form-row">
                <label className="cr-label">Make</label>
                <input
                  type="text"
                  className="cr-input"
                  value={completionData.asset}
                  onChange={(e) =>
                    setCompletionData({
                      ...completionData,
                      asset: e.target.value,
                    })
                  }
                  placeholder="Dell / HP/ Other.."
                />{" "}
              </div>
              <div className="cr-form-row">
                {" "}
                <label className="cr-label">Model</label>
                <input
                  type="text"
                  className="cr-input"
                  value={completionData.model}
                  onChange={(e) =>
                    setCompletionData({
                      ...completionData,
                      model: e.target.value,
                    })
                  }
                  placeholder="Enter model"
                />
              </div>
              <div className="cr-form-row">
                {" "}
                <label className="cr-label">Serial Number</label>
                <input
                  type="text"
                  className="cr-input"
                  value={completionData.serialNumber}
                  onChange={(e) =>
                    setCompletionData({
                      ...completionData,
                      serialNumber: e.target.value,
                    })
                  }
                  placeholder="Enter serial number"
                />
              </div>
              <div className="cr-form-row">
                {" "}
                <label className="cr-label">Completion Remarks</label>
                <textarea
                  className="cr-input"
                  value={completionData.remarks || ""}
                  onChange={(e) =>
                    setCompletionData({
                      ...completionData,
                      remarks: e.target.value,
                    })
                  }
                  placeholder="Enter completion remarks"
                  rows="4"
                />
              </div>
            </div>

            <div className="cr-modal-actions">
              <button
                className="cr-btn cr-btn-save"
                onClick={submitAssetCompletion}
              >
                💾 Submit
              </button>
              <button
                className="cr-btn cr-btn-cancel"
                onClick={() => setSelectedAssetRequest(null)}
              >
                ✖ Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {processing && (
        <div className="fullscreen-overlay">
          <div className="loader-content">
            <div className="spinner"></div>
            <p>Processing your request...</p>
          </div>
        </div>
      )}
      {/* Modify Modal */}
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
      <ModifyAssetModal
        show={showAssetModal}
        editData={editData}
        setEditData={setEditData}
        saveModification={saveAssetModification}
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
}

export default CompleteRequest;
