import React, { useEffect, useState } from "react";
import StatusDialog from "../../components/StatusDialog";
import jsPDF from "jspdf";
import "jspdf-autotable";
import "../../PENDING/PendingHRRequests.css";
import "./RequestTimeLine.css";
import logo from "../../../styles/apologo.png"; // adjust path if needed
import ApproverHistoryPage from "./api/ApproverHistoryPage";
import Timeline from "../../PENDING/Timeline";
const API_BASE = "https://apodashboard:5050";
const AuditLogPage = () => {
  const token = sessionStorage.getItem("token");
  const [requests, setRequests] = useState([]);
  const [assetRequests, setAssetRequests] = useState([]);
  const [allRequests, setAllRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedId, setExpandedId] = useState(null);
  const [auditLogs, setAuditLogs] = useState({}); // { [id]: [logs] }
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [auditReqId, setAuditReqId] = useState(null);
  const [showTimeline, setShowTimeline] = useState(false);
  const [timelineRequestId, setTimelineRequestId] = useState(null);
  const [timelineRequestType, setTimelineRequestType] = useState("");
  const [statusDialog, setStatusDialog] = useState({
    open: false,
    title: "",
    message: "",
    severity: "success",
  });

  // field labels and helpers (same as your HR page)
  const fieldLabels = {
    windowId: "Windows Access",
    internetId: "Internet Access",
    emailId: "Email Access",
    internalAccess: "Internal Domain Access",
    otherDomainAccess: "Outside Mail Access",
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

  // fetch all requests
  useEffect(() => {
    const fetchAll = async () => {
      try {
        setLoading(true);
        setError("");
        const [reqRes, assetRes] = await Promise.all([
          fetch(`${API_BASE}/api/all-requests`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE}/api/all-asset-requests`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);
        if (!reqRes.ok) throw new Error("Failed to fetch access requests");
        if (!assetRes.ok) throw new Error("Failed to fetch asset requests");
        const reqData = await reqRes.json();
        const assetData = await assetRes.json();
        setRequests(Array.isArray(reqData) ? reqData : []);
        setAssetRequests(Array.isArray(assetData) ? assetData : []);
        const combined = [
          ...(Array.isArray(reqData) ? reqData : []).map((r) => ({
            ...r,
            __type: "access",
          })),
          ...(Array.isArray(assetData) ? assetData : []).map((r) => ({
            ...r,
            __type: "asset",
          })),
        ];
        setAllRequests(combined);
      } catch (err) {
        console.error(err);
        setError(err.message || "Failed to load requests");
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
  // fetch logs for a single request id (cached)
  // Load Audit Logs
  const loadAuditLogs = async (id) => {
    if (auditLogs[id]) return; // prevent duplicate fetch
    try {
      const res = await fetch(`https://apodashboard:5050/api/audit/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error("Failed to fetch audit logs");
      const logs = await res.json();
      setAuditLogs((prev) => ({ ...prev, [id]: logs }));
      return logs;
    } catch (err) {
      console.error("Error fetching audit logs:", err);
    }
  };
  const toggleExpand = async (id) => {
    setExpandedId(expandedId === id ? null : id);
    if (!auditLogs[id]) await loadAuditLogs(id);
  };
  // ==========================================
  //          GLOBAL PDF CONFIGURATION
  // ==========================================
  const FONT = "helvetica";
  const COLOR_PRIMARY = [89, 178, 198];
  const COLOR_PRIMARY1 = [255, 255, 255];
  const COLOR_PRIMARY2 = [176, 176, 176];
  const COLOR_ACCENT = [230, 240, 255];
  const COLOR_ACCENT2 = [22, 82, 131];
  const COLOR_TEXT = [20, 20, 20];
  const MARGIN_LEFT = 20;
  const MARGIN_RIGHT = 20;
  const PAGE_WIDTH = 220;
  const PAGE_HEIGHT = 297;
  // Add your company logo (base64 or import)
  const COMPANY_LOGO = logo; // ensure 'logo' variable has your base64 image
  // ==========================================
  //              LABEL MAPPINGS
  // ==========================================
  const labelMap = {
    windowId: "Windows Access",
    internetId: "Internet Access",
    emailId: "Email Access",
    internalAccess: "Internal Domain Access",
    otherDomainAccess: "Outside Mail Access",
    folders: "Folder Access",
    laptop: "Laptop",
    desktop: "Desktop",
    printer: "Printer",
    monitor: "Monitor",
    storage: "Storage",
    other: "Other Asset",
    remarks: "Remarks",
  };
  // ==========================================
  //                HEADER SECTION
  // ==========================================
  // ==========================================
  const drawHeader = (doc, title) => {
    // Background Banner
    doc.setFillColor(...COLOR_PRIMARY1);
    doc.rect(10, 0, PAGE_WIDTH - 20, 35, "F");

    // Centered Logo (auto align)
    try {
      const logoWidth = 70;
      const logoHeight = 20;
      const centerX = PAGE_WIDTH / 2 - logoWidth / 2;
      doc.addImage(COMPANY_LOGO, "PNG", centerX, 6, logoWidth, logoHeight);
    } catch { }

    // --------- Title Box with Margins ---------
    const titleMarginTop = 4; // space above title box
    const titleMarginBottom = 4; // space below title box

    const boxY = 28 + titleMarginTop;
    const boxHeight = 12; // actual box height
    const totalHeight = boxHeight + titleMarginTop + titleMarginBottom;

    // Draw box
    doc.setFillColor(...COLOR_ACCENT);
    doc.roundedRect(PAGE_WIDTH / 2 - 65, boxY, 130, boxHeight, 3, 3, "F");

    // Title Text
    doc.setTextColor(...COLOR_ACCENT2);
    doc.setFont(FONT, "bold");
    doc.setFontSize(11);

    // Center vertically inside box
    const textY = boxY + boxHeight / 2 + 3;

    doc.text(title, PAGE_WIDTH / 2, textY, { align: "center" });

    doc.setTextColor(...COLOR_TEXT);

    // Return the bottom Y position if needed downstream
    return boxY + totalHeight;
  };

  // ==========================================
  //                FOOTER SECTION
  // ==========================================
  const drawFooter = (doc, pageNumber, totalPages) => {
    // ---- CENTER FOOTER BLOCK ----

    // Policy reference (left)
    doc.setFontSize(8);
    doc.setTextColor(60);
    doc.text("REFERENCE POLICY: APO/IT/001", MARGIN_LEFT, PAGE_HEIGHT - 10);

    // Pagination (center)
    doc.text(
      `Page ${pageNumber} of ${totalPages}`,
      PAGE_WIDTH / 2,
      PAGE_HEIGHT - 10,
      { align: "center" }
    );

    // Timestamp (right)
    doc.text(
      `Generated on: ${new Date().toLocaleString()}`,
      PAGE_WIDTH - MARGIN_RIGHT,
      PAGE_HEIGHT - 10,
      { align: "right" }
    );
  };

  // ==========================================
  //              AUDIT TRAIL TABLE
  // ==========================================
  const drawAuditTrail = (doc, startY, logs = []) => {
    let y = startY;
    if (!logs || logs.length === 0) {
      doc.setFont(FONT, "normal");
      doc.setFontSize(10);
      doc.text("No audit logs found.", MARGIN_LEFT, y);
      return y + 10;
    }
    // Format audit log table rows
    const auditBody = logs.map((log) => [
      log.approverName || "-", // USER
      log.action || "-", // ROLE
      new Date(log.createdAt).toLocaleString(), // TIMESTAMP
    ]);
    doc.autoTable({
      startY: y,
      head: [["User", "Action", "Timestamp"]],
      body: auditBody,
      theme: "grid",
      styles: { font: FONT, fontSize: 9 },
      headStyles: { fillColor: COLOR_PRIMARY, textColor: 255 },
      margin: { left: MARGIN_LEFT, right: MARGIN_RIGHT },
    });
    return doc.lastAutoTable.finalY + 10;
  };

  // ==========================================
  //          EMPLOYEE INFO TABLE
  // ==========================================
  const drawEmployeeInfo = (doc, req, startY) => {
    const topMargin = 8;
    startY = startY + topMargin;

    const pageWidth = doc.internal.pageSize.getWidth();
    const title = "Employee Details";

    // ---- Draw Background Box Behind Title ----
    const boxWidth = 50; // width of title background
    const boxHeight = 10; // height of title background
    const boxX = pageWidth / 2 - boxWidth / 2; // center the box
    const boxY = startY - 9; // position slightly above the text

    doc.setFillColor(...COLOR_PRIMARY2);
    doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3, 3, "F");

    // ---- Title Text ----
    doc.setFont(FONT, "bold");
    doc.setFontSize(11);
    doc.setTextColor(255); // white text for contrast (optional)
    doc.text(title, pageWidth / 2, startY - 2, { align: "center" });

    doc.setTextColor(...COLOR_TEXT); // reset color

    // -------- Employee Info Tables --------
    const infoSets = [
      [
        ["First Name", "Middle Name", "Last Name"],
        [req.firstName, req.middleName, req.lastName],
      ],
      [
        ["Department", "Designation", "Employee ID"],
        [req.department, req.designation, req.employeeId],
      ],
    ];

    infoSets.forEach((set, i) => {
      doc.autoTable({
        startY: i === 0 ? startY + 5 : doc.lastAutoTable.finalY + 3, // add spacing below title
        head: [set[0]],
        body: [set[1].map((v) => v || "-")],
        styles: { font: FONT, fontSize: 9, halign: "center" },
        theme: "grid",
        headStyles: { fillColor: COLOR_PRIMARY, textColor: 255 },
        margin: { left: MARGIN_LEFT, right: MARGIN_RIGHT },
      });
    });

    return doc.lastAutoTable.finalY + 10;
  };

  const drawSectionTitle = (doc, title, y, align = "center") => {
    const pageWidth = doc.internal.pageSize.getWidth();

    const paddingX = 6; // horizontal padding inside box
    const paddingY = 3; // vertical padding inside box
    const offsetY = 4; // <<< This pushes everything DOWN

    doc.setFont(FONT, "bold");
    doc.setFontSize(11);

    // Text width
    const textWidth = doc.getTextWidth(title);

    // Background box size
    const boxWidth = textWidth + paddingX * 2;
    const boxHeight = 10;

    // Adjusted Y position (lower)
    const boxY = y + offsetY;
    const textY = boxY + boxHeight - 3;

    // X position
    let boxX = align === "center" ? pageWidth / 2 - boxWidth / 2 : MARGIN_LEFT;

    // Draw background
    doc.setFillColor(...COLOR_PRIMARY2);
    doc.roundedRect(boxX, boxY, boxWidth, boxHeight, 3, 3, "F");

    // Draw text
    const textX = align === "center" ? pageWidth / 2 : boxX + boxWidth / 2;

    doc.setTextColor(255);
    doc.text(title, textX, textY, { align: "center" });

    doc.setTextColor(...COLOR_TEXT);

    return boxY + boxHeight + 4; // updated final Y
  };

  // ==========================================
  //          ANNEXURE I (ACCESS REQUEST)
  // ==========================================
  const generateAnnexureI = (doc, req, logs) => {
    drawHeader(doc, "Annexure - I (Windows, Email & Internet Access)");
    let y = 50;
    y = drawEmployeeInfo(doc, req, y);
    // ===================================================
    //      REQUEST DETAILS + FOLDER ACCESS (SIDE-BY-SIDE)
    // ===================================================

    y += 10;

    const pageWidth = doc.internal.pageSize.getWidth();

    // LEFT & RIGHT column settings
    const colGap = 8; // gap between columns
    const colWidth = (pageWidth - MARGIN_LEFT - MARGIN_RIGHT - colGap) / 2;

    const leftX = MARGIN_LEFT;
    const rightX = MARGIN_LEFT + colWidth + colGap;

    // ------------------------
    //   LEFT TITLE
    // ------------------------
    doc.setFont(FONT, "bold");
    doc.setFontSize(10);
    doc.text("Request Details", leftX + colWidth / 2, y, { align: "center" });

    // ------------------------
    //   RIGHT TITLE
    // ------------------------
    doc.text("Folder Access Details", rightX + colWidth / 2, y, {
      align: "center",
    });

    y += 5;

    // Build Request Details Table
    const reqTypes = [];
    if (req.windowId) reqTypes.push(["Windows ID", "Yes"]);
    if (req.internetId) reqTypes.push(["Internet ID", "Yes"]);
    if (req.emailId) reqTypes.push(["Email ID", "Yes"]);
    if (req.internalAccess) reqTypes.push(["Internal Domain Access", "Yes"]);
    if (req.otherDomainAccess) reqTypes.push(["Outside Mail Access", "Yes"]);

    // Build Folder Access Table
    let folderData = [];
    if (req.folders?.length) {
      folderData = req.folders
        .filter((f) => f.read || f.write)
        .map((f) => [
          f.name || "-",
          f.read ? "Yes" : "-",
          f.write ? "Yes" : "-",
        ]);
    }

    // --------------------------------------------------
    // Render LEFT table (Request Details)
    // --------------------------------------------------
    doc.autoTable({
      startY: y + 5,
      head: [["Request Type", "Required"]],
      body: reqTypes.length ? reqTypes : [["-", "-"]],
      theme: "grid",
      styles: { font: FONT, fontSize: 9 },
      headStyles: { fillColor: COLOR_PRIMARY, textColor: 255 },
      margin: { left: leftX },
      tableWidth: colWidth,
    });

    // Capture bottom Y
    let leftBottom = doc.lastAutoTable.finalY;

    // --------------------------------------------------
    // Render RIGHT table (Folder Access)
    // --------------------------------------------------
    doc.autoTable({
      startY: y + 5,
      head: [["Folder", "Read", "Write"]],
      body: folderData.length ? folderData : [["-", "-", "-"]],
      theme: "grid",
      styles: { font: FONT, fontSize: 9 },
      headStyles: { fillColor: COLOR_PRIMARY, textColor: 255 },
      margin: { left: rightX },
      tableWidth: colWidth,
    });

    // Capture bottom Y
    let rightBottom = doc.lastAutoTable.finalY;

    // --------------------------------------------------
    //   EQUAL HEIGHT + OUTER BORDER
    // --------------------------------------------------
    const maxBottom = Math.max(leftBottom, rightBottom);
    const topY = y + 5;

    // Draw borders around each table
    doc.setDrawColor(0);
    doc.rect(leftX, topY, colWidth, maxBottom - topY);
    doc.rect(rightX, topY, colWidth, maxBottom - topY);

    // Move Y below both tables
    y = maxBottom + 15;

    // ======== Always create new page for Audit ========
    // ==========================================
    //           AUDIT TRAIL ON SAME PAGE
    // ==========================================

    // Add a section title for Audit Trail
    y = drawSectionTitle(doc, "Audit Trail", y, "center");

    // Add some spacing
    y += 5;

    // Draw audit table below everything else
    drawAuditTrail(doc, y, logs);

    // Update y if you need further content
    y = doc.lastAutoTable?.finalY ? doc.lastAutoTable.finalY + 15 : y + 15;

    drawFooter(doc, doc.getNumberOfPages(), doc.getNumberOfPages());
  };
  // ==========================================
  //          ANNEXURE II (ASSET REQUEST)
  // ==========================================
  const generateAnnexureII = (doc, req, logs) => {
    drawHeader(doc, "Annexure - II (Asset Request)");
    let y = 50;
    y = drawEmployeeInfo(doc, req, y);
    const assets = Object.entries(req.assetRequest || {})
      .filter(([key, val]) => key !== "otherText" && val === true)
      .map(([key]) => [labelMap[key] || key, "Yes"]);
    if (req.assetRequest?.other)
      assets.push(["Other", req.assetRequest.otherText || "Yes"]);
    if (assets.length) {
      doc.autoTable({
        startY: y + 5,
        head: [["Asset Type", "Required"]],
        body: assets,
        theme: "grid",
        styles: { font: FONT, fontSize: 9 },
        headStyles: { fillColor: COLOR_PRIMARY, textColor: 255 },
        margin: { left: MARGIN_LEFT, right: MARGIN_RIGHT },
      });
      y = doc.lastAutoTable.finalY + 10;
    }

    y = drawSectionTitle(doc, "Audit Trail", y, "center");

    // Add some spacing
    y += 5;

    // Draw audit table below everything else
    drawAuditTrail(doc, y, logs);

    // Update y if you need further content
    y = doc.lastAutoTable?.finalY ? doc.lastAutoTable.finalY + 15 : y + 15;

    drawFooter(doc, doc.getNumberOfPages(), doc.getNumberOfPages());
  };
  // ==========================================
  //          MAIN PDF GENERATOR
  const handleGenerateSinglePDF = async (id) => {
    const req = allRequests.find((r) => r._id === id);
    if (!req) {
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Request not found",
        severity: "error",
      });
      return;
    }
    // Load logs if not fetched
    if (!auditLogs[id]) {
      await loadAuditLogs(id);
    }
    // IMPORTANT: now read from state
    let logs = auditLogs[id] || [];
    // Normalize logs
    if (Array.isArray(logs)) {
      // ok
    } else if (logs?.data && Array.isArray(logs.data)) {
      logs = logs.data;
    } else if (Array.isArray(logs?.approvalHistory)) {
      logs = logs.approvalHistory;
    } else if (Array.isArray(logs?.approvalStages)) {
      logs = logs.approvalStages;
    } else {
      logs = [];
    }
    console.log("FINAL LOGS USED FOR PDF:", logs);
    const doc = new jsPDF();
    if (req.__type === "asset") generateAnnexureII(doc, req, logs);
    else generateAnnexureI(doc, req, logs);
    doc.save(
      `${req.__type === "asset" ? "AssetRequest" : "AccessRequest"}_${req.employeeId || req._id
      }.pdf`
    );
  };
  const filteredRequests = allRequests.filter((req) => {
    const term = searchTerm.trim().toLowerCase();
    if (!term) return true;
    const empId = req.employeeId?.toLowerCase?.() || "";
    const first = req.firstName?.toLowerCase?.() || "";
    const last = req.lastName?.toLowerCase?.() || "";
    const dept = req.department?.toLowerCase?.() || "";
    return (
      empId.includes(term) ||
      first.includes(term) ||
      last.includes(term) ||
      dept.includes(term)
    );
  });

  // UI states
  if (loading) return <p className="phr-loading">Loading...</p>;
  if (error) return <p className="phr-error">Error: {error}</p>;
  if (!allRequests.length)
    return <p className="phr-no-requests">No requests found.</p>;
  return (
    <div className="phr-requests-container">
      <div>
        <ApproverHistoryPage />
      </div>
      {/* 🔍 Filter & Search Bar */}
      <div className="phr-filter-bar">
        <input
          type="text"
          className="phr-search-input"
          placeholder="🔍 Search by name, department, or ID..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <>
        {filteredRequests
          .filter((r) => r.__type === "access")
          .map((req) => (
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
                <button
                  className="btn small"
                  onClick={() => handleGenerateSinglePDF(req._id)}
                >
                  📄 PDF
                </button>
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
                      Submitted: {new Date(req.submittedAt).toLocaleString()}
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
                  </div>
                  {/* Completion Info */}
                  {req.status === "completed" && (
                    <div className="phr-completion-panel">
                      <h4>Assigned Credentials</h4>
                      <p>Windows ID: {req.assignedWindowsId || "—"}</p>
                      <p>Email ID: {req.assignedEmailId || "—"}</p>
                      <p>Internet ID: {req.assignedInternetId || "—"}</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}


        {/* Asset Requests */}
        {filteredRequests
          .filter((r) => r.__type === "asset")
          .map((req) => (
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
                  <span className={`phr-status ${req.status}`}>
                    {req.status}
                  </span>
                </div>
                <button
                  className="btn small"
                  onClick={() => handleGenerateSinglePDF(req._id)}
                >
                  📄 PDF
                </button>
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
                      Submitted: {new Date(req.submittedAt).toLocaleString()}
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
                  {req.status === "completed" && req.completionDetails && (
                    <div className="phr-completion-panel">
                      <h4>Completion Info</h4>
                      <p>Make: {req.completionDetails.asset || "-"}</p>
                      <p>Model:- {req.completionDetails.model || "-"}</p>
                      <p>
                        Serial Number:-{" "}
                        {req.completionDetails.serialNumber || "-"}
                      </p>
                      <p>Remarks: {req.remark || "-"}</p>
                    </div>
                  )}
                  {/* Actions Row */}
                  <div className="phr-request-actions">
                    {/* Left group: Modify + Audit */}
                    <div className="phr-action-group">

                      <button
                        className="phr-timeline-btn"
                        onClick={() =>
                          handleShowTimeline(req._id, "Annexure-2")
                        }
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
                    </div>
                  </div>
                  {/* Completion Info */}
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
                                    const field = normalizeKey(rawField);
                                    const oldVal = parsedRemarks.old[rawField];
                                    const newVal = parsedRemarks.new[rawField];
                                    const label = fieldLabels[field] || field;

                                    // Improved folder handling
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
                                                  (of) => of.name === f.name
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

                                    // Credential/permissions assignment improvements
                                    if (
                                      field === "credentials" ||
                                      field === "permissions"
                                    ) {
                                      const oldCreds = oldVal || [];
                                      const newCreds = newVal || [];

                                      const assigned = newCreds.filter(
                                        (nc) =>
                                          !oldCreds.some(
                                            (oc) => oc.user === nc.user
                                          )
                                      );
                                      const revoked = oldCreds.filter(
                                        (oc) =>
                                          !newCreds.some(
                                            (nc) => nc.user === oc.user
                                          )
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
                                                  (c) => `${c.user} (${c.role})`
                                                )
                                                .join(", ")}
                                            </p>
                                          )}
                                          {revoked.length > 0 && (
                                            <p>
                                              ❌ <b>Credentials Revoked:</b>{" "}
                                              {revoked
                                                .map(
                                                  (c) => `${c.user} (${c.role})`
                                                )
                                                .join(", ")}
                                            </p>
                                          )}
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
        <StatusDialog
          open={statusDialog.open}
          onClose={() =>
            setStatusDialog({ open: false, title: "", message: "", severity: "success" })
          }
          title={statusDialog.title}
          message={statusDialog.message}
          severity={statusDialog.severity}
        />
      </>
    </div>
  );
};
export default AuditLogPage;
