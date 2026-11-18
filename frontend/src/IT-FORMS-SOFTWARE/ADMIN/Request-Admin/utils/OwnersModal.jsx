import React from "react";
import "./OwnersModal.css";
import { formatAssetDetails } from "./utils";

const OwnersModal = ({ show, onClose, owners, title }) => {
  if (!show) return null;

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

  // Function to extract asset types
  const getAssetTypes = (assetRequest) => {
    if (!assetRequest) return "N/A";
    
    const assets = Object.keys(assetRequest)
      .filter(key => assetRequest[key] && key !== "otherText")
      .map(key => key.charAt(0).toUpperCase() + key.slice(1));
    
    if (assetRequest.otherText) {
      assets.push(assetRequest.otherText);
    }
    
    return assets.length > 0 ? assets.join(", ") : "No specific assets";
  };

  // Handle export functionality
  const handleExportCSV = () => {
    if (owners.length === 0) return;

    const headers = [
      "Employee Name",
      "Employee ID",
      "Department",
      "Designation",
      "Asset Type",
      "Annexure",
      "Status",
      "Details"
    ];

    const csvData = owners.map((owner) => [
      `${owner.firstName} ${owner.lastName}`,
      owner.employeeId,
      owner.department,
      owner.designation,
      getAssetTypes(owner.assetRequest),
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
    link.setAttribute("download", `${title.replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="sap-modal-overlay" onClick={onClose}>
      <div
        className="sap-modal sap-owners-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="sap-modal-header">
          <div className="sap-modal-header-content">
            <div className="sap-modal-title-container">
              <div className="sap-modal-title-icon">
                📋
              </div>
              <div>
                <h2 className="sap-modal-title">{title}</h2>
                <p className="sap-modal-subtitle">
                  {owners.length} record{owners.length !== 1 ? 's' : ''} found
                </p>
              </div>
            </div>
          </div>
          <button 
            className="sap-modal-close"
            onClick={onClose}
            aria-label="Close modal"
          >
            ✕
          </button>
        </div>

        {/* Modal Content */}
        <div className="sap-modal-content">
          {owners.length > 0 ? (
            <div className="sap-table-container">
              <div className="sap-table-scroll">
                <table className="sap-table">
                  <thead>
                    <tr>
                      <th className="sap-th-employee">
                        <div className="sap-th-content">
                          <span className="sap-th-icon">👤</span>
                          Employee
                        </div>
                      </th>
                      <th className="sap-th-dept">
                        <div className="sap-th-content">
                          <span className="sap-th-icon">🏢</span>
                          Department
                        </div>
                      </th>
                      <th className="sap-th-asset">
                        <div className="sap-th-content">
                          <span className="sap-th-icon">💻</span>
                          Asset Type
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
                          <span className="sap-th-icon">🔍</span>
                          Details
                        </div>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {owners.map((owner, idx) => (
                      <tr key={`${owner.employeeId}-${idx}`} className="sap-table-row">
                        <td className="sap-td-employee">
                          <div className="sap-employee-info">
                            <div className="sap-employee-avatar">
                              {getUserInitials(owner.firstName, owner.lastName)}
                            </div>
                            <div className="sap-employee-details">
                              <div className="sap-employee-name">
                                {owner.firstName} {owner.lastName}
                              </div>
                              <div className="sap-employee-meta">
                                <span className="sap-employee-id">ID: {owner.employeeId}</span>
                                <span className="sap-employee-divider">•</span>
                                <span className="sap-employee-designation">{owner.designation}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="sap-td-dept">
                          <div className="sap-dept-container">
                            <span className="sap-dept-name">{owner.department || "N/A"}</span>
                            {owner.department && (
                              <div className="sap-dept-badge">
                                {owner.department.substring(0, 3).toUpperCase()}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="sap-td-asset">
                          <div className="sap-asset-container">
                            <span className="sap-asset-types">
                              {getAssetTypes(owner.assetRequest)}
                            </span>
                            {owner.annexure && (
                              <span className={`sap-asset-annexure ${owner.annexure === 'Annexure-1' ? 'sap-annexure-1' : 'sap-annexure-2'}`}>
                                {owner.annexure}
                              </span>
                            )}
                          </div>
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
            </div>
          ) : (
            <div className="sap-empty-state">
              <div className="sap-empty-state-icon">📭</div>
              <h3 className="sap-empty-state-title">No Records Found</h3>
              <p className="sap-empty-state-message">
                There are no records matching your criteria.
              </p>
              <button 
                className="sap-button sap-button-primary"
                onClick={onClose}
              >
                Close Modal
              </button>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="sap-modal-footer">
          <div className="sap-footer-info">
            <span className="sap-footer-text">
              Showing <strong>{owners.length}</strong> of {owners.length} record{owners.length !== 1 ? 's' : ''}
            </span>
          </div>
          <div className="sap-footer-actions">
            <button 
              className="sap-button sap-button-secondary"
              onClick={handleExportCSV}
              disabled={owners.length === 0}
            >
              <span className="sap-button-icon">📥</span>
              Export to CSV
            </button>
            <button 
              className="sap-button sap-button-primary"
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default OwnersModal;