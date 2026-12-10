import React, { useEffect, useState, useCallback } from "react";

const API_BASE = "https://apodashboard:5050";

/* ---------- inline style helpers ---------- */
const S = {
  wrap: { display: "flex", flexDirection: "column", gap: 20 },
  header: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 12,
  },
  headerLeft: { display: "flex", alignItems: "center", gap: 12 },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 10,
    background: "linear-gradient(135deg,#0a6ed1,#085caf)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 22,
  },
  title: { fontSize: 17, fontWeight: 700, margin: 0 },
  subtitle: { fontSize: 12, color: "#6a6d70", margin: "2px 0 0" },
  badgeRow: { display: "flex", gap: 8 },
  badge: {
    background: "#f5f6f7",
    border: "1px solid #e5e8eb",
    borderRadius: 8,
    padding: "6px 12px",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    minWidth: 80,
  },
  badgeLabel: { fontSize: 10, color: "#6a6d70", textTransform: "uppercase" },
  badgeValue: { fontSize: 16, fontWeight: 700 },
  section: { display: "flex", flexDirection: "column", gap: 10 },
  sectionHeader: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
  },
  sectionTitleWrap: { display: "flex", alignItems: "center", gap: 8 },
  dot: (color) => ({
    width: 8,
    height: 8,
    borderRadius: "50%",
    background: color,
  }),
  sectionTitle: { fontSize: 14, fontWeight: 700, margin: 0 },
  sectionCount: { fontSize: 12, color: "#6a6d70" },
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
  cardIcon: (color) => ({
    width: 32,
    height: 32,
    borderRadius: 8,
    background: `${color}18`,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: 16,
  }),
  cardBadge: (cat) => ({
    fontSize: 9,
    fontWeight: 700,
    textTransform: "uppercase",
    padding: "2px 8px",
    borderRadius: 10,
    background: cat === "access" ? "#e3f2fd" : "#e8f5e9",
    color: cat === "access" ? "#0a6ed1" : "#107e3e",
  }),
  cardTitle: { fontSize: 12, fontWeight: 600, margin: 0, color: "#32363a" },
  cardCount: { fontSize: 22, fontWeight: 700, margin: 0 },
  cardLink: { fontSize: 11, fontWeight: 600, color: "#0a6ed1" },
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
    alignItems: "flex-start",
    padding: "20px 24px",
    borderBottom: "1px solid #e5e8eb",
    background: "#fafbfc",
  },
  modalTitle: { fontSize: 18, fontWeight: 700, margin: 0 },
  modalSubtitle: { fontSize: 12, color: "#6a6d70", margin: "3px 0 0" },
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
  btn: (variant) => ({
    background: variant === "primary" ? "#0a6ed1" : "#fff",
    color: variant === "primary" ? "#fff" : "#0a6ed1",
    border: `1px solid ${variant === "primary" ? "#0a6ed1" : "#0a6ed1"}`,
    borderRadius: 8,
    padding: "8px 16px",
    fontSize: 13,
    fontWeight: 600,
    cursor: "pointer",
  }),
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
  errorAlert: {
    display: "flex",
    alignItems: "flex-start",
    gap: 10,
    background: "#fdecea",
    border: "1px solid #f5c6cb",
    borderRadius: 8,
    padding: 12,
    fontSize: 13,
  },
};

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

const Categories = () => {
  const accessTypes = [
    { label: "Windows", value: "windows", icon: "🖥️", color: "#0a6ed1" },
    { label: "Email", value: "email", icon: "📧", color: "#107e3e" },
    { label: "Internet", value: "internet", icon: "🌐", color: "#e78c07" },
    {
      label: "Internal Email",
      value: "internal",
      icon: "📨",
      color: "#2e7eb0",
    },
    {
      label: "Other Domain Email",
      value: "otherdomain",
      icon: "📤",
      color: "#6a1b9a",
    },
    {
      label: "Email on Phone",
      value: "mobileEmailAccess",
      icon: "📱",
      color: "#d32f2f",
    },
  ];

  const assetTypes = [
    { label: "Laptop", value: "laptop", icon: "💻", color: "#107e3e" },
    { label: "Desktop", value: "desktop", icon: "🖥️", color: "#0a6ed1" },
    { label: "Printer", value: "printer", icon: "🖨️", color: "#e78c07" },
    { label: "Monitor", value: "monitor", icon: "📺", color: "#9c27b0" },
    { label: "Storage", value: "storage", icon: "💾", color: "#f39c12" },
    { label: "Other", value: "other", icon: "📦", color: "#95a5a6" },
  ];

  const [accessCounts, setAccessCounts] = useState({});
  const [assetCounts, setAssetCounts] = useState({});
  const [selectedType, setSelectedType] = useState(null);
  const [owners, setOwners] = useState([]);
  const [loading, setLoading] = useState({ access: true, asset: true });
  const [showModal, setShowModal] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [error, setError] = useState("");

  const getToken = () =>
    localStorage.getItem("token") || sessionStorage.getItem("token");

  const fetchWithAuth = useCallback(async (url) => {
    const token = getToken();
    if (!token) throw new Error("No authentication token found.");
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      if (res.status === 401) {
        localStorage.removeItem("token");
        sessionStorage.removeItem("token");
        window.location.href = "/login";
      }
      throw new Error(`HTTP ${res.status}`);
    }
    return res.json();
  }, []);

  const fetchAccessCounts = useCallback(async () => {
    setLoading((p) => ({ ...p, access: true }));
    try {
      const data = await fetchWithAuth(
        `${API_BASE}/api/requests/categories/access`
      );
      if (data?.counts) {
        const m = {};
        accessTypes.forEach((t) => (m[t.value] = data.counts[t.value] || 0));
        setAccessCounts(m);
      } else {
        const counts = {};
        for (const t of accessTypes) {
          try {
            const r = await fetchWithAuth(
              `${API_BASE}/api/requests/access?type=${t.value}`
            );
            counts[t.value] = Array.isArray(r) ? r.length : 0;
          } catch {
            counts[t.value] = 0;
          }
        }
        setAccessCounts(counts);
      }
    } catch (e) {
      setError(e.message);
      const d = {};
      accessTypes.forEach((t) => (d[t.value] = 0));
      setAccessCounts(d);
    } finally {
      setLoading((p) => ({ ...p, access: false }));
    }
  }, [fetchWithAuth]);

  const fetchAssetCounts = useCallback(async () => {
    setLoading((p) => ({ ...p, asset: true }));
    try {
      const data = await fetchWithAuth(
        `${API_BASE}/api/requests/categories/asset`
      );
      if (data?.counts) {
        const m = {};
        assetTypes.forEach((t) => (m[t.value] = data.counts[t.value] || 0));
        setAssetCounts(m);
      } else {
        const counts = {};
        for (const t of assetTypes) {
          try {
            const r = await fetchWithAuth(
              `${API_BASE}/api/requests/assets?type=${t.value}`
            );
            counts[t.value] = Array.isArray(r) ? r.length : 0;
          } catch {
            counts[t.value] = 0;
          }
        }
        setAssetCounts(counts);
      }
    } catch (e) {
      setError(e.message);
      const d = {};
      assetTypes.forEach((t) => (d[t.value] = 0));
      setAssetCounts(d);
    } finally {
      setLoading((p) => ({ ...p, asset: false }));
    }
  }, [fetchWithAuth]);

  useEffect(() => {
    fetchAccessCounts();
    fetchAssetCounts();
  }, [fetchAccessCounts, fetchAssetCounts]);

  const handleCardClick = async (type, category, label) => {
    setSelectedType({ type, category, label });
    setShowModal(true);
    setModalLoading(true);
    setOwners([]);
    try {
      const url =
        category === "access"
          ? `${API_BASE}/api/requests/access?type=${type}`
          : `${API_BASE}/api/requests/assets?type=${type}`;
      const data = await fetchWithAuth(url);
      setOwners(Array.isArray(data) ? data : []);
    } catch {
      setOwners([]);
    } finally {
      setModalLoading(false);
    }
  };

  const getInitials = (f, l) =>
    `${f ? f[0].toUpperCase() : "?"}${l ? l[0].toUpperCase() : "?"}`;

  const formatAssetDetails = (o) => {
    if (selectedType?.category === "asset" && o.assetRequest) {
      const t = [];
      ["laptop", "desktop", "printer", "monitor", "storage"].forEach((k) => {
        if (o.assetRequest[k]) t.push(k.charAt(0).toUpperCase() + k.slice(1));
      });
      if (o.assetRequest.other) t.push("Other");
      return t.join(", ") || "-";
    }
    if (selectedType?.category === "access") {
      const t = [];
      if (o.windowId) t.push("Windows");
      if (o.emailId) t.push("Email");
      if (o.internetId) t.push("Internet");
      if (o.internalAccess) t.push("Internal");
      if (o.otherDomainAccess) t.push("Other Domain");
      return t.join(", ") || "-";
    }
    return "-";
  };

  const totalAccess = Object.values(accessCounts).reduce((a, b) => a + b, 0);
  const totalAsset = Object.values(assetCounts).reduce((a, b) => a + b, 0);

  const renderCards = (types, counts, cat) => (
    <div style={S.grid}>
      {types.map((t) => (
        <div
          key={t.value}
          style={S.card}
          onClick={() => handleCardClick(t.value, cat, t.label)}
          onMouseEnter={(e) => {
            e.currentTarget.style.transform = "translateY(-2px)";
            e.currentTarget.style.boxShadow = "0 6px 16px rgba(0,0,0,0.1)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.transform = "none";
            e.currentTarget.style.boxShadow = "none";
          }}
        >
          <div style={S.cardHeader}>
            <div style={S.cardIcon(t.color)}>{t.icon}</div>
            <span style={S.cardBadge(cat)}>
              {cat === "access" ? "Access" : "Asset"}
            </span>
          </div>
          <p style={S.cardTitle}>{t.label}</p>
          <h3 style={S.cardCount}>
            {loading[cat] ? "..." : counts[t.value] || 0}
          </h3>
          <span style={S.cardLink}>View Details →</span>
        </div>
      ))}
    </div>
  );

  return (
    <div style={S.wrap}>
      <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>

      {/* header */}
      <div style={S.header}>
        <div style={S.headerLeft}>
          <div style={S.headerIcon}>📊</div>
          <div>
            <h2 style={S.title}>Request Categories</h2>
            <p style={S.subtitle}>Access & asset requests by category</p>
          </div>
        </div>
        <div style={S.badgeRow}>
          <div style={S.badge}>
            <span style={S.badgeLabel}>Access</span>
            <span style={S.badgeValue}>{totalAccess}</span>
          </div>
          <div style={S.badge}>
            <span style={S.badgeLabel}>Assets</span>
            <span style={S.badgeValue}>{totalAsset}</span>
          </div>
        </div>
      </div>

      {/* error */}
      {error && (
        <div style={S.errorAlert}>
          <span>⚠️</span>
          <div style={{ flex: 1 }}>
            <strong>Error loading data</strong>
            <p style={{ margin: "2px 0 0" }}>{error}</p>
          </div>
          <button
            onClick={() => setError("")}
            style={{
              background: "none",
              border: "none",
              cursor: "pointer",
              fontSize: 14,
            }}
          >
            ✕
          </button>
        </div>
      )}

      {/* access */}
      <div style={S.section}>
        <div style={S.sectionHeader}>
          <div style={S.sectionTitleWrap}>
            <div style={S.dot("#0a6ed1")} />
            <h3 style={S.sectionTitle}>Access Requests</h3>
          </div>
          <span style={S.sectionCount}>{totalAccess} total</span>
        </div>
        {renderCards(accessTypes, accessCounts, "access")}
      </div>

      {/* asset */}
      <div style={S.section}>
        <div style={S.sectionHeader}>
          <div style={S.sectionTitleWrap}>
            <div style={S.dot("#107e3e")} />
            <h3 style={S.sectionTitle}>Asset Requests</h3>
          </div>
          <span style={S.sectionCount}>{totalAsset} total</span>
        </div>
        {renderCards(assetTypes, assetCounts, "asset")}
      </div>

      {/* modal */}
      {showModal && (
        <div style={S.overlay} onClick={() => setShowModal(false)}>
          <div style={S.modal} onClick={(e) => e.stopPropagation()}>
            <div style={S.modalHeader}>
              <div>
                <h2 style={S.modalTitle}>
                  {selectedType?.label}{" "}
                  {selectedType?.category === "access" ? "Access" : "Asset"}{" "}
                  Requests
                </h2>
                <p style={S.modalSubtitle}>
                  {modalLoading
                    ? "Loading..."
                    : `${owners.length} request${owners.length !== 1 ? "s" : ""
                    } found`}
                </p>
              </div>
              <button style={S.modalClose} onClick={() => setShowModal(false)}>
                ✕
              </button>
            </div>

            <div style={S.tableWrap}>
              {modalLoading ? (
                <div style={S.loading}>
                  <div style={S.spinner} />
                  <p>Loading request details...</p>
                </div>
              ) : owners.length === 0 ? (
                <div style={{ ...S.loading, padding: 48 }}>
                  <div style={{ fontSize: 42 }}>📭</div>
                  <h3 style={{ margin: 0 }}>No Requests Found</h3>
                  <p style={{ fontSize: 13 }}>
                    There are no {selectedType?.label?.toLowerCase()}{" "}
                    {selectedType?.category === "access" ? "access" : "asset"}{" "}
                    requests.
                  </p>
                  <button
                    style={S.btn("primary")}
                    onClick={() => setShowModal(false)}
                  >
                    Close
                  </button>
                </div>
              ) : (
                <table style={S.table}>
                  <thead>
                    <tr>
                      <th style={S.th}>Employee</th>
                      <th style={S.th}>Department</th>
                      <th style={S.th}>Status</th>
                      <th style={S.th}>Details</th>
                      {selectedType?.category === "access" && (
                        <th style={S.th}>Assigned ID</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {owners.map((o, i) => {
                      const sc = getStatusStyle(o.status);
                      return (
                        <tr key={o._id || `${o.employeeId}-${i}`}>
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
                                  ID: {o.employeeId || "N/A"} ·{" "}
                                  {o.designation || "-"}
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
                          <td style={S.td}>{formatAssetDetails(o)}</td>
                          {selectedType?.category === "access" && (
                            <td style={S.td}>
                              {o.assignedWindowsId ||
                                o.assignedEmailId ||
                                o.assignedInternetId ||
                                o.assignedInternalEmailId ||
                                o.assignedOtherDomainId ||
                                o.assignedmobileEmailAccess ||
                                "-"}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div style={S.modalFooter}>
              <span style={{ fontSize: 13, color: "#6a6d70" }}>
                Showing <strong>{owners.length}</strong> of {owners.length}{" "}
                record{owners.length !== 1 ? "s" : ""}
              </span>
              <button
                style={S.btn("secondary")}
                onClick={() => setShowModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Categories;