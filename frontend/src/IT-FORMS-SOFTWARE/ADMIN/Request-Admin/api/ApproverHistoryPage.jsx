import React, { useState, useMemo, useEffect } from "react";
import { fetchApproverHistory } from "../api/approverAPI";
import axios from "axios";
import "./ApproverHistoryPage.css";
import StatusDialog from "../../../components/StatusDialog";

const ApproverHistoryPage = () => {
  const [employeeId, setEmployeeId] = useState("");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [auditReqId, setAuditReqId] = useState(null);
  const [auditLogs, setAuditLogs] = useState({});
  const [showAuditModal, setShowAuditModal] = useState(false);
  const [filters, setFilters] = useState({
    department: "All",
    status: "All",
    type: "All",
  });
  const [statusDialog, setStatusDialog] = useState({
    open: false,
    title: "",
    message: "",
    severity: "success",
  });

  const token = localStorage.getItem("token");

  const searchHistory = async () => {
    if (!employeeId.trim()) {
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Please enter an Employee ID",
        severity: "error",
      });
      return;
    }
    setLoading(true);

    try {
      const res = await fetchApproverHistory(employeeId.trim(), token);
      setData(res);
    } catch (err) {
      console.error(err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: "Failed to fetch approver history",
        severity: "error",
      });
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

  // Filtered data
  const filteredData = useMemo(() => {
    if (!data?.data) return [];
    return data.data.filter((item) => {
      return (
        (filters.department === "All" ||
          item.department === filters.department) &&
        (filters.status === "All" || item.status === filters.status) &&
        (filters.type === "All" || item.type === filters.type)
      );
    });
  }, [data, filters]);

  // Unique options for dropdowns
  const departments = useMemo(() => {
    if (!data?.data) return [];
    return ["All", ...new Set(data.data.map((item) => item.department).filter(Boolean))];
  }, [data]);

  const statuses = useMemo(() => {
    if (!data?.data) return [];
    return ["All", ...new Set(data.data.map((item) => item.status).filter(Boolean))];
  }, [data]);

  const types = useMemo(() => {
    if (!data?.data) return [];
    return ["All", ...new Set(data.data.map((item) => item.type).filter(Boolean))];
  }, [data]);

  // Get status badge class
  const getStatusClass = (status) => {
    if (!status) return "AH-status-default";
    const normalized = status.toLowerCase().replace(/\s+/g, '-');
    return `AH-status-${normalized}`;
  };

  // Get annexure badge class
  const getAnnexureClass = (type) => {
    if (!type) return "AH-annexure-default";
    return type === 'Annexure-1' ? 'AH-annexure-1' : 'AH-annexure-2';
  };

  // Get user initials for avatar
  const getUserInitials = (firstName, lastName) => {
    const first = firstName ? firstName[0].toUpperCase() : '';
    const last = lastName ? lastName[0].toUpperCase() : '';
    return first + last;
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      searchHistory();
    }
  };

  return (
    <div className="AH-container">

      {/* Search Section */}
      <div className="AH-search-section">
        <div className="AH-search-container">
          <div className="AH-search-wrapper">
            <span className="AH-search-icon">🔍</span>
            <input
              type="text"
              placeholder="Enter Approver Employee ID"
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
              onKeyPress={handleKeyPress}
              className="AH-search-input"
            />
            {employeeId && (
              <button
                className="AH-search-clear"
                onClick={() => setEmployeeId("")}
                aria-label="Clear search"
              >
                ✕
              </button>
            )}
          </div>
          <button
            onClick={searchHistory}
            className="AH-search-button"
            disabled={loading || !employeeId.trim()}
          >
            {loading ? (
              <>
                <span className="AH-loading-spinner"></span>
                Searching...
              </>
            ) : (
              <>
                <span className="AH-search-button-icon">📊</span>
                Search History
              </>
            )}
          </button>
        </div>
        <div className="AH-search-tip">
          <span className="AH-tip-icon">💡</span>
          Enter the approver's employee ID to view their approval history
        </div>
      </div>

      {/* Results Section */}
      {data && (
        <div className="AH-results-container">
          {/* Summary Cards */}
          <div className="AH-summary-cards">
            <div className="AH-summary-card">
              <div className="AH-summary-icon">👤</div>
              <div className="AH-summary-content">
                <h3 className="AH-summary-title">Approver</h3>
                <p className="AH-summary-value">{data.approver}</p>
                <span className="AH-summary-label">Employee ID</span>
              </div>
            </div>
            <div className="AH-summary-card">
              <div className="AH-summary-icon">📄</div>
              <div className="AH-summary-content">
                <h3 className="AH-summary-title">Annexure-1</h3>
                <p className="AH-summary-value">{data.annexure1Count || 0}</p>
                <span className="AH-summary-label">Approvals</span>
              </div>
            </div>
            <div className="AH-summary-card">
              <div className="AH-summary-icon">💻</div>
              <div className="AH-summary-content">
                <h3 className="AH-summary-title">Annexure-2</h3>
                <p className="AH-summary-value">{data.annexure2Count || 0}</p>
                <span className="AH-summary-label">Approvals</span>
              </div>
            </div>
            <div className="AH-summary-card">
              <div className="AH-summary-icon">📈</div>
              <div className="AH-summary-content">
                <h3 className="AH-summary-title">Total</h3>
                <p className="AH-summary-value">
                  {(data.annexure1Count || 0) + (data.annexure2Count || 0)}
                </p>
                <span className="AH-summary-label">All Approvals</span>
              </div>
            </div>
          </div>

          {/* Filters */}
          <div className="AH-filters-section">
            <div className="AH-filters-header">
              <h3 className="AH-filters-title">Filter Results</h3>
              <button
                className="AH-reset-filters"
                onClick={() => setFilters({ department: "All", status: "All", type: "All" })}
              >
                <span className="AH-reset-icon">🔄</span>
                Reset Filters
              </button>
            </div>
            <div className="AH-filters-grid">
              <div className="AH-filter-group">
                <label className="AH-filter-label">
                  <span className="AH-filter-icon">🏢</span>
                  Department
                </label>
                <select
                  value={filters.department}
                  onChange={(e) =>
                    setFilters({ ...filters, department: e.target.value })
                  }
                  className="AH-filter-select"
                >
                  {departments.map((dep) => (
                    <option key={dep} value={dep}>
                      {dep}
                    </option>
                  ))}
                </select>
              </div>
              <div className="AH-filter-group">
                <label className="AH-filter-label">
                  <span className="AH-filter-icon">📌</span>
                  Status
                </label>
                <select
                  value={filters.status}
                  onChange={(e) =>
                    setFilters({ ...filters, status: e.target.value })
                  }
                  className="AH-filter-select"
                >
                  {statuses.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className="AH-filter-group">
                <label className="AH-filter-label">
                  <span className="AH-filter-icon">📄</span>
                  Annexure Type
                </label>
                <select
                  value={filters.type}
                  onChange={(e) => setFilters({ ...filters, type: e.target.value })}
                  className="AH-filter-select"
                >
                  {types.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Results Table */}
          <div className="AH-table-section">
            <div className="AH-table-header-section">
              <h3 className="AH-table-title">
                Approval History
                <span className="AH-table-count">
                  {filteredData.length} approval{filteredData.length !== 1 ? 's' : ''}
                </span>
              </h3>
              {filteredData.length > 0 && (
                <div className="AH-table-actions">
                  <button className="AH-export-button">
                    <span className="AH-export-icon">📥</span>
                    Export CSV
                  </button>
                </div>
              )}
            </div>

            {filteredData.length === 0 ? (
              <div className="AH-empty-results">
                <div className="AH-empty-icon">📭</div>
                <h4 className="AH-empty-title">No Approvals Found</h4>
                <p className="AH-empty-message">
                  No approval records match your current filters. Try adjusting your criteria.
                </p>
              </div>
            ) : (
              <div className="AH-table-container">
                <table className="AH-table">
                  <thead className="AH-table-head">
                    <tr>
                      <th className="AH-table-th AH-th-employee">Employee</th>
                      <th className="AH-table-th AH-th-dept">Department</th>
                      <th className="AH-table-th AH-th-status">Status</th>
                      <th className="AH-table-th AH-th-annexure">Annexure</th>
                      <th className="AH-table-th AH-th-actions">Actions</th>
                      <th className="AH-table-th AH-th-date">Approved Date</th>
                    </tr>
                  </thead>
                  <tbody className="AH-table-body">
                    {filteredData.map((item) => (
                      <tr key={item._id} className="AH-table-row">
                        <td className="AH-table-td AH-td-employee">
                          <div className="AH-employee-info">
                            <div className="AH-employee-avatar">
                              {getUserInitials(item.firstName, item.lastName)}
                            </div>
                            <div className="AH-employee-details">
                              <div className="AH-employee-name">
                                {item.firstName} {item.lastName}
                                {item.multipleApprovals && (
                                  <span className="AH-multiple-badge">
                                    <span className="AH-multiple-icon">🔀</span>
                                    Multiple
                                  </span>
                                )}
                              </div>
                              <div className="AH-employee-meta">
                                <span className="AH-employee-id">#{item.employeeId}</span>
                                <span className="AH-employee-divider">•</span>
                                <span className="AH-employee-role">{item.designation}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="AH-table-td AH-td-dept">
                          <span className="AH-dept-name">{item.department}</span>
                        </td>
                        <td className="AH-table-td AH-td-status">
                          <span className={`AH-status-badge ${getStatusClass(item.status)}`}>
                            {item.status}
                          </span>
                        </td>
                        <td className="AH-table-td AH-td-annexure">
                          <span className={`AH-annexure-badge ${getAnnexureClass(item.type)}`}>
                            {item.type}
                          </span>
                        </td>
                        <td className="AH-table-td AH-td-actions">
                          <button
                            className="AH-audit-button"
                            onClick={() => {
                              setAuditReqId(item._id);
                              setShowAuditModal(true);
                              if (!auditLogs[item._id]) loadAuditLogs(item._id);
                            }}
                          >
                            <span className="AH-audit-icon">🔍</span>
                            View Audit Trail
                          </button>
                        </td>
                        <td className="AH-table-td AH-td-date">
                          <div className="AH-date-container">
                            <div className="AH-date">{new Date(item.approvedAt).toLocaleDateString()}</div>
                            <div className="AH-time">{new Date(item.approvedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Table Footer */}
            {filteredData.length > 0 && (
              <div className="AH-table-footer">
                <div className="AH-footer-info">
                  Showing <strong>{filteredData.length}</strong> of <strong>{data.data?.length || 0}</strong> approvals
                </div>
                <div className="AH-pagination">
                  <button className="AH-pagination-button AH-pagination-prev" disabled>
                    ← Previous
                  </button>
                  <span className="AH-pagination-info">Page 1 of 1</span>
                  <button className="AH-pagination-button AH-pagination-next" disabled>
                    Next →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="AH-loading-overlay">
          <div className="AH-loading-content">
            <div className="AH-loading-spinner-large"></div>
            <p className="AH-loading-text">Fetching approver history...</p>
          </div>
        </div>
      )}

      {/* Initial State */}
      {!data && !loading && (
        <div className="AH-initial-state">
          <div className="AH-initial-icon">📊</div>
          <h3 className="AH-initial-title">Approver History Search</h3>
          <p className="AH-initial-message">
            Enter an approver's Employee ID to view their approval history,
            including Annexure-1 and Annexure-2 approvals.
          </p>
          <div className="AH-tips">
            <div className="AH-tip">
              <span className="AH-tip-number">1</span>
              Enter the approver's Employee ID
            </div>
            <div className="AH-tip">
              <span className="AH-tip-number">2</span>
              Click "Search History" to view approvals
            </div>
            <div className="AH-tip">
              <span className="AH-tip-number">3</span>
              Filter results by department, status, or annexure type
            </div>
          </div>
        </div>
      )}

      {/* Audit Modal */}
      {showAuditModal && (
        <div className="AH-modal-overlay" onClick={() => setShowAuditModal(false)}>
          <div className="AH-modal" onClick={(e) => e.stopPropagation()}>
            <div className="AH-modal-header">
              <h3 className="AH-modal-title">
                <span className="AH-modal-icon">🔍</span>
                Audit Trail
              </h3>
              <button
                className="AH-modal-close"
                onClick={() => setShowAuditModal(false)}
              >
                ✕
              </button>
            </div>
            <div className="AH-modal-content">
              {auditLogs[auditReqId] ? (
                <div className="AH-audit-timeline">
                  {auditLogs[auditReqId].map((log, index) => (
                    <div key={index} className="AH-audit-item">
                      <div className="AH-audit-icon">
                        {log.action === 'Approved' ? '✅' :
                          log.action === 'Rejected' ? '❌' :
                            log.action === 'Pending' ? '⏳' : '📝'}
                      </div>
                      <div className="AH-audit-content">
                        <div className="AH-audit-header">
                          <span className="AH-audit-action">{log.action}</span>
                          <span className="AH-audit-time">
                            {new Date(log.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <div className="AH-audit-details">
                          <span className="AH-audit-approver">{log.approverName}</span>
                          {log.comments && (
                            <div className="AH-audit-comments">
                              <strong>Comments:</strong> {log.comments}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="AH-audit-loading">
                  <div className="AH-loading-spinner"></div>
                  <p>Loading audit trail...</p>
                </div>
              )}
            </div>
            <div className="AH-modal-footer">
              <button
                className="AH-modal-button"
                onClick={() => setShowAuditModal(false)}
              >
                Close
              </button>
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
    </div>
  );
};

export default ApproverHistoryPage;
