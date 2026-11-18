import React from "react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./FormDashboardPage.css";
import axios from "axios";
import Timeline from "../IT-FORMS-SOFTWARE/PENDING/Timeline";

import {
  Box,
  Button,
  Grid,
  TextField,
  Typography,
  Paper,
  Alert,
  CircularProgress,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from "@mui/material";
import { Tooltip } from "@mui/material";

const cards = [
  {
    label: "Annexure 1",
    img: require("../styles/paper.png"),
    link: "/annexure1",
    tooltip:
      "Request for new Windows ID, Email ID and Internet ID And Folder Access.",
  },
  {
    label: "Annexure 2",
    img: require("../styles/promissory-note.png"),
    link: "/annexure2",
    tooltip: "Request for new IT Asset like Laptop, Destop and Other.....",
  },
  {
    label: "Annexure 3",
    img: require("../styles/inventory.png"),
    link: "/itassetsform",
    tooltip:
      "Request for new , replacement , transfer IT Asset like Keyborad , Mouse , Display and Other.....",
  },
  {
    label: "Login",
    img: require("../styles/login (1).png"),
    link: "/login2",
    tooltip: "Login to your account",
  },
];

const FormDashboardPage = () => {
  const navigate = useNavigate();

  const [searchId, setSearchId] = React.useState("");
  const [searchLoading, setSearchLoading] = React.useState(false);
  const [searchError, setSearchError] = React.useState("");
  const [searchResults, setSearchResults] = React.useState([]);
  const [selectedAuditRequest, setSelectedAuditRequest] = useState(null);
  const [nextApprovalStage, setNextApprovalStage] = useState("");

  const handleSearch = async () => {
    const query = searchId.trim();
    if (!query) {
      setSearchError("Please enter a Request Number to search.");
      setSearchResults([]);
      return;
    }
    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);

    try {
      const token =
        sessionStorage.getItem("token") || localStorage.getItem("token");
      const response = await axios.get(
        "https://01-30225:1010/api/search-request",
        {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          params: { requestNumber: query },
        },
      );
      setSearchResults(response.data || []);
    } catch (err) {
      setSearchError(
        err.response?.data?.error || "Request not found or server error.",
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const [showTimeline, setShowTimeline] = useState(false);
  const [timelineRequestId, setTimelineRequestId] = useState(null);
  const [timelineRequestType, setTimelineRequestType] = useState("");

  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null); // { type, request }
  const [editPassword, setEditPassword] = useState("");
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState("");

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

  const openEditDialog = (entry) => {
    setEditTarget(entry);
    setEditPassword("");
    setEditError("");
    setEditDialogOpen(true);
  };

  const handleVerifyAndEdit = async () => {
    if (!editTarget?.request) return;
    if (!editPassword.trim()) {
      setEditError("Please enter the password from your email.");
      return;
    }

    setEditLoading(true);
    setEditError("");
    try {
      const response = await axios.post(
        "https://01-30225:1010/api/requests/verify-edit",
        {
          requestNumber: editTarget.request.requestNumber,
          password: editPassword.trim(),
        },
      );

      const { type, request, editToken } = response.data || {};
      const path = type === "asset" ? "/annexure2" : "/annexure1";

      setEditDialogOpen(false);
      navigate(path, {
        state: {
          editMode: true,
          editPassword: editToken || editPassword.trim(),
          request,
          requestType: type,
        },
      });
    } catch (err) {
      setEditError(
        err.response?.data?.error || "Invalid password or request not editable.",
      );
    } finally {
      setEditLoading(false);
    }
  };

  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditReqId, setAuditReqId] = useState(null);
  const [auditLogs, setAuditLogs] = useState({});

  const token = sessionStorage.getItem("token");

  // Load Audit Logs
  const loadAuditLogs = async (id, type = "access") => {
    if (auditLogs[id]) return; // prevent duplicate fetch
    try {
      const auditUrl =
        type === "it"
          ? `https://01-30225:1010/api/annexure3/${id}/status`
          : `https://01-30225:1010/api/audit/${id}`;

      const res = await fetch(auditUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      const logs = await res.json();
      setAuditLogs((prev) => ({ ...prev, [id]: logs }));
    } catch (err) {
      console.error("Error fetching audit logs:", err);
    }
  };

  // Load Next Approval Stage from timeline endpoint
  const loadNextApprovalStage = async (id, type = "access") => {
    try {
      const timelineUrl =
        type === "it"
          ? `https://01-30225:1010/api/annexure3/${id}/timeline`
          : `https://01-30225:1010/api/requests/${id}/timeline`;

      const res = await fetch(timelineUrl, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch timeline");
      const timeline = await res.json();

      const stageName =
        timeline?.currentStage?.name ||
        timeline?.currentStage?.displayName ||
        timeline?.nextStage?.name ||
        timeline?.nextStage?.displayName ||
        "";

      setNextApprovalStage(stageName || "");
    } catch (err) {
      console.error("Error fetching next approval stage:", err);
      setNextApprovalStage("");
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
    `${f.name || "Unnamed"} (Read ${f.read ? "✔" : "✖"}, Write ${
      f.write ? "✔" : "✖"
    })`;

  return (
    <div className="lgd-container">
      <Box sx={{ mb: 2, width: "70%", maxWidth: 1200, mx: "auto" }}>
        {/* Search Header */}
        <Paper
          elevation={2}
          sx={{
            p: 1.5,
            mb: 2,
            background: "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
            color: "white",
          }}
        >
          <Typography variant="h5" sx={{ mb: 2, fontWeight: 600 }}>
            🔍 Track Your Request
          </Typography>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={8}>
              <TextField
                label="Enter Request Number"
                placeholder="A1-202603-00001 / A2-202603-00001 / A3-..."
                value={searchId}
                onChange={(e) => setSearchId(e.target.value)}
                fullWidth
                size="small"
                sx={{
                  backgroundColor: "rgba(255,255,255,0.9)",
                  borderRadius: 2,
                  "& .MuiOutlinedInput-root": {
                    "&:hover fieldset": {
                      borderColor: "#ffffff",
                    },
                  },
                }}
              />
            </Grid>
            <Grid item xs={12} sm={4}>
              <Button
                variant="contained"
                onClick={handleSearch}
                disabled={searchLoading}
                fullWidth
                size="small"
                sx={{
                  height: "40px",
                  backgroundColor: "#ffffff",
                  color: "#667eea",
                  fontWeight: 600,
                  fontSize: "1.1rem",
                  "&:hover": {
                    backgroundColor: "#f0f0f0",
                    transform: "translateY(-2px)",
                    boxShadow: "0 5px 15px rgba(0,0,0,0.3)",
                  },
                  transition: "all 0.3s ease",
                }}
              >
                {searchLoading ? (
                  <CircularProgress size={24} color="inherit" />
                ) : (
                  "Search"
                )}
              </Button>
            </Grid>
          </Grid>
        </Paper>

        {/* Error Alert */}
        {searchError && (
          <Alert
            severity="error"
            sx={{
              mb: 2,
              borderRadius: 2,
              animation: "slideIn 0.3s ease-out",
              "& .MuiAlert-icon": {
                fontSize: "1.5rem",
              },
            }}
          >
            {searchError}
          </Alert>
        )}

        {/* Search Results */}
        {searchResults.length > 0 && (
          <Paper
            elevation={3}
            sx={{
              p: 3,
              borderRadius: 3,
              background: "rgba(255,255,255,0.95)",
              backdropFilter: "blur(10px)",
            }}
          >
            {/* Results Header */}
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                mb: 3,
                pb: 2,
                borderBottom: "2px solid #f0f0f0",
              }}
            >
              <Typography variant="h5" sx={{ fontWeight: 600, color: "#333" }}>
                📋 Search Results
              </Typography>
              <Chip
                label={`${searchResults.length} Request${searchResults.length > 1 ? "s" : ""} Found`}
                color="primary"
                sx={{ fontWeight: 600, fontSize: "0.9rem" }}
              />
            </Box>

            {/* Results Grid */}
            <Grid container spacing={2}>
              {searchResults.map((entry, idx) => {
                const req = entry.request;
                const requestType =
                  entry.type === "access"
                    ? "Annexure-1"
                    : entry.type === "asset"
                      ? "Annexure-2"
                      : "Annexure-3";

                const isAnnexure3 =
                  requestType === "Annexure-3" ||
                  (req.requestNumber || "").startsWith("A3");

                return (
                  <Grid item xs={12} key={`${entry.type}-${req._id || idx}`}>
                    <Paper
                      elevation={2}
                      sx={{
                        p: 3,
                        borderRadius: 2,
                        border: "1px solid #e0e0e0",
                        cursor: "pointer",
                        transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
                        position: "relative",
                        overflow: "hidden",
                        "&:hover": {
                          transform: "translateY(-4px)",
                          boxShadow: "0 12px 30px rgba(102, 126, 234, 0.2)",
                          borderColor: "#667eea",
                        },
                        "&::before": {
                          content: '""',
                          position: "absolute",
                          top: 0,
                          left: 0,
                          width: "4px",
                          height: "100%",
                          background:
                            "linear-gradient(135deg, #667eea, #764ba2)",
                          transition: "all 0.3s ease",
                        },
                        "&:hover::before": {
                          width: "6px",
                        },
                      }}
                    >
                      <Grid container spacing={2}>
                        {/* Left Section - Request Info */}
                        <Grid item xs={12} md={8}>
                          {/* Request Type Badge */}
                          <Box
                            sx={{
                              display: "flex",
                              alignItems: "center",
                              gap: 2,
                              mb: 2,
                            }}
                          >
                            <Box
                              sx={{
                                background:
                                  "linear-gradient(135deg, #667eea20, #764ba220)",
                                color: "#4a3f7a",
                                px: 2,
                                py: 0.5,
                                borderRadius: 3,
                                fontWeight: 600,
                                fontSize: "0.9rem",
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 1,
                                border: "1px solid #667eea40",
                              }}
                            >
                              <span>{requestType}</span>
                            </Box>
                            <Chip
                              label={
                                req.status || req.currentStage || "Pending"
                              }
                              size="small"
                              sx={{
                                backgroundColor:
                                  (
                                    req.status || req.currentStage
                                  )?.toLowerCase() === "approved"
                                    ? "#4caf1010"
                                    : (
                                          req.status || req.currentStage
                                        )?.toLowerCase() === "rejected" ||
                                        (
                                          req.status || req.currentStage
                                        )?.toLowerCase() === "declined"
                                      ? "#f4433650"
                                      : (
                                            req.status || req.currentStage
                                          )?.toLowerCase() === "reverted"
                                        ? "#dd6b2050"
                                        : (
                                              req.status || req.currentStage
                                            )?.toLowerCase() === "in progress"
                                          ? "#2196f350"
                                          : "#ff980050",
                                color:
                                  (
                                    req.status || req.currentStage
                                  )?.toLowerCase() === "approved"
                                    ? "#2e7d32"
                                    : (
                                          req.status || req.currentStage
                                        )?.toLowerCase() === "rejected" ||
                                        (
                                          req.status || req.currentStage
                                        )?.toLowerCase() === "declined"
                                      ? "#d32f2f"
                                      : (
                                            req.status || req.currentStage
                                          )?.toLowerCase() === "reverted"
                                        ? "#9c4221"
                                        : (
                                              req.status || req.currentStage
                                            )?.toLowerCase() === "in progress"
                                          ? "#1976d2"
                                          : "#ed6c02",
                                fontWeight: 600,
                              }}
                            />
                          </Box>

                          {/* Request Details Grid */}
                          <Grid container spacing={2}>
                            <Grid item xs={12} sm={6}>
                              <Typography
                                variant="caption"
                                color="textSecondary"
                                sx={{
                                  fontSize: "0.75rem",
                                  textTransform: "uppercase",
                                }}
                              >
                                Request Number
                              </Typography>
                              <Typography
                                variant="body1"
                                sx={{ fontWeight: 500, color: "#333" }}
                              >
                                {req.requestNumber || req._id}
                              </Typography>
                            </Grid>
                            <Grid item xs={12} sm={6}>
                              <Typography
                                variant="caption"
                                color="textSecondary"
                                sx={{
                                  fontSize: "0.75rem",
                                  textTransform: "uppercase",
                                }}
                              >
                                Current Stage
                              </Typography>
                              <Typography
                                variant="body1"
                                sx={{ fontWeight: 500, color: "#333" }}
                              >
                                {req.currentStage || "N/A"}
                              </Typography>
                            </Grid>
                            <Grid item xs={12} sm={6}>
                              <Typography
                                variant="caption"
                                color="textSecondary"
                                sx={{
                                  fontSize: "0.75rem",
                                  textTransform: "uppercase",
                                }}
                              >
                                Current Status
                              </Typography>
                              <Typography
                                variant="body1"
                                sx={{ fontWeight: 500, color: "#333" }}
                              >
                                {req.status || "N/A"}
                              </Typography>
                            </Grid>
                            
                            <Grid item xs={12} sm={6}>
                              <Typography
                                variant="caption"
                                color="textSecondary"
                                sx={{
                                  fontSize: "0.75rem",
                                  textTransform: "uppercase",
                                }}
                              >
                                Submitted Date
                              </Typography>
                              <Typography
                                variant="body1"
                                sx={{ fontWeight: 500, color: "#333" }}
                              >
                                {req.submittedAt
                                  ? new Date(req.submittedAt).toLocaleString()
                                  : "N/A"}
                              </Typography>
                            </Grid>
                          </Grid>
                        </Grid>

                        {/* Right Section - Action Buttons */}
                        <Grid item xs={12} md={4}>
                          <Box
                            sx={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 1.5,
                              height: "100%",
                              justifyContent: "center",
                              borderLeft: { md: "1px solid #e0e0e0" },
                              pl: { md: 3 },
                            }}
                          >
                            {!isAnnexure3 && (
                              <>
                                <Button
                                  fullWidth
                                  variant="outlined"
                                  startIcon={
                                    <span style={{ fontSize: "1.2rem" }}>📅</span>
                                  }
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleShowTimeline(req._id, requestType);
                                  }}
                                  sx={{
                                    borderColor: "#667eea",
                                    color: "#667eea",
                                    "&:hover": {
                                      borderColor: "#764ba2",
                                      backgroundColor: "#f5f5ff",
                                      transform: "translateX(5px)",
                                    },
                                    transition: "all 0.2s ease",
                                    textTransform: "none",
                                    fontWeight: 500,
                                  }}
                                >
                                  View Timeline
                                </Button>

                                <Button
                                  fullWidth
                                  variant="contained"
                                  startIcon={
                                    <span style={{ fontSize: "1.2rem" }}>🔍</span>
                                  }
                                  onClick={async (e) => {
                                    e.stopPropagation();
                                    const auditId =
                                      entry.type === "it"
                                        ? req.requestNumber
                                        : req._id;
                                    setAuditReqId(auditId);
                                    setSelectedAuditRequest(req);
                                    setNextApprovalStage(
                                      req.currentStage ||
                                        req.nextApprovalStage ||
                                        req.nextStage ||
                                        req.stage ||
                                        ""
                                    );
                                    setShowAuditModal(true);
                                    await loadNextApprovalStage(req._id, entry.type);
                                    if (!auditLogs[auditId])
                                      loadAuditLogs(auditId, entry.type);
                                  }}
                                  sx={{
                                    background:
                                      "linear-gradient(135deg, #667eea 0%, #764ba2 100%)",
                                    "&:hover": {
                                      background:
                                        "linear-gradient(135deg, #764ba2 0%, #667eea 100%)",
                                      transform: "translateX(5px)",
                                      boxShadow:
                                        "0 5px 15px rgba(102, 126, 234, 0.4)",
                                    },
                                    transition: "all 0.2s ease",
                                    textTransform: "none",
                                    fontWeight: 500,
                                  }}
                                >
                                  Check Status
                                </Button>

                                {(req.status || "").toLowerCase() ===
                                  "reverted" && (
                                  <Button
                                    fullWidth
                                    variant="contained"
                                    startIcon={
                                      <span style={{ fontSize: "1.2rem" }}>
                                        ✏️
                                      </span>
                                    }
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      openEditDialog(entry);
                                    }}
                                    sx={{
                                      background:
                                        "linear-gradient(135deg, #dd6b20 0%, #c05621 100%)",
                                      "&:hover": {
                                        background:
                                          "linear-gradient(135deg, #c05621 0%, #9c4221 100%)",
                                        transform: "translateX(5px)",
                                      },
                                      transition: "all 0.2s ease",
                                      textTransform: "none",
                                      fontWeight: 600,
                                    }}
                                  >
                                    Edit Request
                                  </Button>
                                )}
                              </>
                            )}
                          </Box>
                        </Grid>
                      </Grid>
                    </Paper>
                  </Grid>
                );
              })}
            </Grid>
          </Paper>
        )}
      </Box>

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
                Approval is pending from : <span style={{ color: "#333" }}>
                  {nextApprovalStage ||
                    selectedAuditRequest?.currentStage ||
                    selectedAuditRequest?.nextStage?.name ||
                    selectedAuditRequest?.nextApprovalStage ||
                    selectedAuditRequest?.nextStage?.displayName ||
                    selectedAuditRequest?.nextStage ||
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
                            by {log.approverName}-{log.approverEmployeeId}(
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

      <Dialog
        open={editDialogOpen}
        onClose={() => !editLoading && setEditDialogOpen(false)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Edit Reverted Request</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2, color: "text.secondary" }}>
            Request Number:{" "}
            <b>{editTarget?.request?.requestNumber || "—"}</b>
            <br />
            Enter the password you received in the revert email.
          </Typography>
          {editError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {editError}
            </Alert>
          )}
          <TextField
            autoFocus
            fullWidth
            type="password"
            label="Edit Password"
            value={editPassword}
            onChange={(e) => setEditPassword(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleVerifyAndEdit();
            }}
            disabled={editLoading}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={() => setEditDialogOpen(false)}
            disabled={editLoading}
          >
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={handleVerifyAndEdit}
            disabled={editLoading}
            sx={{
              background: "linear-gradient(135deg, #dd6b20 0%, #c05621 100%)",
            }}
          >
            {editLoading ? <CircularProgress size={22} color="inherit" /> : "Continue"}
          </Button>
        </DialogActions>
      </Dialog>

      <div className="lgd-card-grid">
        {cards.map((card, idx) => {
          const CardContent = (
            <div
              key={idx}
              className="lgd-card glass-card"
              onClick={() => navigate(card.link)}
              style={{ animationDelay: `${idx * 0.2}s` }}
            >
              <div className="lgd-card-img">
                <img src={card.img} alt={card.label} />
              </div>
              <div className="lgd-card-label">{card.label}</div>
            </div>
          );

          return card.tooltip ? (
            <Tooltip key={idx} title={card.tooltip} arrow placement="top">
              {CardContent}
            </Tooltip>
          ) : (
            CardContent
          );
        })}
      </div>
    </div>
  );
};

export default FormDashboardPage;
