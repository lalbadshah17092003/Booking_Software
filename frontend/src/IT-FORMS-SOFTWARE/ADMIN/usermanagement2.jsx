import axios from "axios";

const API_BASE = "https://01-30225:1010/api";

/**
 * Validate Employee ID (must be AP followed by 4 digits)
 * @param {string} id
 * @returns {boolean}
 */
export function validateEmployeeId(id) {
  return /^AP\d{4}$/.test(id);
}

/**
 * Validate password (min 8 chars, 1 letter, 1 number, 1 special char)
 * @param {string} password
 * @returns {boolean}
 */
export function validatePassword(password) {
  return /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/.test(
    password
  );
}

/**
 * Validate all user fields for create/edit
 * Supports multiple departments & multiple roles
 * @param {object} fields
 * @param {boolean} isEdit
 * @returns {string|null} Error message or null if valid
 */
export function validateUserFields(
  {
    firstName,
    lastName,
    departments,
    designation,
    employeeId,
    userRoles,
    password,
    confirmPassword,
    email,
  },
  isEdit = false
) {
  if (
    !firstName ||
    !lastName ||
    !departments?.length ||
    !designation ||
    !employeeId ||
    !userRoles?.length
  ) {
    return "All required fields must be filled.";
  }

  if (!validateEmployeeId(employeeId)) {
    return "Employee ID must be in format 'AP' followed by 4 digits.";
  }

  if (!isEdit || password || confirmPassword) {
    if (!password || !confirmPassword) {
      return "Password and Confirm Password are required.";
    }
    if (!validatePassword(password)) {
      return "Password must be at least 8 characters, include a number, a letter, and a special character.";
    }
    if (password !== confirmPassword) {
      return "Passwords do not match.";
    }
  }

  // Only require email if any role is not "User"
  if (userRoles.some((r) => r.value !== "User" && r !== "User")) {
    if (!email) return "Email is required for non-User roles.";
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) return "Please enter a valid email address.";
  }

  return null;
}

// Get headers with token
function getAuthHeaders() {
  const token = sessionStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function normalizeMultiSelectField(field) {
  if (!field) return [];
  return field.map(item => (typeof item === "object" ? item.value : item));
}

// ================== USER MANAGEMENT ==================

/**
 * Create a new user
 * @param {object} data
 */
export async function createUser(data) {
  const { confirmPassword, ...cleanData } = data;

  // Automatically normalize multi-select fields
  cleanData.departments = normalizeMultiSelectField(cleanData.departments);
  cleanData.userRoles = normalizeMultiSelectField(cleanData.userRoles);

  return axios.post(
    `${API_BASE}/register2`,
    { ...cleanData, confirmPassword },
    { headers: getAuthHeaders() }
  );
}

/**
 * List all users
 * @param {string} status - 'active', 'inactive', or undefined for all
 */
export async function listUsers(status = null) {
  const params = status ? { status } : {};
  return axios.get(`${API_BASE}/staff`, {
    params,
    headers: getAuthHeaders()
  });
}

/**
 * List only active users
 */
export async function listActiveUsers() {
  return axios.get(`${API_BASE}/staff/active`, { headers: getAuthHeaders() });
}

/**
 * Get user by ID
 * @param {string} id
 */
export async function getUserById(id) {
  return axios.get(`${API_BASE}/staff/${id}`, { headers: getAuthHeaders() });
}

/**
 * Get full user details including deactivation info
 * @param {string} employeeId
 */
export async function getUserFullDetails(employeeId) {
  return axios.get(`${API_BASE}/staff/${employeeId}/full`, {
    headers: getAuthHeaders()
  });
}

/**
 * Edit a user
 * @param {string} id
 * @param {object} data
 */
export async function editUser(id, data) {
  const updatedData = { ...data };
  updatedData.departments = normalizeMultiSelectField(updatedData.departments);
  updatedData.userRoles = normalizeMultiSelectField(updatedData.userRoles);

  return axios.put(`${API_BASE}/staff/${id}`, updatedData, {
    headers: getAuthHeaders()
  });
}

/**
 * Delete a user
 * @param {string} id
 */
export async function deleteUser(id) {
  return axios.delete(`${API_BASE}/staff/${id}`, { headers: getAuthHeaders() });
}

/**
 * Change a user's password
 * @param {string} id
 * @param {string} newPassword
 * @param {string} confirmPassword
 */
export async function changePassword(id, newPassword, confirmPassword) {
  return axios.put(
    `${API_BASE}/staff/${id}/change-password`,
    { newPassword, confirmPassword },
    { headers: getAuthHeaders() }
  );
}

// ================== ACCOUNT ACTIVATION/DISABLE ==================

/**
 * Activate a user account
 * @param {string} employeeId
 * @param {string} reason - Optional reason for activation
 */
export async function activateUser(employeeId, reason = "") {
  return axios.put(
    `${API_BASE}/staff/${employeeId}/activate`,
    { reason },
    { headers: getAuthHeaders() }
  );
}

/**
 * Deactivate a user account
 * @param {string} employeeId
 * @param {string} reason - Reason for deactivation
 */
export async function deactivateUser(employeeId, reason = "") {
  return axios.put(
    `${API_BASE}/staff/${employeeId}/deactivate`,
    { reason },
    { headers: getAuthHeaders() }
  );
}

/**
 * Force logout a user from all sessions
 * @param {string} employeeId
 * @param {string} reason - Reason for force logout
 */
export async function forceLogoutUser(employeeId, reason = "") {
  return axios.post(
    `${API_BASE}/staff/${employeeId}/force-logout`,
    { reason },
    { headers: getAuthHeaders() }
  );
}

/**
 * Update user password with reset requirement
 * @param {string} employeeId
 * @param {string} newPassword
 */
export async function updatePassword(employeeId, newPassword) {
  return axios.put(
    `${API_BASE}/staff/${employeeId}/update-password`,
    { newPassword },
    { headers: getAuthHeaders() }
  );
}

// ================== USER MANAGEMENT AUDIT ==================

/**
 * Get user management audit logs
 * @param {object} filters - Optional filters
 * @param {string} filters.action - Action type filter
 * @param {string} filters.targetEmployeeId - Target employee ID filter
 * @param {string} filters.performedByEmployeeId - Performer employee ID filter
 * @param {string} filters.startDate - Start date (YYYY-MM-DD)
 * @param {string} filters.endDate - End date (YYYY-MM-DD)
 * @param {number} filters.page - Page number
 * @param {number} filters.limit - Items per page
 */
export async function getUserAuditLogs(filters = {}) {
  return axios.get(`${API_BASE}/user-audit`, {
    params: filters,
    headers: getAuthHeaders()
  });
}

/**
 * Get audit logs for a specific user
 * @param {string} employeeId
 * @param {object} options - Optional options
 * @param {string} options.action - Action type filter
 * @param {number} options.limit - Limit results
 */
export async function getUserAuditLogsByEmployee(employeeId, options = {}) {
  return axios.get(`${API_BASE}/user-audit/${employeeId}`, {
    params: options,
    headers: getAuthHeaders()
  });
}

/**
 * Get user audit statistics
 * @param {number} days - Number of days to analyze (default: 30)
 */
export async function getUserAuditStats(days = 30) {
  return axios.get(`${API_BASE}/user-audit/stats`, {
    params: { days },
    headers: getAuthHeaders()
  });
}

/**
 * Get all audit logs (no filters)
 */
export async function getAllAuditLogs() {
  return axios.get(`${API_BASE}/audit`, { headers: getAuthHeaders() });
}

/**
 * Get audit logs for a specific request
 * @param {string} requestId
 */
export async function getRequestAuditLogs(requestId) {
  return axios.get(`${API_BASE}/audit/${requestId}`, {
    headers: getAuthHeaders()
  });
}

// ================== HOD MANAGEMENT ==================

/**
 * Get HODs for a department
 * @param {string} department
 */
export async function getHodsByDepartment(department) {
  const encodedDepartment = encodeURIComponent(department);
  return axios.get(`${API_BASE}/hods/${encodedDepartment}`, {
    headers: getAuthHeaders()
  });
}

// ================== BULK OPERATIONS ==================

/**
 * Bulk upload users from Excel file
 * @param {File} file - Excel file
 */
export async function bulkUploadUsers(file) {
  const formData = new FormData();
  formData.append("file", file);

  return axios.post(`${API_BASE}/staff/bulk-upload`, formData, {
    headers: {
      ...getAuthHeaders(),
      "Content-Type": "multipart/form-data"
    }
  });
}

// ================== UTILITY FUNCTIONS ==================

/**
 * Check if user has admin privileges
 * @param {array} userRoles - User's roles array
 * @returns {boolean}
 */
export function hasAdminPrivileges(userRoles) {
  if (!userRoles || !Array.isArray(userRoles)) return false;
  return userRoles.some(role => 
    ["Admin", "IT & SAP Head", "IT Admin"].includes(
      typeof role === "object" ? role.value : role
    )
  );
}

/**
 * Check if user can manage other users
 * @param {array} userRoles - User's roles array
 * @returns {boolean}
 */
export function canManageUsers(userRoles) {
  if (!userRoles || !Array.isArray(userRoles)) return false;
  const roles = userRoles.map(r => typeof r === "object" ? r.value : r);
  return roles.some(role => 
    role.includes("Admin") || 
    role.includes("Head") || 
    role.includes("HOD") ||
    role.includes("Manager")
  );
}

/**
 * Get user status badge details
 * @param {object} user - User object
 * @returns {object} Badge configuration
 */
export function getUserStatusBadge(user) {
  if (!user.isActive) {
    return {
      text: "Inactive",
      variant: "danger",
      icon: "bi-x-circle"
    };
  }
  
  if (user.requiresPasswordReset) {
    return {
      text: "Reset Required",
      variant: "warning",
      icon: "bi-key"
    };
  }
  
  return {
    text: "Active",
    variant: "success",
    icon: "bi-check-circle"
  };
}

/**
 * Format audit action for display
 * @param {string} action - Raw action from API
 * @returns {string} Formatted action text
 */
export function formatAuditAction(action) {
  const actionMap = {
    "CREATE_USER": "Created User",
    "UPDATE_USER": "Updated User",
    "DELETE_USER": "Deleted User",
    "ACTIVATE_USER": "Activated User",
    "DEACTIVATE_USER": "Deactivated User",
    "CHANGE_PASSWORD": "Changed Password",
    "BULK_UPLOAD": "Bulk Upload",
    "LOGIN": "Logged In",
    "LOGOUT": "Logged Out",
    "FORCE_LOGOUT": "Force Logout",
    "Submitted": "Submitted",
    "Approved": "Approved",
    "Declined": "Declined",
    "Completed": "Completed",
    "Edited": "Edited",
    "Resubmitted": "Resubmitted"
  };
  
  return actionMap[action] || action.replace(/_/g, " ");
}

/**
 * Export users to CSV
 * @param {array} users - Array of user objects
 * @param {string} filename - Download filename
 */
export function exportUsersToCSV(users, filename = "users.csv") {
  const headers = [
    "Employee ID",
    "Name",
    "Email",
    "Departments",
    "Designation",
    "Roles",
    "Status",
    "Created At",
    "Last Updated"
  ];
  
  const rows = users.map(user => [
    user.employeeId,
    `${user.firstName} ${user.lastName}`,
    user.email || "",
    Array.isArray(user.departments) ? user.departments.join(", ") : user.departments,
    user.designation,
    Array.isArray(user.userRoles) ? user.userRoles.join(", ") : user.userRoles,
    user.isActive ? "Active" : "Inactive",
    new Date(user.createdAt).toLocaleDateString(),
    new Date(user.updatedAt).toLocaleDateString()
  ]);
  
  const csvContent = [
    headers.join(","),
    ...rows.map(row => row.map(cell => `"${cell}"`).join(","))
  ].join("\n");
  
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Export audit logs to CSV
 * @param {array} logs - Array of audit log objects
 * @param {string} filename - Download filename
 */
export function exportAuditLogsToCSV(logs, filename = "audit_logs.csv") {
  const headers = [
    "Timestamp",
    "Action",
    "Target Employee ID",
    "Target Name",
    "Performed By",
    "Performer Name",
    "Roles",
    "IP Address",
    "Reason",
    "Status"
  ];
  
  const rows = logs.map(log => [
    new Date(log.createdAt).toLocaleString(),
    formatAuditAction(log.action),
    log.targetEmployeeId,
    log.targetName,
    log.performedByEmployeeId,
    log.performedByName,
    Array.isArray(log.performedByRole) ? log.performedByRole.join(", ") : log.performedByRole,
    log.ipAddress || "",
    log.reason || "",
    log.status
  ]);
  
  const csvContent = [
    headers.join(","),
    ...rows.map(row => row.map(cell => `"${cell}"`).join(","))
  ].join("\n");
  
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  
  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// ================== ACCOUNT UNLOCK FUNCTIONS ==================

/**
 * Unlock a user account (Admin only)
 * @param {string} employeeId
 */
export async function unlockUserAccount(employeeId) {
  return axios.post(
    `${API_BASE}/staff/${employeeId}/unlock`,
    {},
    { headers: getAuthHeaders() }
  );
}

/**
 * Get user lockout status (Admin only)
 * @param {string} employeeId
 */
export async function getUserLockStatus(employeeId) {
  return axios.get(
    `${API_BASE}/staff/${employeeId}/lock-status`,
    { headers: getAuthHeaders() }
  );
}