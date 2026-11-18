import React from "react";
import { formatAssetDetails } from "./utils";
import "./OwnersTable.css"

const OwnersTable = ({ owners, selectedAsset, title }) => {
  // Function to get user initials for avatar
  const getUserInitials = (firstName, lastName) => {
    const first = firstName ? firstName[0].toUpperCase() : '';
    const last = lastName ? lastName[0].toUpperCase() : '';
    return first + last;
  };

  // Function to get status badge class
  const getStatusClass = (status) => {
    if (!status) return "sap-status-default";
    const normalized = status.toLowerCase().replace(/\s+/g, '-');
    return `sap-status-${normalized}`;
  };

  // Function to get annexure badge class
  const getAnnexureClass = (annexure) => {
    if (!annexure) return "sap-annexure-default";
    return annexure === 'Annexure-1' ? 'sap-annexure-1' : 'sap-annexure-2';
  };

  // Handle export functionality
  const handleExportCSV = () => {
    if (owners.length === 0) return;

    const headers = [
      "Employee Name",
      "Employee ID",
      "Department",
      "Designation",
      "Annexure",
      "Status",
      "Details"
    ];

    const csvData = owners.map((owner) => [
      `${owner.firstName} ${owner.lastName}`,
      owner.employeeId,
      owner.department,
      owner.designation,
      owner.annexure || "N/A",
      owner.status || "Unknown",
      formatAssetDetails(owner)
    ]);

    const csvContent = [
      headers.join(","),
      ...csvData.map((row) => row.map((cell) => `"${cell}"`).join(",")),
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.href = url;
    link.setAttribute("download", `${title || selectedAsset || "owners"}_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="sap-owners-table">
      {/* Header Section */}
      <div className="sap-table-header">
        <div className="sap-table-header-left">
          <div className="sap-table-header-icon-wrapper">
            <span className="sap-table-header-icon">👥</span>
          </div>
          <div className="sap-table-header-info">
            <h2 className="sap-table-title">{title || `Owners of ${selectedAsset}`}</h2>
            <p className="sap-table-subtitle">
              {owners.length} employee record{owners.length !== 1 ? 's' : ''} found
            </p>
          </div>
        </div>
        
        <div className="sap-table-header-right">
          <div className="sap-stats-badge">
            <div className="sap-stat-item">
              <span className="sap-stat-label">Total Records</span>
              <span className="sap-stat-value">{owners.length}</span>
            </div>
          </div>
          <div className="sap-header-actions">
            <button 
              className="sap-button sap-button-secondary"
              onClick={handleExportCSV}
              disabled={owners.length === 0}
            >
              <span className="sap-button-icon">📥</span>
              Export to CSV
            </button>
            <button className="sap-button sap-button-tertiary">
              <span className="sap-button-icon">🔍</span>
              Filter
            </button>
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="sap-table-wrapper">
        {owners.length === 0 ? (
          <div className="sap-empty-state">
            <div className="sap-empty-state-icon">📭</div>
            <h3 className="sap-empty-state-title">No Records Found</h3>
            <p className="sap-empty-state-message">
              There are no employee records available for this selection.
            </p>
            <button className="sap-button sap-button-primary" disabled>
              Refresh Data
            </button>
          </div>
        ) : (
          <>
            <div className="sap-table-scroll-container">
              <table className="sap-table">
                <thead>
                  <tr>
                    <th className="sap-th-user">
                      <div className="sap-th-content">
                        <span className="sap-th-icon">👤</span>
                        Employee
                      </div>
                    </th>
                    <th className="sap-th-id">
                      <div className="sap-th-content">
                        <span className="sap-th-icon">🆔</span>
                        Employee ID
                      </div>
                    </th>
                    <th className="sap-th-dept">
                      <div className="sap-th-content">
                        <span className="sap-th-icon">🏢</span>
                        Department
                      </div>
                    </th>
                    <th className="sap-th-role">
                      <div className="sap-th-content">
                        <span className="sap-th-icon">💼</span>
                        Designation
                      </div>
                    </th>
                    <th className="sap-th-status">
                      <div className="sap-th-content">
                        <span className="sap-th-icon">📌</span>
                        Status
                      </div>
                    </th>
                    <th className="sap-th-details">
                      <div className="sap-th-content">
                        <span className="sap-th-icon">🔑</span>
                        Details
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {owners.map((owner, index) => (
                    <tr key={`${owner.employeeId}-${index}`} className="sap-table-row">
                      <td className="sap-td-user">
                        <div className="sap-user-info">
                          <div className="sap-user-avatar">
                            {getUserInitials(owner.firstName, owner.lastName)}
                          </div>
                          <div className="sap-user-details">
                            <span className="sap-user-name">
                              {owner.firstName} {owner.lastName}
                            </span>
                            {owner.designation && (
                              <span className="sap-user-role">
                                {owner.designation}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="sap-td-id">
                        <div className="sap-id-container">
                          <span className="sap-id-value">{owner.employeeId}</span>
                        </div>
                      </td>
                      <td className="sap-td-dept">
                        <div className="sap-dept-container">
                          <span className="sap-dept-name">{owner.department || "N/A"}</span>
                          {owner.annexure && (
                            <span className={`sap-annexure-badge ${getAnnexureClass(owner.annexure)}`}>
                              {owner.annexure}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="sap-td-role">
                        <span className="sap-role">{owner.designation || '-'}</span>
                      </td>
                      <td className="sap-td-status">
                        <span className={`sap-status-badge ${getStatusClass(owner.status)}`}>
                          {owner.status || 'Unknown'}
                        </span>
                      </td>
                      <td className="sap-td-details">
                        <div className="sap-details-container">
                          <div className="sap-details-content" title={formatAssetDetails(owner)}>
                            {formatAssetDetails(owner)}
                          </div>
                          <button 
                            className="sap-details-action"
                            onClick={() => console.log('View details', owner)}
                            title="View full details"
                          >
                            →
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Table Footer */}
            <div className="sap-table-footer">
              <div className="sap-footer-info">
                <span className="sap-footer-text">
                  Showing <strong>{owners.length}</strong> of {owners.length} record{owners.length !== 1 ? 's' : ''}
                </span>
              </div>
              <div className="sap-footer-pagination">
                <button className="sap-pagination-button" disabled>
                  ← Previous
                </button>
                <span className="sap-pagination-info">Page 1 of 1</span>
                <button className="sap-pagination-button" disabled>
                  Next →
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default OwnersTable;