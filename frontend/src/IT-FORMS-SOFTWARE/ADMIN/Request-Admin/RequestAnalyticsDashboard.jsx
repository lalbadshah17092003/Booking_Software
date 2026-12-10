import React, { useEffect, useState } from "react";
import Categories from "./utils/Categories";
import DepartmentCards from "./utils/DepartmentCards";

const API_BASE = "https://apodashboard:5050";

/* ---------- shared style helpers ---------- */
const S = {
  page: {
    minHeight: "100vh",
    background: "#f5f6f7",
    fontFamily:
      '"72", "72full", Arial, Helvetica, sans-serif',
    padding: "24px",
    boxSizing: "border-box",
    color: "#32363a",
  },
  shell: {
    maxWidth: 1440,
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: 20,
  },
  /* ---- BENTO GRID ---- */
  bento: {
    display: "grid",
    gridTemplateColumns: "repeat(12, 1fr)",
    gap: 16,
    gridAutoRows: "minmax(120px, auto)",
  },
  tile: (span, accent) => ({
    gridColumn: `span ${span}`,
    background: "#fff",
    borderRadius: 14,
    padding: 20,
    boxShadow: "0 1px 3px rgba(0,0,0,0.08), 0 4px 14px rgba(0,0,0,0.04)",
    border: "1px solid #e5e8eb",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    transition: "transform .15s ease, box-shadow .15s ease",
    position: "relative",
    overflow: "hidden",
    borderTop: `4px solid ${accent}`,
  }),
  tileIcon: {
    fontSize: 28,
    lineHeight: 1,
    marginBottom: 12,
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: 600,
    color: "#6a6d70",
    textTransform: "uppercase",
    letterSpacing: "0.4px",
    margin: 0,
  },
  tileValue: {
    fontSize: 36,
    fontWeight: 700,
    margin: "6px 0 0",
    color: "#32363a",
    lineHeight: 1.1,
  },
  tileFooter: {
    fontSize: 12,
    fontWeight: 600,
    color: "#0a6ed1",
    marginTop: 14,
  },
  section: {
    background: "#fff",
    borderRadius: 14,
    padding: 20,
    boxShadow: "0 1px 3px rgba(0,0,0,0.08), 0 4px 14px rgba(0,0,0,0.04)",
    border: "1px solid #e5e8eb",
    overflow: "hidden",
  },
  actionBar: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
    background: "#fff",
    borderRadius: 14,
    padding: "16px 20px",
    border: "1px solid #e5e8eb",
    boxShadow: "0 1px 3px rgba(0,0,0,0.08)",
  },
  btn: (variant) => {
    const map = {
      primary: { bg: "#0a6ed1", fg: "#fff", border: "#0a6ed1" },
      secondary: { bg: "#fff", fg: "#0a6ed1", border: "#0a6ed1" },
      tertiary: { bg: "#f5f6f7", fg: "#32363a", border: "#d9d9d9" },
    };
    const v = map[variant];
    return {
      background: v.bg,
      color: v.fg,
      border: `1px solid ${v.border}`,
      borderRadius: 8,
      padding: "9px 18px",
      fontSize: 14,
      fontWeight: 600,
      cursor: "pointer",
      transition: "opacity .15s",
    };
  },
  /* ---- modal ---- */
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.45)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1000,
    padding: 20,
  },
  modal: {
    background: "#fff",
    borderRadius: 14,
    width: "100%",
    maxWidth: 1100,
    maxHeight: "90vh",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
  },
  modalHeader: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    padding: "20px 24px",
    borderBottom: "1px solid #e5e8eb",
    background: "#fafbfc",
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 700,
    margin: 0,
  },
  modalSubtitle: {
    fontSize: 13,
    color: "#6a6d70",
    margin: "4px 0 0",
  },
  modalClose: {
    background: "transparent",
    border: "none",
    fontSize: 20,
    cursor: "pointer",
    color: "#6a6d70",
    padding: 4,
    lineHeight: 1,
  },
  filterBar: {
    display: "flex",
    flexWrap: "wrap",
    gap: 10,
    padding: "16px 24px",
    borderBottom: "1px solid #e5e8eb",
    background: "#fff",
  },
  input: {
    flex: "1 1 240px",
    minWidth: 200,
    padding: "9px 12px",
    borderRadius: 8,
    border: "1px solid #d9d9d9",
    fontSize: 14,
    outline: "none",
    boxSizing: "border-box",
  },
  select: {
    padding: "9px 12px",
    borderRadius: 8,
    border: "1px solid #d9d9d9",
    fontSize: 14,
    background: "#fff",
    cursor: "pointer",
    minWidth: 150,
  },
  tableWrap: {
    flex: 1,
    overflow: "auto",
    padding: "0 24px",
  },
  table: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: 13,
  },
  th: {
    textAlign: "left",
    padding: "12px 10px",
    fontSize: 12,
    fontWeight: 600,
    textTransform: "uppercase",
    letterSpacing: "0.3px",
    color: "#6a6d70",
    borderBottom: "2px solid #e5e8eb",
    position: "sticky",
    top: 0,
    background: "#fff",
    whiteSpace: "nowrap",
  },
  td: {
    padding: "12px 10px",
    borderBottom: "1px solid #eef0f2",
    verticalAlign: "middle",
  },
  modalFooter: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 10,
    padding: "16px 24px",
    borderTop: "1px solid #e5e8eb",
    background: "#fafbfc",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: "50%",
    background: "linear-gradient(135deg,#0a6ed1,#085caf)",
    color: "#fff",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 12,
    fontWeight: 700,
    flexShrink: 0,
  },
  loading: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 16,
    background: "#f5f6f7",
  },
  spinner: {
    width: 40,
    height: 40,
    border: "4px solid #e5e8eb",
    borderTopColor: "#0a6ed1",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  error: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: 12,
    background: "#f5f6f7",
    textAlign: "center",
    padding: 24,
  },
};

/* status colour map */
const statusColors = {
  approved: { bg: "#e8f5e9", fg: "#107e3e" },
  pending: { bg: "#fff3e0", fg: "#e78c07" },
  rejected: { bg: "#ffebee", fg: "#d32f2f" },
  completed: { bg: "#e3f2fd", fg: "#0a6ed1" },
  default: { bg: "#f5f6f7", fg: "#32363a" },
};

const getStatusStyle = (status) => {
  if (!status) return statusColors.default;
  const key = status.toLowerCase().replace(/\s+/g, "");
  return statusColors[key] || statusColors.default;
};

const AnalyticsDashboardPage = () => {
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [owners, setOwners] = useState([]);
  const [filteredOwners, setFilteredOwners] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [modalTitle, setModalTitle] = useState("");

  const [searchTerm, setSearchTerm] = useState("");
  const [filterDept, setFilterDept] = useState("All");
  const [filterStatus, setFilterStatus] = useState("All");
  const [filterAnnexure, setFilterAnnexure] = useState("All");

  const token = sessionStorage.getItem("token");

  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await fetch(`${API_BASE}/api/requests/analytics/summary`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json();
        setSummary(data);
      } catch (err) {
        console.error(err);
        setError("Failed to load analytics data.");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [token]);

  const openOwnersModal = async (type) => {
    try {
      const headers = { Authorization: `Bearer ${token}` };
      let url = "";

      if (type === "total") url = `${API_BASE}/api/requests/analytics/all`;
      else if (type === "hr") url = `${API_BASE}/api/requests/analytics/hr/all`;
      else if (type === "asset")
        url = `${API_BASE}/api/requests/analytics/asset/all`;
      else if (type === "mobile-email")
        url = `${API_BASE}/api/requests/mobile-email-access`;

      const res = await fetch(url, { headers });
      const data = await res.json();

      let combined = [];

      if (type === "mobile-email") {
        combined = (data.data || []).map((r) => ({
          ...r,
          annexure: "Mobile Email",
        }));
      } else if (type === "total") {
        combined = [
          ...data.hr.map((r) => ({ ...r, annexure: "Annexure-1" })),
          ...data.asset.map((r) => ({ ...r, annexure: "Annexure-2" })),
        ];
      } else {
        combined = (data.hr || data.asset || data).map((r) => ({
          ...r,
          annexure: type === "hr" ? "Annexure-1" : "Annexure-2",
        }));
      }

      combined = combined.map((r, index) => ({
        ...r,
        _uid: `${r.employeeId}-${r.annexure}-${index}`,
      }));

      setOwners(combined);
      setFilteredOwners(combined);

      const titles = {
        "mobile-email": "Mobile Email Access Requests",
        total: "All Requests",
        hr: "Annexure-1 Requests",
        asset: "Annexure-2 Requests",
      };
      setModalTitle(titles[type] || "Requests");

      setSearchTerm("");
      setFilterDept("All");
      setFilterStatus("All");
      setFilterAnnexure("All");
      setShowModal(true);
    } catch (err) {
      console.error("Error fetching requests:", err);
    }
  };

  const normalize = (v) => (v ? v.toString().trim() : "");

  const departments = [
    ...new Set(
      owners.map((o) => normalize(o.department)).filter((d) => d !== "")
    ),
  ];
  const statuses = [
    ...new Set(owners.map((o) => normalize(o.status)).filter((s) => s !== "")),
  ];

  useEffect(() => {
    let filtered = [...owners];
    const search = normalize(searchTerm).toLowerCase();

    if (search) {
      filtered = filtered.filter((o) =>
        [o.firstName, o.lastName, o.employeeId, o.department, o.designation]
          .map((f) => normalize(f).toLowerCase())
          .some((v) => v.includes(search))
      );
    }
    if (filterDept !== "All")
      filtered = filtered.filter(
        (o) => normalize(o.department) === normalize(filterDept)
      );
    if (filterStatus !== "All")
      filtered = filtered.filter(
        (o) => normalize(o.status) === normalize(filterStatus)
      );
    if (filterAnnexure !== "All")
      filtered = filtered.filter(
        (o) => normalize(o.annexure) === normalize(filterAnnexure)
      );

    setFilteredOwners(filtered);
  }, [searchTerm, filterDept, filterStatus, filterAnnexure, owners]);

  const handleExportCSV = () => {
    if (filteredOwners.length === 0) return;
    const headers = [
      "Name",
      "Employee ID",
      "Department",
      "Designation",
      "Annexure",
      "Status",
      "Details",
    ];
    const csvData = filteredOwners.map((o) => [
      `${o.firstName} ${o.lastName}`,
      o.employeeId,
      o.department,
      o.designation,
      o.annexure,
      o.status,
      formatDetails(o),
    ]);
    const csvContent = [
      headers.join(","),
      ...csvData.map((row) => row.map((c) => `"${c ?? ""}"`).join(",")),
    ].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${modalTitle.replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]
      }.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  /* local detail formatter so page has no external dependency issues */
  const formatDetails = (o) => {
    if (o.annexure === "Annexure-2" && o.assetRequest) {
      const t = [];
      ["laptop", "desktop", "printer", "monitor", "storage"].forEach((k) => {
        if (o.assetRequest[k]) t.push(k.charAt(0).toUpperCase() + k.slice(1));
      });
      if (o.assetRequest.other) t.push("Other");
      return t.join(", ") || "-";
    }
    if (o.annexure === "Annexure-1") {
      const t = [];
      if (o.windowId) t.push("Windows");
      if (o.emailId) t.push("Email");
      if (o.internetId) t.push("Internet");
      if (o.internalAccess) t.push("Internal");
      if (o.otherDomainAccess) t.push("Other Domain");
      return t.join(", ") || "-";
    }
    return o.details || o.purpose || "-";
  };

  const getInitials = (f, l) =>
    `${f ? f[0].toUpperCase() : ""}${l ? l[0].toUpperCase() : ""}`;

  /* ---------- loading / error ---------- */
  if (loading)
    return (
      <div style={S.loading}>
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
        <div style={S.spinner} />
        <p style={{ color: "#6a6d70" }}>Loading analytics dashboard...</p>
      </div>
    );

  if (error)
    return (
      <div style={S.error}>
        <div style={{ fontSize: 48 }}>⚠️</div>
        <h3 style={{ margin: 0 }}>Failed to Load Data</h3>
        <p style={{ color: "#6a6d70" }}>{error}</p>
        <button style={S.btn("primary")} onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );

  const tiles = [
    {
      title: "Total Requests",
      value: summary.totalRequests || 0,
      icon: "📊",
      type: "total",
      span: 3,
      accent: "#0a6ed1",
    },
    {
      title: "Annexure-1",
      value: summary.hrRequests || 0,
      icon: "👥",
      type: "hr",
      span: 3,
      accent: "#107e3e",
    },
    {
      title: "Annexure-2",
      value: summary.assetRequests || 0,
      icon: "💻",
      type: "asset",
      span: 3,
      accent: "#e78c07",
    },
    {
      title: "Mobile Email",
      value: summary.mobileEmailRequests || 0,
      icon: "📱",
      type: "mobile-email",
      span: 3,
      accent: "#d32f2f",
    },
  ];

  return (
    <div style={S.page}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      <div style={S.shell}>
        {/* ---------------- BENTO TILES ---------------- */}
        <div style={S.bento}>
          {tiles.map((t) => (
            <div
              key={t.type}
              style={S.tile(t.span, t.accent)}
              onClick={() => openOwnersModal(t.type)}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = "translateY(-3px)";
                e.currentTarget.style.boxShadow =
                  "0 8px 24px rgba(0,0,0,0.12)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = "none";
                e.currentTarget.style.boxShadow = S.tile(t.span, t.accent).boxShadow;
              }}
            >
              <div>
                <div style={S.tileIcon}>{t.icon}</div>
                <p style={S.tileTitle}>{t.title}</p>
                <h2 style={S.tileValue}>{t.value}</h2>
              </div>
              <div style={S.tileFooter}>View Details →</div>
            </div>
          ))}

          {/* Categories — 7 cols */}
          <div style={{ ...S.section, gridColumn: "span 7" }}>
            <Categories />
          </div>

          {/* Departments — 5 cols */}
          <div style={{ ...S.section, gridColumn: "span 5" }}>
            <DepartmentCards />
          </div>

          {/* Quick Actions — full width */}
          <div style={{ ...S.actionBar, gridColumn: "span 12" }}>
            <h3 style={{ margin: 0, fontSize: 16 }}>Quick Actions</h3>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                style={S.btn("primary")}
                onClick={() => openOwnersModal("total")}
              >
                View All Requests
              </button>
              <button style={S.btn("secondary")} onClick={handleExportCSV}>
                Export Data
              </button>
              <button
                style={S.btn("tertiary")}
                onClick={() => window.location.reload()}
              >
                Refresh
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ---------------- MODAL ---------------- */}
      {showModal && (
        <div style={S.overlay} onClick={() => setShowModal(false)}>
          <div style={S.modal} onClick={(e) => e.stopPropagation()}>
            <div style={S.modalHeader}>
              <div>
                <h2 style={S.modalTitle}>{modalTitle}</h2>
                <p style={S.modalSubtitle}>
                  {filteredOwners.length} records found
                </p>
              </div>
              <button style={S.modalClose} onClick={() => setShowModal(false)}>
                ✕
              </button>
            </div>

            {/* filters */}
            <div style={S.filterBar}>
              <input
                type="text"
                placeholder="🔍 Search by name, ID, department..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={S.input}
              />
              <select
                style={S.select}
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
              >
                <option value="All">All Departments</option>
                {departments.map((d, i) => (
                  <option key={i}>{d}</option>
                ))}
              </select>
              <select
                style={S.select}
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
              >
                <option value="All">All Statuses</option>
                {statuses.map((s, i) => (
                  <option key={i}>{s}</option>
                ))}
              </select>
              <select
                style={S.select}
                value={filterAnnexure}
                onChange={(e) => setFilterAnnexure(e.target.value)}
              >
                <option value="All">All Annexures</option>
                <option value="Annexure-1">Annexure-1</option>
                <option value="Annexure-2">Annexure-2</option>
                <option value="Mobile Email">Mobile Email</option>
              </select>
              <button
                style={S.btn("tertiary")}
                onClick={() => {
                  setSearchTerm("");
                  setFilterDept("All");
                  setFilterStatus("All");
                  setFilterAnnexure("All");
                }}
              >
                Reset
              </button>
            </div>

            {/* table */}
            <div style={S.tableWrap}>
              {filteredOwners.length === 0 ? (
                <div style={{ textAlign: "center", padding: 48, color: "#6a6d70" }}>
                  <div style={{ fontSize: 42 }}>📭</div>
                  <p style={{ fontWeight: 600 }}>No data found</p>
                  <p style={{ fontSize: 13 }}>Try adjusting your filters</p>
                </div>
              ) : (
                <table style={S.table}>
                  <thead>
                    <tr>
                      {[
                        "Name",
                        "ID",
                        "Department",
                        "Designation",
                        "Annexure",
                        "Status",
                        "Details",
                      ].map((h) => (
                        <th key={h} style={S.th}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOwners.map((o) => {
                      const sc = getStatusStyle(o.status);
                      return (
                        <tr key={o._uid}>
                          <td style={S.td}>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 10,
                              }}
                            >
                              <div style={S.avatar}>
                                {getInitials(o.firstName, o.lastName)}
                              </div>
                              <span style={{ fontWeight: 600 }}>
                                {o.firstName} {o.lastName}
                              </span>
                            </div>
                          </td>
                          <td style={S.td}>{o.employeeId}</td>
                          <td style={S.td}>{o.department}</td>
                          <td style={S.td}>{o.designation}</td>
                          <td style={S.td}>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "3px 10px",
                                borderRadius: 12,
                                fontSize: 11,
                                fontWeight: 600,
                                background:
                                  o.annexure === "Annexure-1"
                                    ? "#e3f2fd"
                                    : o.annexure === "Annexure-2"
                                      ? "#fff3e0"
                                      : "#f3e5f5",
                                color:
                                  o.annexure === "Annexure-1"
                                    ? "#0a6ed1"
                                    : o.annexure === "Annexure-2"
                                      ? "#e78c07"
                                      : "#6a1b9a",
                              }}
                            >
                              {o.annexure}
                            </span>
                          </td>
                          <td style={S.td}>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "3px 10px",
                                borderRadius: 12,
                                fontSize: 11,
                                fontWeight: 600,
                                background: sc.bg,
                                color: sc.fg,
                              }}
                            >
                              {o.status || "Unknown"}
                            </span>
                          </td>
                          <td style={S.td}>{formatDetails(o)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div style={S.modalFooter}>
              <span style={{ fontSize: 13, color: "#6a6d70" }}>
                Showing {filteredOwners.length} of {owners.length} records
              </span>
              <div style={{ display: "flex", gap: 10 }}>
                <button style={S.btn("secondary")} onClick={handleExportCSV}>
                  Export to CSV
                </button>
                <button
                  style={S.btn("primary")}
                  onClick={() => setShowModal(false)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AnalyticsDashboardPage;