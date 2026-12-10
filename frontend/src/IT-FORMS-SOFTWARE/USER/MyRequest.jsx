// MyRequests.jsx (Main component)
import React, { useEffect, useState, useMemo } from "react";
import "../PENDING/PendingHRRequests.css";
import ModifyRequestModal from "../PENDING/ModifyRequestModal";
import ModifyAssetModal from "../PENDING/ModifyAssetModal";
import "./MyRequest.css";
import Timeline from "../PENDING/Timeline";
import StatusDialog from "../components/StatusDialog";

const MyRequests = () => {
  const [requests, setRequests] = useState([]);
  const [assetRequests, setAssetRequests] = useState([]);
  const [actedRequests, setActedRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [, setError] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [auditLogs, setAuditLogs] = useState({});
  const [filter, setFilter] = useState("all");

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditReqId, setAuditReqId] = useState(null);

  const [showResubmitModal, setShowResubmitModal] = useState(false);
  const [resubmitTarget, setResubmitTarget] = useState(null);
  const [resubmitRemarks, setResubmitRemarks] = useState("");

  const token = sessionStorage.getItem("token");
  const employeeId = sessionStorage.getItem("employeeId");

  // ==================== TIMELINE STATE ====================
  const [showTimeline, setShowTimeline] = useState(false);
  const [timelineRequestId, setTimelineRequestId] = useState(null);
  const [timelineRequestType, setTimelineRequestType] = useState("");
  const [statusDialog, setStatusDialog] = useState({
    open: false,
    title: "",
    message: "",
    severity: "success",
  });

  const raisedAccessRequests = useMemo(
    () =>
      requests.filter(
        (req) =>
          req.requesterEmpId === employeeId || req.employeeId === employeeId,
      ),
    [requests, employeeId],
  );

  const raisedAssetRequests = useMemo(
    () =>
      assetRequests.filter(
        (req) =>
          req.requesterEmpId === employeeId || req.employeeId === employeeId,
      ),
    [assetRequests, employeeId],
  );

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

  // ======================================================
  // PROCESS ACTED REQUESTS - UNIQUE WITH MULTIPLE APPROVALS
  // ======================================================
  const processedActedRequests = useMemo(() => {
    if (!actedRequests.length) return [];

    // Group by request ID
    const requestMap = new Map();

    actedRequests.forEach((req) => {
      const requestId = req._id;
      if (!requestMap.has(requestId)) {
        // First time seeing this request
        requestMap.set(requestId, {
          ...req,
          approvalCount: 1,
          multipleApprovals: false,
          approvers: [
            {
              name: req.approverName || "Unknown",
              id: req.approverEmployeeId,
              date: req.approvedAt || req.createdAt,
            },
          ],
          latestApproval: req.approvedAt || req.createdAt,
        });
      } else {
        // Already exists - update with multiple approval info
        const existing = requestMap.get(requestId);
        const newApprover = {
          name: req.approverName || "Unknown",
          id: req.approverEmployeeId,
          date: req.approvedAt || req.createdAt,
        };

        // Check if it's a different approver (not the same person approving multiple times)
        const isDifferentApprover = !existing.approvers.some(
          (approver) => approver.id === newApprover.id,
        );

        requestMap.set(requestId, {
          ...existing,
          approvalCount: existing.approvalCount + 1,
          multipleApprovals: existing.multipleApprovals || isDifferentApprover,
          approvers: [...existing.approvers, newApprover],
          latestApproval:
            new Date(req.approvedAt || req.createdAt) >
              new Date(existing.latestApproval)
              ? req.approvedAt || req.createdAt
              : existing.latestApproval,
        });
      }
    });

    // Convert map to array and sort by latest approval date
    return Array.from(requestMap.values()).sort(
      (a, b) => new Date(b.latestApproval) - new Date(a.latestApproval),
    );
  }, [actedRequests]);


  const [, setProcessing] = useState(false);


  // Update the resume function to handle both HR and Asset requests
  const handleResumeAction = async (id, type) => {
    if (!window.confirm("Are you sure you want to resume this request?"))
      return;

    setProcessing(true);
    try {
      let endpoint;
      if (type === "hr") {
        endpoint = `https://apodashboard:5050/api/requests/${id}/resume`;
      } else {
        endpoint = `https://apodashboard:5050/api/asset-request/${id}/resume`;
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

      await Promise.all([loadRequests(), loadAssetRequests(), loadActedRequests()]);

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

  // ======================================================
  // LOAD ALL REQUESTS
  // ======================================================
  useEffect(() => {
    const loadAll = async () => {
      try {
        setLoading(true);
        await Promise.all([
          loadRequests(),
          loadAssetRequests(),
          loadActedRequests(),
        ]);
      } catch (err) {
        console.error("loadAll error:", err);
        setStatusDialog({
          open: true,
          title: "Error",
          message: "Error loading requests",
          severity: "error",
        });
      } finally {
        setLoading(false);
      }
    };

    loadAll();
  }, []);

  // ======================================================
  // LOAD ACCESS REQUESTS (Annexure-1)
  // ======================================================
  const loadRequests = async () => {
    try {
      const res = await fetch("https://apodashboard:5050/api/my-access-requests", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const raw = await res.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = raw;
      }

      if (!res.ok) {
        console.error("loadRequests failed:", res.status, data);
        throw new Error("Failed to fetch Access Requests");
      }

      const filtered = (Array.isArray(data) ? data : []).filter(
        (req) =>
          req.requesterEmpId === employeeId || req.employeeId === employeeId,
      );

      setRequests(filtered);
    } catch (err) {
      console.error("Error loading My Requests:", err);
      setError("Error loading My Requests");
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Error loading My Requests",
        severity: "error",
      });
    }
  };

  // ======================================================
  // LOAD ASSET REQUESTS (Annexure-2)
  // ======================================================
  const loadAssetRequests = async () => {
    try {
      const res = await fetch("https://apodashboard:5050/api/asset-request/my", {
        headers: { Authorization: `Bearer ${token}` },
      });

      const raw = await res.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = raw;
      }

      if (!res.ok) {
        console.error("loadAssetRequests failed:", res.status, data);
        throw new Error("Failed to fetch Asset Requests");
      }

      const filtered = (Array.isArray(data) ? data : []).filter(
        (req) =>
          req.requesterEmpId === employeeId || req.employeeId === employeeId,
      );

      setAssetRequests(filtered);
    } catch (err) {
      console.error(err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Error loading Asset Requests",
        severity: "error",
      });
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
    remarks: "Remarks",
  };

  // Normalize keys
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

  // ======================================================
  // LOAD REQUESTS I APPROVED
  // ======================================================
  const loadActedRequests = async () => {
    try {
      const res = await fetch(
        "https://apodashboard:5050/api/my-approved-requests",
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (res.status === 204) {
        setActedRequests([]);
        return;
      }

      const raw = await res.text();
      let data;
      try {
        data = JSON.parse(raw);
      } catch {
        data = raw;
      }

      if (!res.ok) {
        console.error("loadActedRequests failed:", res.status, data);
        throw new Error("Failed to fetch Acted Requests");
      }

      setActedRequests(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Error loading acted requests",
        severity: "error",
      });
    }
  };

  // ======================================================
  // AUDIT LOGS
  // ======================================================
  const loadAuditLogs = async (id) => {
    if (auditLogs[id]) return;

    try {
      const res = await fetch(`https://apodashboard:5050/api/audit/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) throw new Error("Failed to fetch audit logs");

      const logs = await res.json();
      setAuditLogs((prev) => ({ ...prev, [id]: logs }));
    } catch (err) {
      console.error("Error fetching audit logs:", err);
    }
  };

  const toggleExpand = (id) => {
    setExpandedId(expandedId === id ? null : id);
    if (expandedId !== id) loadAuditLogs(id);
  };

  // ======================================================
  // RESUBMIT
  // ======================================================
  const handleResubmit = async () => {
    if (!resubmitTarget) return;

    try {
      const isAsset = resubmitTarget.type === "asset";

      const url = isAsset
        ? `https://apodashboard:5050/api/asset-requests/${resubmitTarget.id}/resubmit-after-completion`
        : `https://apodashboard:5050/api/requests/${resubmitTarget.id}/resubmit-after-completion`;

      const res = await fetch(url, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ remarks: resubmitRemarks }),
      });

      const data = await res.json();

      if (!res.ok) {
        setStatusDialog({
          open: true,
          title: "Error",
          message: data.error || "Failed to resubmit request",
          severity: "error",
        });
        return;
      }

      setStatusDialog({
        open: true,
        title: "Success",
        message: "Request resubmitted successfully",
        severity: "success",
      });

      setShowResubmitModal(false);
      setResubmitTarget(null);
      setResubmitRemarks("");

      await loadRequests();
      await loadAssetRequests();
      await loadActedRequests();
    } catch (err) {
      console.error("Resubmit error:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Failed to resubmit",
        severity: "error",
      });
    }
  };

  // ======================================================
  // UI START
  // ======================================================
  if (loading) return <p className="phr-loading">Loading...</p>;

  return (
    <div className="phr-requests-container">
      <div className="phr-filter-box">
        <div
          className="phr-filter-tabs"
          role="tablist"
          aria-label="Request filters"
        >
          <button
            type="button"
            role="tab"
            aria-selected={filter === "all"}
            className={`phr-tab ${filter === "all" ? "active" : ""}`}
            onClick={() => setFilter("all")}
          >
            All Requests
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "annexure1"}
            className={`phr-tab ${filter === "annexure1" ? "active" : ""}`}
            onClick={() => setFilter("annexure1")}
          >
            Annexure-1
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "annexure2"}
            className={`phr-tab ${filter === "annexure2" ? "active" : ""}`}
            onClick={() => setFilter("annexure2")}
          >
            Annexure-2
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "approved"}
            className={`phr-tab ${filter === "approved" ? "active" : ""}`}
            onClick={() => setFilter("approved")}
          >
            Requests I Approved
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={filter === "raised"}
            className={`phr-tab ${filter === "raised" ? "active" : ""}`}
            onClick={() => setFilter("raised")}
          >
            Requests I Raised
          </button>
        </div>

        {/* Show count for approved requests */}
        {filter === "approved" && (
          <div className="phr-approved-count">
            Showing {processedActedRequests.length} unique request(s)
            {actedRequests.length > processedActedRequests.length &&
              ` (from ${actedRequests.length} total approvals)`}
          </div>
        )}
      </div>

      {(filter === "all" || filter === "approved") && (
        <>
          <h3 className="phr-section-title">
            <span className="phr-title-icon">✅</span>
            Requests I Approved
            {processedActedRequests.length > 0 && (
              <span className="phr-badge">
                {processedActedRequests.length} unique
              </span>
            )}
          </h3>

          {processedActedRequests.length === 0 ? (
            <p className="phr-no-data">No approved requests yet.</p>
          ) : (
            processedActedRequests.map((req) => (
              <RequestCard
                key={req._id}
                req={req}
                expandedId={expandedId}
                toggleExpand={toggleExpand}
                auditLogs={auditLogs}
                setAuditReqId={setAuditReqId}
                setShowAuditModal={setShowAuditModal}
                loadAuditLogs={loadAuditLogs}
                handleShowTimeline={handleShowTimeline}
                handleResumeAction={handleResumeAction}
                onRequestUpdated={() =>
                  Promise.all([
                    loadRequests(),
                    loadAssetRequests(),
                    loadActedRequests(),
                  ])
                }
                isActedRequest={true}
                approvalInfo={{
                  count: req.approvalCount,
                  multiple: req.multipleApprovals,
                  approvers: req.approvers,
                }}
              />
            ))
          )}
        </>
      )}

      {filter === "raised" && (
        <>
          <h3 className="phr-section-title">Requests I Raised</h3>

          <h4 className="phr-subsection-title">Access Requests (Annexure-1)</h4>
          {raisedAccessRequests.length === 0 ? (
            <p className="phr-no-data">No Access Requests.</p>
          ) : (
            raisedAccessRequests.map((req) => (
              <RequestCard
                key={req._id}
                req={req}
                expandedId={expandedId}
                toggleExpand={toggleExpand}
                auditLogs={auditLogs}
                setAuditReqId={setAuditReqId}
                setShowAuditModal={setShowAuditModal}
                loadAuditLogs={loadAuditLogs}
                handleShowTimeline={handleShowTimeline}
                handleResumeAction={handleResumeAction}
                onRequestUpdated={() =>
                  Promise.all([
                    loadRequests(),
                    loadAssetRequests(),
                    loadActedRequests(),
                  ])
                }
                onResubmit={() => {
                  setResubmitTarget({ type: "access", id: req._id });
                  setShowResubmitModal(true);
                }}
                isActedRequest={false}
              />
            ))
          )}

          <h4 className="phr-subsection-title">Asset Requests (Annexure-2)</h4>
          {raisedAssetRequests.length === 0 ? (
            <p className="phr-no-data">No Asset Requests.</p>
          ) : (
            raisedAssetRequests.map((req) => (
              <RequestCard
                key={req._id}
                req={req}
                expandedId={expandedId}
                toggleExpand={toggleExpand}
                auditLogs={auditLogs}
                setAuditReqId={setAuditReqId}
                setShowAuditModal={setShowAuditModal}
                loadAuditLogs={loadAuditLogs}
                handleShowTimeline={handleShowTimeline}
                handleResumeAction={handleResumeAction}
                onRequestUpdated={() =>
                  Promise.all([
                    loadRequests(),
                    loadAssetRequests(),
                    loadActedRequests(),
                  ])
                }
                onResubmit={() => {
                  setResubmitTarget({ type: "asset", id: req._id });
                  setShowResubmitModal(true);
                }}
                isActedRequest={false}
              />
            ))
          )}
        </>
      )}

      {(filter === "all" || filter === "annexure1") && (
        <>
          <h3 className="phr-section-title">
            <span className="phr-title-icon">📝</span>
            Access Requests (Annexure-1)
          </h3>
          {requests.length === 0 && (
            <p className="phr-no-data">No Access Requests.</p>
          )}

          {requests.map((req) => (
            <RequestCard
              key={req._id}
              req={req}
              expandedId={expandedId}
              toggleExpand={toggleExpand}
              auditLogs={auditLogs}
              setAuditReqId={setAuditReqId}
              setShowAuditModal={setShowAuditModal}
              loadAuditLogs={loadAuditLogs}
              handleShowTimeline={handleShowTimeline}
              handleResumeAction={handleResumeAction}
              onRequestUpdated={() =>
                Promise.all([loadRequests(), loadAssetRequests(), loadActedRequests()])
              }
              onResubmit={() => {
                setResubmitTarget({ type: "access", id: req._id });
                setShowResubmitModal(true);
              }}
              isActedRequest={false}
            />
          ))}
        </>
      )}

      {(filter === "all" || filter === "annexure2") && (
        <>
          <h3 className="phr-section-title">
            <span className="phr-title-icon">📦</span>
            Asset Requests (Annexure-2)
          </h3>
          {assetRequests.length === 0 && (
            <p className="phr-no-data">No Asset Requests.</p>
          )}

          {assetRequests.map((req) => (
            <RequestCard
              key={req._id}
              req={req}
              expandedId={expandedId}
              toggleExpand={toggleExpand}
              auditLogs={auditLogs}
              setAuditReqId={setAuditReqId}
              setShowAuditModal={setShowAuditModal}
              loadAuditLogs={loadAuditLogs}
              handleShowTimeline={handleShowTimeline}
              handleResumeAction={handleResumeAction}
              onRequestUpdated={() =>
                Promise.all([loadRequests(), loadAssetRequests(), loadActedRequests()])
              }
              onResubmit={() => {
                setResubmitTarget({ type: "asset", id: req._id });
                setShowResubmitModal(true);
              }}
              isActedRequest={false}
            />
          ))}
        </>
      )}

      {/* ======================================================
          RESUBMIT MODAL
      ======================================================= */}
      {showResubmitModal && resubmitTarget && (
        <div
          className="phr-modal-overlay"
          onClick={() => setShowResubmitModal(false)}
        >
          <div
            className="phr-modal glass-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <h3>Confirm Resubmission</h3>
            <p>
              This request will be routed to:
              <br />
              <b>Department Head → IT Admin</b>
            </p>

            <textarea
              placeholder="Remarks (optional)"
              value={resubmitRemarks}
              onChange={(e) => setResubmitRemarks(e.target.value)}
            />

            <div className="phr-modal-actions">
              <button
                className="phr-btn cancel"
                onClick={() => setShowResubmitModal(false)}
              >
                Cancel
              </button>
              <button className="phr-btn confirm" onClick={handleResubmit}>
                🔄 Resubmit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================
          TIMELINE MODAL
      ======================================================= */}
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

      {/* ======================================================
          AUDIT MODAL
      ======================================================= */}
      {showAuditModal && auditReqId && (
        <div
          className="phr-modal-overlay"
          onClick={() => setShowAuditModal(false)}
        >
          <div
            className="phr-modal glass-modal audit-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="audit-header">
              <h3>📜 Check Status</h3>
              <button
                className="audit-close"
                onClick={() => setShowAuditModal(false)}
              >
                ✖
              </button>
            </div>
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

                          {parsedRemarks &&
                            parsedRemarks.old &&
                            parsedRemarks.new ? (
                            <div className="audit-changes">
                              {Object.keys(parsedRemarks.new).map(
                                (rawField) => {
                                  const field = normalizeKey(rawField);
                                  const oldVal = parsedRemarks.old[rawField];
                                  const newVal = parsedRemarks.new[rawField];
                                  const label = fieldLabels[field] || field;

                                  if (field === "folders") {
                                    const oldFolders = oldVal || [];
                                    const newFolders = newVal || [];

                                    const added = newFolders.filter(
                                      (nf) =>
                                        !oldFolders.some(
                                          (of) => of.name === nf.name,
                                        ),
                                    );
                                    const removed = oldFolders.filter(
                                      (of) =>
                                        !newFolders.some(
                                          (nf) => nf.name === of.name,
                                        ),
                                    );
                                    const modified = newFolders.filter((nf) => {
                                      const of = oldFolders.find(
                                        (of) => of.name === nf.name,
                                      );
                                      return (
                                        of &&
                                        (of.read !== nf.read ||
                                          of.write !== nf.write)
                                      );
                                    });

                                    return (
                                      <div
                                        key={field}
                                        className="audit-folder-changes"
                                      >
                                        {added.length > 0 && (
                                          <p>
                                            📂 <b>Added Folders:</b>{" "}
                                            {added
                                              .map((f) => formatFolder(f))
                                              .join(", ")}
                                          </p>
                                        )}
                                        {removed.length > 0 && (
                                          <p>
                                            🗑 <b>Removed Folders:</b>{" "}
                                            {removed
                                              .map((f) => formatFolder(f))
                                              .join(", ")}
                                          </p>
                                        )}
                                        {modified.length > 0 && (
                                          <p>
                                            ✏️ <b>Updated Folders:</b>
                                            {modified.map((f) => {
                                              const of = oldFolders.find(
                                                (of) => of.name === f.name,
                                              );
                                              return (
                                                <span key={f.name}>
                                                  {" "}
                                                  {formatFolder(of)} ➝{" "}
                                                  {formatFolder(f)}
                                                </span>
                                              );
                                            })}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  }

                                  if (
                                    field === "credentials" ||
                                    field === "permissions"
                                  ) {
                                    const oldCreds = oldVal || [];
                                    const newCreds = newVal || [];

                                    const assigned = newCreds.filter(
                                      (nc) =>
                                        !oldCreds.some(
                                          (oc) => oc.user === nc.user,
                                        ),
                                    );
                                    const revoked = oldCreds.filter(
                                      (oc) =>
                                        !newCreds.some(
                                          (nc) => nc.user === oc.user,
                                        ),
                                    );

                                    return (
                                      <div
                                        key={field}
                                        className="audit-credentials"
                                      >
                                        {assigned.length > 0 && (
                                          <p>
                                            🔑 <b>Credentials Assigned:</b>{" "}
                                            {assigned
                                              .map(
                                                (c) => `${c.user} (${c.role})`,
                                              )
                                              .join(", ")}
                                          </p>
                                        )}
                                        {revoked.length > 0 && (
                                          <p>
                                            ❌ <b>Credentials Revoked:</b>{" "}
                                            {revoked
                                              .map(
                                                (c) => `${c.user} (${c.role})`,
                                              )
                                              .join(", ")}
                                          </p>
                                        )}
                                      </div>
                                    );
                                  }

                                  return (
                                    <p key={field}>
                                      {label} changed from{" "}
                                      <b>{formatValue(oldVal)}</b> ➝{" "}
                                      <b>{formatValue(newVal)}</b>
                                    </p>
                                  );
                                },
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

      <StatusDialog
        open={statusDialog.open}
        onClose={() =>
          setStatusDialog({
            open: false,
            title: "",
            message: "",
            severity: "success",
          })
        }
        title={statusDialog.title}
        message={statusDialog.message}
        severity={statusDialog.severity}
      />
    </div>
  );
};

// ======================================================
// REUSABLE CARD COMPONENT - UPDATED FOR MULTIPLE APPROVALS
// ======================================================
const RequestCard = ({
  req,
  expandedId,
  toggleExpand,
  auditLogs,
  setAuditReqId,
  setShowAuditModal,
  loadAuditLogs,
  handleShowTimeline,
  handleResumeAction,
  onRequestUpdated,
  onResubmit,
  isActedRequest = false,
  approvalInfo = null, // { count, multiple, approvers }
}) => {
  const [showModal, setShowModal] = useState(false);
  const [showAssetModal, setShowAssetModal] = useState(false);
  const [editData, setEditData] = useState({});
  const [editId, setEditId] = useState(null);
  const [processing, setProcessing] = useState(false);

  const token = sessionStorage.getItem("token");

  // Calculate if this request has multiple approvals (for highlighted display)
  const hasMultipleApprovals = isActedRequest && approvalInfo?.multiple;
  const normalizedStatus = String(req.status || "").toLowerCase();
  const isOnHold = normalizedStatus === "onhold";
  const requestType = req.assetRequest ? "asset" : "hr";
  const canContinueOnHold = isOnHold && !isActedRequest;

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
      remarks: req.remarks || "",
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
      remarks: req.remarks || "",
    });
    setShowAssetModal(true);
  };

  // Save HR modification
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
        },
      );
      if (!res.ok) throw new Error("Modification failed");
      setShowModal(false);
      if (onRequestUpdated) await onRequestUpdated();
    } catch (err) {
      console.error("Error modifying request:", err);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className={`phr-request-card ${hasMultipleApprovals ? "multiple-approval" : ""}`}
    >
      {/* Header with multiple approval badge */}
      <div className="phr-request-header" onClick={() => toggleExpand(req._id)}>
        <div className="phr-header-left">
          <b>
            {req.firstName} {req.lastName}
          </b>{" "}
          — {req.department}
          {/* Multiple approval badge */}
          {hasMultipleApprovals && (
            <span
              className="phr-multiple-approval-badge"
              title={`Approved by ${approvalInfo.approvers.length} different approvers`}
            >
              🔄 {approvalInfo.approvers.length}x approved
            </span>
          )}
          {/* Single but multiple times badge */}
          {isActedRequest &&
            approvalInfo?.count > 1 &&
            !hasMultipleApprovals && (
              <span
                className="phr-single-multi-badge"
                title="Same approver approved multiple times"
              >
                ✅ {approvalInfo.count}x
              </span>
            )}
        </div>

        <div className="phr-header-annexure">
          {req.assetRequest ? "Annexure-2" : "Annexure-1"}
        </div>

        <div className="phr-header-status">
          <span className={`phr-status ${req.status}`}>{req.status}</span>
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
                hour12: false,
              })}
            </p>
          </div>

          {/* Panels */}
          <div className="phr-panels-row">
            {/* Access details for Annexure-1 */}
            {!req.assetRequest && (
              <>
                <div className="phr-panels-row">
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

                  {/* Folder Access */}
                  {req.folders?.length > 0 && (
                    <div className="phr-folder-section glass-panel">
                      <h4>Folders</h4>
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
                    </div>
                  )}
                </div>
              </>
            )}

            {/* Asset details for Annexure-2 */}
            {req.assetRequest && (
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
            )}
          </div>

          <div className="phr-request-actions">
            <button
              className="phr-timeline-btn"
              onClick={() =>
                handleShowTimeline(
                  req._id,
                  req.assetRequest ? "Annexure-2" : "Annexure-1",
                )
              }
              title="View Timeline"
            >
              📅 Timeline
            </button>

            <button
              className="phr-btn audit"
              onClick={() => {
                setAuditReqId(req._id);
                setShowAuditModal(true);
                if (!auditLogs[req._id]) loadAuditLogs(req._id);
              }}
            >
              🔍 Check Status
            </button>

            {canContinueOnHold && (
              <>
                <button
                  className="dha-modify-btn"
                  onClick={() =>
                    req.assetRequest ? enableAssetEdit(req) : enableEdit(req)
                  }
                  title="Modify Request"
                >
                  ✏️ Modify
                </button>
                {isOnHold && (
                  <button
                    className="held-action-btn resume-btn"
                    onClick={() => handleResumeAction(req._id, requestType)}
                    disabled={processing}
                  >
                    ▶️ {processing ? "Resuming..." : "Resume"}
                  </button>
                )}
              </>
            )}

            {/* Resubmit button only for completed/declined requests (not for acted requests) */}
            {!isActedRequest &&
              normalizedStatus === "completed" &&
              onResubmit && (
                <button className="phr-btn resubmit" onClick={onResubmit}>
                  🔄 Resubmit
                </button>
              )}
          </div>
        </div>
      )}

      {/* Modals */}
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
              remarks: editData.remarks || "",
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
              },
            );
            if (!res.ok) throw new Error("Asset modification failed");
            setShowAssetModal(false);
            if (onRequestUpdated) await onRequestUpdated();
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

export default MyRequests;
