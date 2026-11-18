// Filename: src/pages/ITRequests/ITRequestDetails.jsx
// ManageEngine Style - Clean Enterprise Design
import React, { useState, useEffect, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Chip } from "@mui/material";
import { jwtDecode } from "jwt-decode";
import StatusDialog from "../components/StatusDialog";
import "./ITRequestDetails.css";

// ==================== CONSTANTS & CONFIG ====================

// SVG Icons Collection
const Icons = {
  ArrowBack: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M20 11H7.83L13.42 5.41L12 4L4 12L12 20L13.41 18.59L7.83 13H20V11Z" />
    </svg>
  ),
  Edit: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M3 17.25V21H6.75L17.81 9.94L14.06 6.19L3 17.25ZM20.71 7.04C21.1 6.65 21.1 6.02 20.71 5.63L18.37 3.29C17.98 2.9 17.35 2.9 16.96 3.29L15.13 5.12L18.88 8.87L20.71 7.04Z" />
    </svg>
  ),
  History: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M13 3C8.03 3 4 7.03 4 12H1L4.89 15.89L4.96 16.03L9 12H6C6 8.13 9.13 5 13 5C16.87 5 20 8.13 20 12C20 15.87 16.87 19 13 19C11.07 19 9.32 18.21 8.06 16.94L6.64 18.36C8.27 19.99 10.51 21 13 21C17.97 21 22 16.97 22 12C22 7.03 17.97 3 13 3ZM12 8V13L16.28 15.54L17 14.33L13.5 12.25V8H12Z" />
    </svg>
  ),
  Timeline: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M23 8C23 9.1 22.1 10 21 10C20.82 10 20.65 9.98 20.49 9.93L16.93 13.48C16.98 13.64 17 13.82 17 14C17 15.1 16.1 16 15 16C13.9 16 13 15.1 13 14C13 13.82 13.02 13.64 13.07 13.48L9.52 9.93C9.36 9.98 9.18 10 9 10C8.82 10 8.64 9.98 8.48 9.93L4.93 13.48C4.98 13.64 5 13.82 5 14C5 15.1 4.1 16 3 16C1.9 16 1 15.1 1 14C1 12.9 1.9 12 3 12C3.18 12 3.36 12.02 3.52 12.07L7.07 8.52C7.02 8.36 7 8.18 7 8C7 6.9 7.9 6 9 6C10.1 6 11 6.9 11 8C11 8.18 10.98 8.36 10.93 8.52L14.48 12.07C14.64 12.02 14.82 12 15 12C15.18 12 15.36 12.02 15.52 12.07L19.07 8.52C19.02 8.36 19 8.18 19 8C19 6.9 19.9 6 21 6C22.1 6 23 6.9 23 8Z" />
    </svg>
  ),
  Assignment: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M19 3H14.82C14.4 1.84 13.3 1 12 1C10.7 1 9.6 1.84 9.18 3H5C3.9 3 3 3.9 3 5V19C3 20.1 3.9 21 5 21H19C20.1 21 21 20.1 21 19V5C21 3.9 20.1 3 19 3ZM12 3C12.55 3 13 3.45 13 4C13 4.55 12.55 5 12 5C11.45 5 11 4.55 11 4C11 3.45 11.45 3 12 3ZM17 17H7V15H17V17ZM17 13H7V11H17V13ZM17 9H7V7H17V9Z" />
    </svg>
  ),
  Person: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 12C14.21 12 16 10.21 16 8C16 5.79 14.21 4 12 4C9.79 4 8 5.79 8 8C8 10.21 9.79 12 12 12ZM12 14C9.33 14 4 15.34 4 18V20H20V18C20 15.34 14.67 14 12 14Z" />
    </svg>
  ),
  Computer: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M20 18C21.1 18 22 17.1 22 16V4C22 2.9 21.1 2 20 2H4C2.9 2 2 2.9 2 4V16C2 17.1 2.9 18 4 18H0V20H24V18H20ZM4 4H20V15H4V4Z" />
    </svg>
  ),
  CheckCircle: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM10 17L5 12L6.41 10.59L10 14.17L17.59 6.58L19 8L10 17Z" />
    </svg>
  ),
  Cancel: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.47 2 2 6.47 2 12C2 17.53 6.47 22 12 22C17.53 22 22 17.53 22 12C22 6.47 17.53 2 12 2ZM17 15.59L15.59 17L12 13.41L8.41 17L7 15.59L10.59 12L7 8.41L8.41 7L12 10.59L15.59 7L17 8.41L13.41 12L17 15.59Z" />
    </svg>
  ),
  Pending: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.5 2 2 6.5 2 12C2 17.5 6.5 22 12 22C17.5 22 22 17.5 22 12C22 6.5 17.5 2 12 2ZM12 20C7.59 20 4 16.41 4 12C4 7.59 7.59 4 12 4C16.41 4 20 7.59 20 12C20 16.41 16.41 20 12 20ZM12.5 7H11V13L16.2 16.2L17 14.9L12.5 12.2V7Z" />
    </svg>
  ),
  Schedule: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M11.99 2C6.47 2 2 6.48 2 12C2 17.52 6.47 22 11.99 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 11.99 2ZM12 20C7.58 20 4 16.42 4 12C4 7.58 7.58 4 12 4C16.42 4 20 7.58 20 12C20 16.42 16.42 20 12 20ZM12.5 7H11V13L16.25 16.15L17 14.92L12.5 12.25V7Z" />
    </svg>
  ),
  Error: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM13 17H11V15H13V17ZM13 13H11V7H13V13Z" />
    </svg>
  ),
  ThumbUp: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M1 21H5V9H1V21ZM23 10C23 8.9 22.1 8 21 8H14.69L15.64 3.43L15.67 3.11C15.67 2.7 15.5 2.32 15.23 2.05L14.17 1L7.59 7.59C7.22 7.95 7 8.45 7 9V19C7 20.1 7.9 21 9 21H18C18.83 21 19.54 20.5 19.84 19.78L22.86 13.73C22.95 13.5 23 13.26 23 13V10Z" />
    </svg>
  ),
  ThumbDown: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M23 3H19V15H23V3ZM16 3H5C4.17 3 3.46 3.5 3.16 4.22L0.14 10.27C0.05 10.5 0 10.74 0 11V14C0 15.1 0.9 16 2 16H8.31L7.36 20.57L7.33 20.89C7.33 21.3 7.5 21.68 7.77 21.95L8.83 23L15.41 16.41C15.78 16.05 16 15.55 16 15V5C16 3.9 15.1 3 16 3Z" />
    </svg>
  ),
  Comment: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M21 6H20V4C20 2.9 19.1 2 18 2H4C2.9 2 2 2.9 2 4V16C2 17.1 2.9 18 4 18H18L22 22V8C22 6.9 21.1 6 21 6Z" />
    </svg>
  ),
  Email: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M20 4H4C2.9 4 2 4.9 2 6V18C2 19.1 2.9 20 4 20H20C21.1 20 22 19.1 22 18V6C22 4.9 21.1 4 20 4ZM20 8L12 13L4 8V6L12 11L20 6V8Z" />
    </svg>
  ),
  SwapHoriz: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M6.99 11L3 15L6.99 19V16H14V14H6.99V11ZM21 9L17.01 5V8H10V10H17.01V13L21 9Z" />
    </svg>
  ),
  Delete: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M6 19C6 20.1 6.9 21 8 21H16C17.1 21 18 20.1 18 19V7H6V19ZM19 4H15.5L14.5 3H9.5L8.5 4H5V6H19V4Z" />
    </svg>
  ),
  Close: () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
      <path d="M19 6.41L17.59 5L12 10.59L6.41 5L5 6.41L10.59 12L5 17.59L6.41 19L12 13.41L17.59 19L19 17.59L13.41 12L19 6.41Z" />
    </svg>
  ),
};

// Status mapping configuration
const STATUS_CONFIG = {
  pending_hod: { 
    label: "Pending HOD Approval", 
    icon: "Schedule", 
    className: "med-status-pending" 
  },
  hod_approved: { 
    label: "Approved by HOD", 
    icon: "CheckCircle", 
    className: "med-status-approved" 
  },
  hod_rejected: { 
    label: "Rejected by HOD", 
    icon: "Cancel", 
    className: "med-status-rejected" 
  },
  hod_modified: { 
    label: "Modified by HOD", 
    icon: "Error", 
    className: "med-status-pending" 
  },
  it_pending: { 
    label: "HOD Approved", 
    icon: "CheckCircle", 
    className: "med-status-approved" 
  },
  it_processing: { 
    label: "IT Processing", 
    icon: "Pending", 
    className: "med-status-processing" 
  },
  it_completed: { 
    label: "Completed by IT", 
    icon: "CheckCircle", 
    className: "med-status-completed" 
  },
  completed: { 
    label: "Completed", 
    icon: "CheckCircle", 
    className: "med-status-completed" 
  },
  it_rejected: { 
    label: "Rejected by IT", 
    icon: "Cancel", 
    className: "med-status-rejected" 
  },
  it_modified: { 
    label: "Modified by IT", 
    icon: "Error", 
    className: "med-status-pending" 
  },
  cancelled: { 
    label: "Cancelled", 
    icon: "Cancel", 
    className: "med-status-rejected" 
  },
  declined: { 
    label: "Declined", 
    icon: "Cancel", 
    className: "med-status-rejected" 
  },
  on_hold: { 
    label: "On Hold", 
    icon: "Pending", 
    className: "med-status-pending" 
  },
};

// Request type configuration
const TYPE_CONFIG = {
  new: { 
    label: "New Asset", 
    icon: "Computer", 
    className: "med-type-new" 
  },
  replacement: { 
    label: "Replacement", 
    icon: "SwapHoriz", 
    className: "med-type-replacement" 
  },
  assetDeactivation: { 
    label: "Asset Deactivation", 
    icon: "Delete", 
    className: "med-type-deactivation" 
  },
  emailDeactivation: { 
    label: "Email Deactivation", 
    icon: "Email", 
    className: "med-type-email" 
  },
  transfer: { 
    label: "Transfer", 
    icon: "SwapHoriz", 
    className: "med-type-transfer" 
  },
};

// API Base URL
const API_BASE = "https://01-30225:1010";

// ==================== UTILITY FUNCTIONS ====================

const getStoredValue = (key) => sessionStorage.getItem(key) || localStorage.getItem(key);

const formatValue = (value) => {
  if (value === 0) return "0";
  if (value == null || value === "") return "N/A";
  return String(value);
};

const formatDate = (value, includeTime = true) => {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  
  const options = {
    day: "2-digit",
    month: "short",
    year: "numeric",
    ...(includeTime && { hour: "2-digit", minute: "2-digit" }),
  };
  
  return date.toLocaleDateString("en-GB", options);
};

const isStatusCompleted = (status) => ["completed", "it_completed"].includes(status);
const isStatusClosed = (status) => ["declined", "cancelled", "hod_rejected", "it_rejected"].includes(status);

// ==================== CUSTOM HOOKS ====================

const useUserInfo = () => {
  const [roles, setRoles] = useState([]);
  const [employees, setEmployees] = useState(null);

  useEffect(() => {
    const token = sessionStorage.getItem("token");
    const storedRoles = sessionStorage.getItem("roles");

    if (storedRoles) {
      try {
        const parsed = JSON.parse(storedRoles);
        setRoles(Array.isArray(parsed) ? parsed : [parsed]);
      } catch {
        setRoles([storedRoles]);
      }
    }

    if (token) {
      try {
        const decoded = jwtDecode(token);
        setEmployees(decoded);
      } catch (err) {
        console.error("Invalid token:", err);
      }
    }
  }, []);

  const currentUser = {
    employeeId: getStoredValue("employeeId"),
    name: getStoredValue("userName"),
    role: getStoredValue("userRole") || getStoredValue("role") || "employee",
  };

  const normalizedRoles = (roles?.length ? roles : [currentUser.role])
    .filter(Boolean)
    .map((role) => String(role).toLowerCase().trim());

  const hasRole = (pattern) => normalizedRoles.some((role) => pattern.test(role));

  return {
    currentUser,
    roles: normalizedRoles,
    isAdmin: hasRole(/^admin$|^it\s*admin$/),
    isHod: hasRole(/head|hod/),
    isIt: hasRole(/\bit\b|it\s*admin|it\s*team|it\s*&\s*sap/),
  };
};

const useRequestData = (requestId) => {
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [statusDialog, setStatusDialog] = useState({
    open: false,
    title: "",
    message: "",
    severity: "success",
  });
  const [error, setError] = useState(null);

  const fetchRequestDetails = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `${API_BASE}/api/simplified-it-request/${requestId}`,
        {
          headers: { Authorization: `Bearer ${getStoredValue("token")}` },
        }
      );

      if (!response.ok) {
        throw new Error("Failed to fetch request details");
      }

      const data = await response.json();
      setRequest(data.data || data);
    } catch (err) {
      setError(err.message);
      console.error("Error fetching request details:", err);
    } finally {
      setLoading(false);
    }
  }, [requestId]);

  useEffect(() => {
    if (requestId) {
      fetchRequestDetails();
    }
  }, [requestId, fetchRequestDetails]);

  return { request, loading, error, statusDialog, setStatusDialog, refetch: fetchRequestDetails };
};

// ==================== SUB-COMPONENTS ====================

// Icon Component
const Icon = ({ name, size = 24 }) => {
  const IconComponent = Icons[name];
  return IconComponent ? <IconComponent /> : null;
};

// Loading Component
const LoadingSpinner = () => (
  <div className="med-loading-container">
    <div className="med-loading-spinner"></div>
  </div>
);

// Error Component
const ErrorDisplay = ({ error, onBack, isEmbedded }) => (
  <div className="med-error-container">
    <div className="med-error-alert">
      <span className="med-error-icon">⚠️</span>
      <span className="med-error-message">{error || "Request not found"}</span>
      <button className="med-error-btn" onClick={onBack}>
        {isEmbedded ? "Close" : "Go Back"}
      </button>
    </div>
  </div>
);

// Header Component
const RequestHeader = ({ request, isEmbedded, onBack }) => {
  const statusConfig = STATUS_CONFIG[request.currentStatus || request.status] || STATUS_CONFIG.pending_hod;
  const typeConfig = TYPE_CONFIG[request.assetRequestType] || { 
    label: request.assetRequestType, 
    icon: "Assignment", 
    className: "med-type-new" 
  };

  return (
    <>
      {!isEmbedded && (
        <div className="med-breadcrumbs">
          <ul className="med-breadcrumb-list">
            <li>
              <button className="med-breadcrumb-back" onClick={onBack}>
                <Icon name="ArrowBack" />
              </button>
            </li>
            <li><span className="med-breadcrumb-separator">/</span></li>
            <li><span className="med-breadcrumb-current">{request.requestId}</span></li>
          </ul>
        </div>
      )}

      <div className="med-details-header">
        <div className="med-details-title-section">
          <div>
            <h1 className="med-details-title">
              Request ID :- {request.requestNumber || request.requestId}
            </h1>
            <div className="med-details-badges">
              <span className={`med-status-badge ${statusConfig.className}`}>
                <span className="med-status-dot"></span>
                <Icon name={statusConfig.icon} size={16} />
                {statusConfig.label}
              </span>
              <span className={`med-type-badge ${typeConfig.className}`}>
                <Icon name={typeConfig.icon} size={16} />
                {typeConfig.label}
              </span>
              {request.priority === "high" && (
                <span className="med-priority-badge med-priority-high">High Priority</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

// Info Card Wrapper
const InfoCard = ({ title, icon, avatarClass, children }) => (
  <div className="med-info-card">
    <div className="med-info-card-header">
      <div className={`med-info-card-avatar ${avatarClass}`}>
        <Icon name={icon} size={20} color="#fff" />
      </div>
      <h3 className="med-info-card-title">{title}</h3>
    </div>
    <div className="med-info-card-body">
      {children}
    </div>
  </div>
);

// Info Grid Item
const InfoItem = ({ label, value, fullWidth = false }) => (
  <div className={`med-info-item ${fullWidth ? 'med-info-item-full' : ''}`}>
    <div className="med-info-label">{label}</div>
    <div className="med-info-value">{formatValue(value)}</div>
  </div>
);

// Requester Info Card
const RequesterInfoCard = ({ request }) => (
  <InfoCard title="For Requester" icon="Person" avatarClass="med-avatar-primary">
    <div className="med-info-grid">
      <InfoItem label="Name" value={`${request.firstName} ${request.lastName}`} />
      <InfoItem label="Employee ID" value={request.employeeId} />
      <InfoItem label="Department" value={request.department} />
      <InfoItem label="Designation" value={request.designation} />
    </div>
  </InfoCard>
);

// Requested By Card
const RequestedByCard = ({ request }) => (
  <InfoCard title="Request By" icon="Person" avatarClass="med-avatar-primary">
    <div className="med-info-grid">
      <InfoItem label="Name" value={request.requesterName} />
      <InfoItem label="Employee ID" value={request.requesterEmpId} />
      <InfoItem label="Email ID" value={request.requesterEmail} />
    </div>
  </InfoCard>
);

// Email Deactivation Card
const EmailDeactivationCard = ({ request }) => (
  <InfoCard title="Email Deactivation Details" icon="Email" avatarClass="med-avatar-info">
    <div className="med-info-grid">
      <InfoItem label="User Name" value={request.emailDeactivationDetails?.userName} />
      <InfoItem label="Employee Code" value={request.emailDeactivationDetails?.employeeCode} />
      <InfoItem label="Email ID" value={request.emailDeactivationDetails?.emailId} />
      <InfoItem label="Remark" value={request.emailDeactivationDetails?.remark} fullWidth />
    </div>
  </InfoCard>
);

// Asset Details Renderer
const AssetDetailsRenderer = ({ asset, requestType }) => {
  if (requestType === "replacement") {
    return (
      <div style={{ fontSize: '12px', color: '#5f6368', marginTop: '4px' }}>
        <div><strong>Reason:</strong> {formatValue(asset.description)}</div>
        <div><strong>Old Asset ID:</strong> {formatValue(asset.oldAssetId)}</div>
      </div>
    );
  }

  if (requestType === "new") {
    const specs = asset.specifications || {};
    const pendriveDetails = asset.pendriveDetails || {};
    const isPendrive = asset.assetType === "pendrive" || 
                       String(asset.assetName || "").toLowerCase() === "pendrive" || 
                       Boolean(pendriveDetails?.allocationType);
    const hasSpecs = Boolean(specs.brand || specs.model || specs.configuration || specs.additionalSpecs);

    return (
      <div style={{ fontSize: '12px', color: '#5f6368', marginTop: '4px' }}>
        <div><strong>Details:</strong> {formatValue(asset.description || "New asset")}</div>
        <div><strong>Quantity:</strong> {formatValue(asset.quantity)}</div>
        {isPendrive && (
          <>
            <div><strong>Allocation Type:</strong> {formatValue(pendriveDetails.allocationType)}</div>
            {pendriveDetails.allocationType === "temporary" && (
              <>
                <div><strong>Receive Date:</strong> {formatDate(pendriveDetails.startDate)}</div>
                <div><strong>Return Date:</strong> {formatDate(pendriveDetails.endDate || pendriveDetails.returnDate)}</div>
              </>
            )}
          </>
        )}
        {hasSpecs && (
          <>
            {specs.brand && <div><strong>Brand:</strong> {specs.brand}</div>}
            {specs.model && <div><strong>Model:</strong> {specs.model}</div>}
            {specs.configuration && <div><strong>Configuration:</strong> {specs.configuration}</div>}
            {specs.additionalSpecs && <div><strong>Additional Specs:</strong> {specs.additionalSpecs}</div>}
          </>
        )}
      </div>
    );
  }

  if (requestType === "assetDeactivation") {
    const details = asset.deactivationDetails || {};
    return (
      <div style={{ fontSize: '12px', color: '#5f6368', marginTop: '4px' }}>
        <div><strong>Asset ID:</strong> {formatValue(details.assetId)}</div>
        <div><strong>User Name:</strong> {formatValue(details.userName)}</div>
        <div><strong>Employee Code:</strong> {formatValue(details.employeeCode)}</div>
        <div><strong>Remark:</strong> {formatValue(details.remark)}</div>
      </div>
    );
  }

  if (requestType === "transfer") {
    const details = asset.transferDetails || {};
    const fromUser = details.fromUser || {};
    const toUser = details.toUser || {};
    return (
      <div style={{ fontSize: '12px', color: '#5f6368', marginTop: '4px' }}>
        <div><strong>Asset ID:</strong> {formatValue(details.assetId)}</div>
        <div style={{ marginTop: '4px' }}><strong>Current User</strong></div>
        <div><strong>Name:</strong> {formatValue(fromUser.name)}</div>
        <div><strong>Employee Code:</strong> {formatValue(fromUser.employeeCode)}</div>
        {fromUser.emailId && <div><strong>Email ID:</strong> {fromUser.emailId}</div>}
        {fromUser.userId && <div><strong>User ID:</strong> {fromUser.userId}</div>}
        <div style={{ marginTop: '4px' }}><strong>New User</strong></div>
        <div><strong>Name:</strong> {formatValue(toUser.name)}</div>
        <div><strong>Employee Code:</strong> {formatValue(toUser.employeeCode)}</div>
        <div><strong>Remark:</strong> {formatValue(details.remark)}</div>
      </div>
    );
  }

  return null;
};

// Assets Table Component
const AssetsTable = ({ request }) => {
  const typeConfig = TYPE_CONFIG[request.assetRequestType] || { 
    label: request.assetRequestType, 
    icon: "Assignment", 
    className: "med-type-new" 
  };

  return (
    <InfoCard title="Assets Requested" icon="Computer" avatarClass="med-avatar-success">
      <div className="med-table-wrapper">
        <table className="med-table">
          <thead>
            <tr>
              <th>Asset Name</th>
              <th>Asset Request Type</th>
              <th>Status</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {request.selectedAssets?.map((asset, index) => {
              const assetStatusClass = asset.status === 'completed' ? 'med-status-completed' : 'med-status-pending';
              return (
                <tr key={index}>
                  <td style={{ fontWeight: 500 }}>{asset.assetName}</td>
                  <td>
                    <Chip
                      label={typeConfig.label}
                      size="small"
                      icon={<Icon name={typeConfig.icon} size={16} />}
                      sx={{
                        bgcolor: typeConfig.className === 'med-type-new' ? '#e8f0fe' :
                                 typeConfig.className === 'med-type-replacement' ? '#fef7e0' :
                                 typeConfig.className === 'med-type-deactivation' ? '#fce8e6' :
                                 typeConfig.className === 'med-type-email' ? '#f3e8fd' : '#e6f4ea',
                        color: typeConfig.className === 'med-type-new' ? '#1a73e8' :
                               typeConfig.className === 'med-type-replacement' ? '#e37400' :
                               typeConfig.className === 'med-type-deactivation' ? '#d93025' :
                               typeConfig.className === 'med-type-email' ? '#7b1fa2' : '#0d904f',
                        fontWeight: 500,
                        fontSize: "0.75rem",
                        height: 24,
                        "& .MuiChip-icon": { color: "inherit" },
                      }}
                    />
                  </td>
                  <td>
                    <span className={`med-table-status ${assetStatusClass}`}>
                      {asset.status || 'pending'}
                    </span>
                  </td>
                  <td>
                    {asset.businessImpact && (
                      <div className="med-tooltip-wrapper" style={{ marginRight: 8, marginBottom: 4 }}>
                        <button className="med-tooltip-trigger">
                          <Icon name="Comment" size={18} />
                        </button>
                        <div className="med-tooltip-content">{asset.businessImpact}</div>
                      </div>
                    )}
                    <AssetDetailsRenderer asset={asset} requestType={request.assetRequestType} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </InfoCard>
  );
};

// Justification Card
const JustificationCard = ({ justification }) => (
  <InfoCard title="Justification" icon="Comment" avatarClass="med-avatar-info">
    <p className="med-justification-text">{justification}</p>
  </InfoCard>
);

// Status Card
const StatusCard = ({ request }) => (
  <InfoCard title="Request Status" icon="Schedule" avatarClass="med-avatar-warning">
    <div style={{ marginBottom: '12px' }}>
      <div className="med-info-label">Current Stage</div>
      <h4 className="med-current-stage">{request.currentStage || "N/A"}</h4>
    </div>
    <InfoItem label="Submitted On" value={formatDate(request.submittedAt)} />
    {request.completedAt && (
      <InfoItem label="Completed On" value={formatDate(request.completedAt)} />
    )}
  </InfoCard>
);

// Person Details Card (HOD/IT)
const PersonDetailsCard = ({ title, icon, person, avatarClass }) => {
  if (!person || Object.keys(person).length === 0) return null;

  return (
    <InfoCard title={title} icon={icon} avatarClass={avatarClass}>
      <div className="med-info-grid">
        {person.name && <InfoItem label="Name" value={person.name} />}
        {person.comments && <InfoItem label="Comments" value={person.comments} fullWidth />}
        {person.actionAt && <InfoItem label="Action Date" value={formatDate(person.actionAt)} />}
        {person.completionNotes && <InfoItem label="Completion Notes" value={person.completionNotes} fullWidth />}
      </div>
    </InfoCard>
  );
};

// Action Buttons
const ActionButtons = ({ canHodAct, canItComplete, onAction }) => (
  <div className="med-action-section">
    {canHodAct && (
      <>
        <button className="med-action-btn med-action-approve" onClick={() => onAction("approve")}>
          <Icon name="ThumbUp" size={20} />
          Approve Request
        </button>
        <button className="med-action-btn med-action-reject" onClick={() => onAction("reject")}>
          <Icon name="ThumbDown" size={20} />
          Reject Request
        </button>
      </>
    )}
    {canItComplete && (
      <button className="med-action-btn med-action-complete" onClick={() => onAction("complete")}>
        <Icon name="CheckCircle" size={20} />
        Complete Request
      </button>
    )}
  </div>
);

// Timeline Component
const RequestTimeline = ({ request }) => {
  const status = request.currentStatus || request.status;
  
  const getStepStatus = (stepName) => {
    switch(stepName) {
      case 'submitted':
        return { status: 'completed', className: 'med-icon-completed med-step-completed' };
      case 'hod':
        if (status === 'hod_rejected') return { status: 'rejected', className: 'med-icon-rejected med-step-rejected' };
        if (['hod_approved', 'it_pending', 'it_processing', 'it_completed', 'completed'].includes(status)) 
          return { status: 'completed', className: 'med-icon-completed med-step-completed' };
        if (status === 'pending_hod') return { status: 'in_progress', className: 'med-icon-progress' };
        return { status: 'pending', className: 'med-icon-pending' };
      case 'it':
        if (status === 'it_rejected') return { status: 'rejected', className: 'med-icon-rejected med-step-rejected' };
        if (['it_completed', 'completed'].includes(status)) 
          return { status: 'completed', className: 'med-icon-completed med-step-completed' };
        if (status === 'it_processing') return { status: 'in_progress', className: 'med-icon-progress' };
        return { status: 'pending', className: 'med-icon-pending' };
      case 'completed':
        if (['it_completed', 'completed'].includes(status)) 
          return { status: 'completed', className: 'med-icon-completed med-step-completed' };
        return { status: 'pending', className: 'med-icon-pending' };
      default:
        return { status: 'pending', className: 'med-icon-pending' };
    }
  };

  const steps = [
    {
      label: "Request Submitted",
      date: request.submittedAt,
      icon: "Assignment",
      description: `Submitted by ${request.firstName || ''} ${request.lastName || ''}`.trim(),
      ...getStepStatus('submitted'),
    },
    {
      label: "HOD Approval",
      date: request.hodActionAt || request.hodDetails?.actionAt,
      icon: "Person",
      description: request.hodDetails?.comments || "Awaiting HOD review",
      ...getStepStatus('hod'),
    },
    {
      label: "IT Processing",
      date: request.itActionAt || request.itDetails?.actionAt,
      icon: "Computer",
      description: request.itDetails?.comments || "Pending IT action",
      ...getStepStatus('it'),
    },
    {
      label: "Request Completed",
      date: request.completedAt || request.closedAt,
      icon: "CheckCircle",
      description: request.itDetails?.completionNotes || "Process completed",
      ...getStepStatus('completed'),
    },
  ];

  return (
    <div className="med-timeline">
      {steps.map((step, index) => (
        <div key={index} className={`med-timeline-step ${step.className || ''}`}>
          <div className="med-timeline-icon-col">
            <div className={`med-timeline-icon ${step.className || ''}`}>
              <Icon name={step.icon} size={18} />
            </div>
            {index < steps.length - 1 && <div className="med-timeline-connector"></div>}
          </div>
          <div className="med-timeline-content">
            <div className="med-timeline-header">
              <h4 className="med-timeline-label">{step.label}</h4>
              {step.status === "rejected" && (
                <span className="med-timeline-rejected-badge">Rejected</span>
              )}
            </div>
            <div className="med-timeline-date">
              {step.date ? formatDate(step.date) : "Pending"}
            </div>
            <div className="med-timeline-description">{step.description}</div>
          </div>
        </div>
      ))}
    </div>
  );
};

// Audit Trail Component
const AuditTrail = ({ request }) => {
  const history = request.approvalHistory || [];

  if (history.length === 0) {
    return (
      <div className="med-empty-state">
        <div className="med-empty-icon"><Icon name="History" size={48} /></div>
        <p className="med-empty-text">No audit trail available</p>
      </div>
    );
  }

  const getAuditIconClass = (action) => {
    const actionLower = action?.toLowerCase();
    if (actionLower === 'approved') return 'med-action-approved';
    if (actionLower === 'rejected') return 'med-action-rejected';
    if (actionLower === 'modified') return 'med-action-modified';
    if (actionLower === 'submitted') return 'med-action-submitted';
    return 'med-action-default';
  };

  const getAuditIcon = (action) => {
    const actionLower = action?.toLowerCase();
    if (actionLower === 'approved') return 'ThumbUp';
    if (actionLower === 'rejected') return 'ThumbDown';
    if (actionLower === 'modified') return 'Edit';
    if (actionLower === 'submitted') return 'Assignment';
    return 'History';
  };

  return (
    <div className="med-audit-list">
      {history.map((item, index) => (
        <div key={index} className="med-audit-item">
          <div className={`med-audit-icon ${getAuditIconClass(item.action)}`}>
            <Icon name={getAuditIcon(item.action)} size={16} />
          </div>
          <div className="med-audit-content">
            <div className="med-audit-header">
              <span className="med-audit-action">{item.action}</span>
              <span className="med-audit-stage">{item.stage || "System"}</span>
            </div>
            <div className="med-audit-date">
              {item.date ? formatDate(item.date) : "Date not available"}
            </div>
            <div className="med-audit-actor">
              By: {item.approverName || "System"} {item.approverRole ? `(${item.approverRole})` : ""}
            </div>
            {item.remarks && (
              <div className="med-audit-remarks">
                "{item.remarks}"
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};

// Action Dialog Component
const ActionDialog = ({ open, type, onClose, onSubmit, processing, request }) => {
  const [comment, setComment] = useState("");
  const [reason, setReason] = useState("");

  const handleSubmit = () => {
    onSubmit(type, comment, reason);
  };

  if (!open) return null;

  const dialogConfig = {
    approve: { title: "Approve Request", requireComment: false },
    reject: { title: "Reject Request", requireComment: true, showReason: true },
    modify: { title: "Request Modification", requireComment: true },
    complete: { title: "Complete Request", requireComment: false },
  };

  const config = dialogConfig[type] || { title: "Action", requireComment: false };

  return (
    <div className="med-dialog-overlay" onClick={onClose}>
      <div className="med-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="med-dialog-header">
          <h3 className="med-dialog-title">{config.title}</h3>
          <button className="med-dialog-close" onClick={onClose}>
            <Icon name="Close" size={20} />
          </button>
        </div>
        <div className="med-dialog-body">
          <div className="med-dialog-request-info">
            <p><strong>Request:</strong> {request?.requestNumber || request?.requestId}</p>
            <p><strong>Employee:</strong> {request?.firstName} {request?.lastName}</p>
            <p><strong>Type:</strong> {TYPE_CONFIG[request?.assetRequestType]?.label || request?.assetRequestType}</p>
          </div>

          <div className="med-dialog-field">
            <label className="med-dialog-label">
              {type === "reject" ? "Rejection Reason *" : 
               type === "modify" ? "Modification Comments *" : 
               type === "complete" ? "Completion Notes" : "Comments"}
            </label>
            <textarea
              className="med-dialog-textarea"
              rows="4"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              required={config.requireComment}
              placeholder={type === "reject" ? "Please provide a reason for rejection..." : 
                          type === "complete" ? "Add completion notes..." : "Add your comments..."}
            ></textarea>
          </div>

          {config.showReason && (
            <div className="med-dialog-field">
              <label className="med-dialog-label">Rejection Category</label>
              <select 
                className="med-dialog-textarea" 
                style={{ minHeight: 'auto', height: '40px' }}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              >
                <option value="">Select category</option>
                <option value="insufficient_info">Insufficient Information</option>
                <option value="budget">Budget Constraints</option>
                <option value="policy">Policy Violation</option>
                <option value="duplicate">Duplicate Request</option>
                <option value="other">Other</option>
              </select>
            </div>
          )}
        </div>
        <div className="med-dialog-footer">
          <button className="med-dialog-btn med-dialog-btn-cancel" onClick={onClose}>
            Cancel
          </button>
          <button
            className={`med-dialog-btn med-dialog-btn-${type}`}
            onClick={handleSubmit}
            disabled={processing || (config.requireComment && !comment && !reason)}
          >
            {processing ? "Processing..." : 
             type === "approve" ? "Approve" : 
             type === "reject" ? "Reject" : 
             type === "modify" ? "Submit Modification" : 
             type === "complete" ? "Complete" : "Submit"}
          </button>
        </div>
      </div>
    </div>
  );
};

// ==================== MAIN COMPONENT ====================

const ITRequestDetails = ({ requestId, embedded = false, onClose }) => {
  const navigate = useNavigate();
  const { id: routeId } = useParams();
  const activeRequestId = requestId || routeId;
  const isEmbedded = Boolean(embedded);

  // State
  const [activeTab, setActiveTab] = useState(0);
  const [actionDialog, setActionDialog] = useState({ open: false, type: null });
  const [processing, setProcessing] = useState(false);

  // Custom hooks
  const { currentUser, isAdmin, isHod, isIt } = useUserInfo();
  const { request, loading, error, statusDialog, setStatusDialog, refetch } = useRequestData(activeRequestId);

  // Effects
  useEffect(() => {
    if (isEmbedded) return;
    document.body.classList.add("med-request-details-body");
    return () => document.body.classList.remove("med-request-details-body");
  }, [isEmbedded]);

  // Handlers
  const handleBack = () => {
    if (isEmbedded && onClose) {
      onClose();
      return;
    }
    navigate("/it-requests");
  };

  const handleOpenActionDialog = (type) => {
    setActionDialog({ open: true, type });
  };

  const handleCloseActionDialog = () => {
    setActionDialog({ open: false, type: null });
  };

  const handleAction = async (type, comment, reason) => {
    setProcessing(true);

    try {
      const requestId = request?.requestNumber || request?.requestId;
      if (!requestId) {
        throw new Error("Invalid request number");
      }

      let endpoint = "";
      let body = {};

      switch (type) {
        case "approve":
          endpoint = `/api/simplified-it-request/${requestId}/approve`;
          body = {
            approverEmployeeId: currentUser.employeeId,
            approverName: currentUser.name,
            role: currentUser.role,
            comments: comment,
          };
          break;
        case "reject":
          endpoint = `/api/simplified-it-request/${requestId}/decline`;
          body = {
            reason: reason || comment,
            approverEmployeeId: currentUser.employeeId,
            approverName: currentUser.name,
            role: currentUser.role,
          };
          break;
        case "modify":
          endpoint = `/api/simplified-it-request/${requestId}`;
          body = {
            reason: comment,
            modificationComments: comment,
            modifiedByEmployeeId: currentUser.employeeId,
            modifiedByName: currentUser.name,
            modifiedByRole: currentUser.role,
          };
          break;
        case "complete":
          endpoint = `/api/simplified-it-request/${requestId}/complete`;
          body = {
            completionNotes: comment,
            completedByEmployeeId: currentUser.employeeId,
            completedByName: currentUser.name,
          };
          break;
        default:
          throw new Error("Invalid action type");
      }

      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: type === "modify" ? "PUT" : "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${getStoredValue("token")}`,
        },
        body: JSON.stringify(body),
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data?.error || `Failed to ${type} request`);
      }

      await refetch();
      handleCloseActionDialog();
      setStatusDialog({
        open: true,
        title: "Success",
        message: `Request ${type}d successfully`,
        severity: "success",
      });
    } catch (err) {
      console.error("Action error:", err);
      setStatusDialog({
        open: true,
        title: "Error",
        message: err.message || "Action failed",
        severity: "error",
      });
    } finally {
      setProcessing(false);
    }
  };

  // Derived values
  const requestStatus = request?.currentStatus || request?.status;
  const canHodAct = requestStatus === "pending_hod" && (isHod || isAdmin) && 
                    !isStatusCompleted(requestStatus) && !isStatusClosed(requestStatus);
  const canItComplete = ["hod_approved", "it_pending", "it_processing"].includes(requestStatus) && 
                        (isIt || isAdmin) && !isStatusCompleted(requestStatus) && !isStatusClosed(requestStatus);

  // Loading state
  if (loading) {
    return (
      <div className={`med-request-details ${isEmbedded ? 'med-embedded' : ''}`}>
        <LoadingSpinner />
      </div>
    );
  }

  // Error state
  if (error || !request) {
    return (
      <div className={`med-request-details ${isEmbedded ? 'med-embedded' : ''}`}>
        <ErrorDisplay error={error} onBack={handleBack} isEmbedded={isEmbedded} />
      </div>
    );
  }

  return (
    <div className={`med-request-details ${isEmbedded ? 'med-embedded' : ''}`}>
      {/* Header */}
      <RequestHeader request={request} isEmbedded={isEmbedded} onBack={handleBack} />

      {/* Main Content Grid */}
      <div className="med-details-grid">
        {/* Left Column */}
        <div>
          <RequesterInfoCard request={request} />
          <RequestedByCard request={request} />

          {request.assetRequestType === "emailDeactivation" ? (
            <EmailDeactivationCard request={request} />
          ) : (
            <AssetsTable request={request} />
          )}

          {request.justification && <JustificationCard justification={request.justification} />}
        </div>

        {/* Right Column */}
        <div>
          <StatusCard request={request} />
          
          <PersonDetailsCard 
            title="HOD Information" 
            icon="Person" 
            person={request.hodDetails} 
            avatarClass="med-avatar-info" 
          />
          
          <PersonDetailsCard 
            title="IT Information" 
            icon="Computer" 
            person={request.itDetails} 
            avatarClass="med-avatar-primary" 
          />
          
          {(canHodAct || canItComplete) && (
            <ActionButtons 
              canHodAct={canHodAct} 
              canItComplete={canItComplete} 
              onAction={handleOpenActionDialog} 
            />
          )}
        </div>
      </div>

      {/* Tabs Section */}
      <div className="med-tabs-container">
        <div className="med-tabs-header">
          <button 
            className={`med-tab-btn ${activeTab === 0 ? 'med-tab-active' : ''}`} 
            onClick={() => setActiveTab(0)}
          >
            <Icon name="Timeline" size={20} />
            Timeline
          </button>
          <button 
            className={`med-tab-btn ${activeTab === 1 ? 'med-tab-active' : ''}`} 
            onClick={() => setActiveTab(1)}
          >
            <Icon name="History" size={20} />
            Audit Trail
          </button>
        </div>
        <div className="med-tab-content">
          {activeTab === 0 && <RequestTimeline request={request} />}
          {activeTab === 1 && <AuditTrail request={request} />}
        </div>
      </div>

      {/* Action Dialog */}
      <ActionDialog 
        open={actionDialog.open}
        type={actionDialog.type}
        onClose={handleCloseActionDialog}
        onSubmit={handleAction}
        processing={processing}
        request={request}
      />

      {/* Status Dialog */}
      <StatusDialog
        open={statusDialog.open}
        onClose={() => setStatusDialog({ open: false, title: "", message: "", severity: "success" })}
        title={statusDialog.title}
        message={statusDialog.message}
        severity={statusDialog.severity}
      />
    </div>
  );
};

export default ITRequestDetails;