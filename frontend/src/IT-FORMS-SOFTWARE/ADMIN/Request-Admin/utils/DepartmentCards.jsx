import React, { useEffect, useState } from "react";

const API_BASE = "https://apodashboard:5050";

const S = {
  wrap: { display: "flex", flexDirection: "column", gap: 20 },
  section: { display: "flex", flexDirection: "column", gap: 10 },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
  },
  headerLeft: { display: "flex", alignItems: "center", gap: 10 },
  iconBox: (bg) => ({
    width: 38,
    height: 38,
    borderRadius: 9,
    background: bg,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 18,
  }),
  title: { fontSize: 14, fontWeight: 700, margin: 0 },
  subtitle: { fontSize: 11, color: "#6a6d70", margin: "1px 0 0" },
  totalBadge: {
    background: "#f5f6f7",
    border: "1px solid #e5e8eb",
    borderRadius: 8,
    padding: "6px 14px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
  },
  totalLabel: {
    fontSize: 9,
    color: "#6a6d70",
    textTransform: "uppercase",
    letterSpacing: "0.4px",
  },
  totalValue: { fontSize: 16, fontWeight: 700 },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill,minmax(150px,1fr))",
    gap: 10,
  },
  card: {
    background: "#fff",
    border: "1px solid #e5e8eb",
    borderRadius: 10,
    padding: 12,
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    gap: 8,
    transition: "transform .15s, box-shadow .15s",
  },
  cardHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  cardIcon: {
    width: 30,
    height: 30,
    borderRadius: 7,
    background: "#f0f4f8",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 15,
  },
  cardBadge: (isAccess) => ({
    fontSize: 9,
    fontWeight: 700,
    textTransform: "uppercase",
    padding: "2px 8px",
    borderRadius: 10,
    background: isAccess ? "#e3f2fd" : "#e8f5e9",
    color: isAccess ? "#0a6ed1" : "#107e3e",
  }),
  deptName: {
    fontSize: 13,
    fontWeight: 600,
    margin: 0,
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  statsRow: { display: "flex", gap: 16 },
  statNum: { fontSize: 20, fontWeight: 700, display: "block" },
  statLbl: { fontSize: 10, color: "#6a6d70", textTransform: "uppercase" },
  link: { fontSize: 11, fontWeight: 600, color: "#0a6ed1" },
  empty: { textAlign: "center", padding: 32, color: "#6a6d70" },
  loading: {
    padding: 32,
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    gap: 12,
    color: "#6a6d70",
  },
  spinner: {
    width: 32,
    height: 32,
    border: "3px solid #e5e8eb",
    borderTopColor: "#0a6ed1",
    borderRadius: "50%",
    animation: "spin 0.8s linear infinite",
  },
  error: {
    padding: 24,
    textAlign: "center",
    color: "#d32f2f",
    background: "#fdecea",
    borderRadius: 10,
  },
  /* modal */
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
    maxWidth: 1000,
    maxHeight: "90vh",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "18px 24px",
    borderBottom: "1px solid #e5e8eb",
    background: "#fafbfc",
  },
  modalTitle: { fontSize: 17, fontWeight: 700, margin: 0 },
  modalSubtitle: { fontSize: 12, color: "#6a6d70", margin: "2px 0 0" },
  modalClose: {
    background: "transparent",
    border: "none",
    fontSize: 20,
    cursor: "pointer",
    color: "#6a6d70",
  },
  tableWrap: { flex: 1, overflow: "auto", padding: "0 24px" },
  table: { width: "100%", borderCollapse: "collapse", fontSize: 13 },
  th: {
    textAlign: "left",
    padding: "10px 8px",
    fontSize: 11,
    fontWeight: 600,
    textTransform: "uppercase",
    color: "#6a6d70",
    borderBottom: "2px solid #e5e8eb",
    position: "sticky",
    top: 0,
    background: "#fff",
  },
  td: { padding: "10px 8px", borderBottom: "1px solid #eef0f2" },
  modalFooter: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    padding: "14px 24px",
    borderTop: "1px solid #e5e8eb",
    background: "#fafbfc",
  },
  btn: {
    background: "#0a6ed1",
    color: "#fff",
    border: "1px solid #0a6ed1",
    borderRadius: 8,
    padding: "8px 16px",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
  },
};

const statusColors = {
  approved: { bg: "#e8f5e9", fg: "#107e3e" },
  pending: { bg: "#fff3e0", fg: "#e78c07" },
  rejected: { bg: "#ffebee", fg: "#d32f2f" },
  completed: { bg: "#e3f2fd", fg: "#0a6ed1" },
  default: { bg: "#f5f6f7", fg: "#32363a" },
};
const getStatusStyle = (s) => {
  if (!s) return statusColors.default;
  const key = s.toLowerCase().replace(/\s+/g, "");
  return statusColors[key] || statusColors.default;
};

const DepartmentCards = () => {
  const [deptStats, setDeptStats] = useState({ hrStats: [], assetStats: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [selectedDept, setSelectedDept] = useState("");
  const [owners, setOwners] = useState([]);
  const [selectedAnnexure, setSelectedAnnexure] = useState("");
  const token = sessionStorage.getItem("token");

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/requests/analytics/department`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const data = await res.json();
        setDeptStats(data);
      } catch {
        setError("Failed to load department statistics");
      } finally {
        setLoading(false);
      }
    };
    fetchStats();
  }, [token]);

  const fetchDeptRequests = async (deptId, annexure) => {
    try {
      const res = await fetch(
        `${API_BASE}/api/requests/analytics/department/${deptId}?annexure=${annexure}`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      const data = await res.json();
      setOwners(data);
      setSelectedDept(deptId);
      setSelectedAnnexure(annexure);
      setShowModal(true);
    } catch {
      setError("Failed to load department requests");
    }
  };

  const totalHr =
    deptStats.hrStats?.reduce((s, d) => s + d.count, 0) || 0;
  const totalAsset =
    deptStats.assetStats?.reduce((s, d) => s + d.count, 0) || 0;

  const getInitials = (f, l) =>
    `${f ? f[0].toUpperCase() : "?"}${l ? l[0].toUpperCase() : "?"}`;

  const formatDetails = (o) => {
    if (o.assetRequest) {
      const t = [];
      ["laptop", "desktop", "printer", "monitor", "storage"].forEach((k) => {
        if (o.assetRequest[k]) t.push(k.charAt(0).toUpperCase() + k.slice(1));
      });
      if (o.assetRequest.other) t.push("Other");
      return t.join(", ") || "-";
    }
    if (o.windowId || o.emailId || o.internetId) {
      const t = [];
      if (o.windowId) t.push("Windows");
      if (o.emailId) t.push("Email");
      if (o.internetId) t.push("Internet");
      return t.join(", ") || "-";
    }
    return o.details || "-";
  };

  if (loading)
    return (
      <div style={S.loading}>
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
        <div style={S.spinner} />
        <p>Loading department statistics...</p>
      </div>
    );

  if (error)
    return (
      <div style={S.error}>
        <div style={{ fontSize: 36 }}>⚠️</div>
        <p>{error}</p>
        <button style={S.btn} onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );

  const renderDeptSection = (stats, isAccess) => {
    const total = isAccess ? totalHr : totalAsset;
    const accent = isAccess ? "#0a6ed1" : "#107e3e";
    const icon = isAccess ? "🔐" : "💻";
    const title = isAccess ? "Annexure-1" : "Annexure-2";
    const subtitle = isAccess
      ? "Access Requests by Department"
      : "Asset Requests by Department";

    return (
      <div style={S.section}>
        <div style={S.header}>
          <div style={S.headerLeft}>
            <div style={S.iconBox(isAccess ? "#e3f2fd" : "#e8f5e9")}>
              {icon}
            </div>
            <div>
              <h3 style={S.title}>{title}</h3>
              <p style={S.subtitle}>{subtitle}</p>
            </div>
          </div>
          <div style={S.totalBadge}>
            <span style={S.totalLabel}>Total</span>
            <span style={S.totalValue}>{total}</span>
          </div>
        </div>

        {stats?.length === 0 ? (
          <div style={S.empty}>
            <div style={{ fontSize: 36 }}>📭</div>
            <p style={{ fontSize: 12, margin: "4px 0 0" }}>
              No requests found
            </p>
          </div>
        ) : (
          <div style={S.grid}>
            {stats.map((dept, i) => (
              <div
                key={i}
                style={S.card}
                onClick={() =>
                  fetchDeptRequests(dept._id, isAccess ? 1 : 2)
                }
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = "translateY(-2px)";
                  e.currentTarget.style.boxShadow =
                    "0 6px 16px rgba(0,0,0,0.1)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = "none";
                  e.currentTarget.style.boxShadow = "none";
                }}
              >
                <div style={S.cardHeader}>
                  <div style={S.cardIcon}>🏢</div>
                  <span style={S.cardBadge(isAccess)}>
                    {isAccess ? "Access" : "Asset"}
                  </span>
                </div>
                <p style={S.deptName}>{dept._id || "Unknown"}</p>
                <div style={S.statsRow}>
                  <div>
                    <span style={S.statNum}>{dept.count}</span>
                    <span style={S.statLbl}>Requests</span>
                  </div>
                  {dept.averageDays && (
                    <div>
                      <span style={S.statNum}>{dept.averageDays}</span>
                      <span style={S.statLbl}>Days Avg</span>
                    </div>
                  )}
                </div>
                <span style={S.link}>View Details →</span>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={S.wrap}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      {renderDeptSection(deptStats.hrStats, true)}
      {renderDeptSection(deptStats.assetStats, false)}

      {/* modal */}
      {showModal && (
        <div style={S.overlay} onClick={() => setShowModal(false)}>
          <div style={S.modal} onClick={(e) => e.stopPropagation()}>
            <div style={S.modalHeader}>
              <div>
                <h2 style={S.modalTitle}>
                  {selectedDept} — Annexure-{selectedAnnexure}
                </h2>
                <p style={S.modalSubtitle}>
                  {owners.length} record{owners.length !== 1 ? "s" : ""} found
                </p>
              </div>
              <button style={S.modalClose} onClick={() => setShowModal(false)}>
                ✕
              </button>
            </div>

            <div style={S.tableWrap}>
              {owners.length === 0 ? (
                <div style={{ ...S.empty, padding: 48 }}>
                  <div style={{ fontSize: 42 }}>📭</div>
                  <h3>No Records Found</h3>
                </div>
              ) : (
                <table style={S.table}>
                  <thead>
                    <tr>
                      <th style={S.th}>Employee</th>
                      <th style={S.th}>Department</th>
                      <th style={S.th}>Status</th>
                      <th style={S.th}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {owners.map((o, i) => {
                      const sc = getStatusStyle(o.status);
                      return (
                        <tr key={`${o.employeeId}-${i}`}>
                          <td style={S.td}>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              <div
                                style={{
                                  width: 30,
                                  height: 30,
                                  borderRadius: "50%",
                                  background:
                                    "linear-gradient(135deg,#0a6ed1,#085caf)",
                                  color: "#fff",
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  fontSize: 11,
                                  fontWeight: 700,
                                }}
                              >
                                {getInitials(o.firstName, o.lastName)}
                              </div>
                              <div>
                                <div style={{ fontWeight: 600, fontSize: 13 }}>
                                  {o.firstName} {o.lastName}
                                </div>
                                <div
                                  style={{ fontSize: 11, color: "#6a6d70" }}
                                >
                                  ID: {o.employeeId}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={S.td}>{o.department || "-"}</td>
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
                Showing {owners.length} of {owners.length} records
              </span>
              <button style={S.btn} onClick={() => setShowModal(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DepartmentCards;