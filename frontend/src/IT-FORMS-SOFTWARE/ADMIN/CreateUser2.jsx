import React, { useState, useEffect } from "react";
import Select from "react-select";
import * as XLSX from "xlsx";
import {
  listUsers,
  createUser,
  editUser,
  deleteUser,
  changePassword,
  validateUserFields,
  validatePassword,
  activateUser,
  unlockUserAccount, // Add this
  getUserLockStatus,
  deactivateUser,
  forceLogoutUser,
  getUserAuditLogs,
  getUserAuditLogsByEmployee,
  getUserAuditStats,
  hasAdminPrivileges,
  getUserStatusBadge,
  formatAuditAction,
  exportUsersToCSV,
  exportAuditLogsToCSV,
} from "./usermanagement2";
import { Tooltip } from "@mui/material";
import ChangeCircleOutlinedIcon from "@mui/icons-material/ChangeCircleOutlined";
import DeleteForeverOutlinedIcon from "@mui/icons-material/DeleteForeverOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import PersonOffOutlinedIcon from "@mui/icons-material/PersonOffOutlined";
import PersonAddOutlinedIcon from "@mui/icons-material/PersonAddOutlined";
import LogoutOutlinedIcon from "@mui/icons-material/LogoutOutlined";
import HistoryOutlinedIcon from "@mui/icons-material/HistoryOutlined";
import AssessmentOutlinedIcon from "@mui/icons-material/AssessmentOutlined";

import LockOpenOutlinedIcon from "@mui/icons-material/LockOpenOutlined";
import "./CreateUser2.css";

const initialForm = {
  firstName: "",
  secondName: "",
  lastName: "",
  departments: [],
  designation: "",
  employeeId: "",
  userRoles: [],
  password: "",
  confirmPassword: "",
  email: "",
};

const departmentOptions = [
  "Management",
  "QA - API",
  "QA - Compliance",
  "QA - Formulation",
  "Quality Control",
  "QC - Micro",
  "R&D",
  "R&D - Peptide & Poly",
  "IPR",
  "R&D - HYD",
  "ADL - HYD",
  "ADL - API",
  "ADL - Formulation",
  "ADL - In-Vitro",
  "LVAPI",
  "SVAPI",
  "PEPTIDE",
  "Formulation Production",
  "New OSD Manufacturing",
  "F&D [OSD / Injectables]",
  "F&D [Packaging Dvpt.]",
  "Engineering & Utillity",
  "Projects",
  "EHS",
  "Regulatory Affairs",
  "Liasion",
  "Project Management",
  "PPIC",
  "Sales & BD",
  "F&A",
  "Purchase",
  "IT & SAP",
  "Stores",
  "HR & ADMIN",
].map((d) => ({ label: d, value: d }));

const designationOptions = [
  "Intern",
  "Trainee",
  "Jr Officer",
  "Officer",
  "Sr Officer",
  "Executive",
  "Sr Executive",
  "Assistant Manager",
  "Deputy Manager",
  "Manager",
  "Senior Manager",
  "Assistant General Manager",
  "Deputy General Manager",
  "General Manager",
  "Senior General Manager",
  "AVP",
  "VP",
  "CFO & Executive Director",
  "President, COO & Executive Director",
];

const roleOptions = [
  "User",
  "IT Admin",
  "Management",
  "QA - API Head",
  "QA - Compliance Head",
  "QA - Formulation Head",
  "Quality Control Head",
  "QC - Micro Head",
  "R&D Head",
  "R&D - Peptide & Poly Head",
  "IPR Head",
  "R&D - HYD Head",
  "ADL - HYD Head",
  "ADL - API Head",
  "ADL - Formulation Head",
  "ADL - In-Vitro Head",
  "LVAPI Head",
  "SVAPI Head",
  "PEPTIDE Head",
  "Formulation Production Head",
  "New OSD Manufacturing Head",
  "F&D [OSD / Injectables] Head",
  "F&D [Packaging Dvpt.] Head",
  "Engineering & Utillity Head",
  "Projects Head",
  "EHS Head",
  "Regulatory Affairs Head",
  "Liasion Head",
  "Project Management Head",
  "PPIC Head",
  "Sales & BD Head",
  "F&A Head",
  "Purchase Head",
  "IT & SAP Head",
  "Stores Head",
  "HR & ADMIN Head",
].map((r) => ({ label: r, value: r }));

const auditActionOptions = [
  "CREATE_USER",
  "UPDATE_USER",
  "DELETE_USER",
  "ACTIVATE_USER",
  "DEACTIVATE_USER",
  "CHANGE_PASSWORD",
  "BULK_UPLOAD",
  "LOGIN",
  "LOGOUT",
  "FORCE_LOGOUT",
].map((a) => ({ label: formatAuditAction(a), value: a }));

const UserList = () => {
  const [employees, setEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [editId, setEditId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);
  const [processing, setProcessing] = useState(false);

  const [auditTotalPages, setAuditTotalPages] = useState(1);
  // New state variables for enhanced features
  const [statusFilter, setStatusFilter] = useState("all"); // 'all', 'active', 'inactive'
  const [auditLogs, setAuditLogs] = useState([]);
  const [showAuditLogs, setShowAuditLogs] = useState(false);
  const [auditStats, setAuditStats] = useState(null);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [deactivationReason, setDeactivationReason] = useState("");
  const [unlockModal, setUnlockModal] = useState(false);
  const [unlockEmployee, setUnlockEmployee] = useState(null);
  const [lockStatus, setLockStatus] = useState(null);
  const [loadingLockStatus, setLoadingLockStatus] = useState(false);
  const [auditFilters, setAuditFilters] = useState({
    action: "",
    targetEmployeeId: "",
    performedByEmployeeId: "",
    startDate: "",
    endDate: "",
    page: 1,
    limit: 20,
  });

  // Get current user info
  const currentUserRoles = JSON.parse(
    sessionStorage.getItem("userRoles") || "[]"
  );
  const currentEmployeeId = sessionStorage.getItem("employeeId");

  const isAdmin = hasAdminPrivileges(currentUserRoles);

  useEffect(() => {
    fetchUsers();
    if (showAuditLogs) {
      fetchAuditLogs();
    }
  }, [showAuditLogs, auditFilters]);

  useEffect(() => {
    if (showAuditLogs) {
      fetchAuditStats();
    }
  }, [showAuditLogs]);

  const fetchUsers = async (status = null) => {
    setLoading(true);
    setError("");
    try {
      const res = await listUsers(status);
      setEmployees(res.data);
    } catch (err) {
      setError("Failed to load users.");
    } finally {
      setLoading(false);
    }
  };
  const fetchAllAuditLogs = async () => {
    try {
      const res = await getUserAuditLogs(auditFilters);
      setAuditLogs(res.data.logs || res.data || []);

      // Set pagination info
      if (res.data.pagination) {
        setAuditTotalPages(res.data.pagination.pages || 1);
      }
    } catch (err) {
      console.error("Failed to load audit logs:", err);
      setError("Failed to load audit logs.");
    }
  };

  const fetchAuditLogs = async () => {
    try {
      const res = await getUserAuditLogs(auditFilters);
      setAuditLogs(res.data.logs || res.data);
    } catch (err) {
      setError("Failed to load audit logs.");
    }
  };

  const fetchAuditStats = async () => {
    try {
      const res = await getUserAuditStats(30); // Last 30 days
      setAuditStats(res.data);
    } catch (err) {
      console.error("Failed to fetch audit stats:", err);
    }
  };

  // Add these new functions:

  const handleOpenUnlockModal = async (user) => {
    setUnlockEmployee(user);

    try {
      setLoadingLockStatus(true);
      const response = await getUserLockStatus(user.employeeId);
      setLockStatus(response.data);
      setUnlockModal(true);
    } catch (err) {
      setError("Failed to fetch lock status");
      console.error(err);
    } finally {
      setLoadingLockStatus(false);
    }
  };

  const handleUnlockAccount = async () => {
    if (!unlockEmployee) return;

    setProcessing(true);
    setError("");
    setSuccess("");

    try {
      await unlockUserAccount(unlockEmployee.employeeId);
      setSuccess(`Account ${unlockEmployee.employeeId} unlocked successfully!`);

      // Refresh the user list
      await fetchUsers();

      // Close modal after delay
      setTimeout(() => {
        setUnlockModal(false);
        setUnlockEmployee(null);
        setLockStatus(null);
      }, 1500);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to unlock account");
    } finally {
      setProcessing(false);
    }
  };

  const handleCloseUnlockModal = () => {
    setUnlockModal(false);
    setUnlockEmployee(null);
    setLockStatus(null);
    setError("");
    setSuccess("");
  };

  // Add this function to check if user is currently locked
  const isUserLocked = (user) => {
    if (user.lockoutUntil) {
      return new Date(user.lockoutUntil) > new Date();
    }
    return false;
  };

  const filtered = employees
    .filter((e) => {
      if (statusFilter === "active") return e.isActive;
      if (statusFilter === "inactive") return !e.isActive;
      return true;
    })
    .filter(
      (e) =>
        (e.firstName + " " + (e.secondName || "") + " " + e.lastName)
          .toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        e.employeeId.toLowerCase().includes(searchTerm.toLowerCase()) ||
        e.userRoles
          .join(", ")
          .toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        e.departments
          .join(", ")
          .toLowerCase()
          .includes(searchTerm.toLowerCase()) ||
        e.designation.toLowerCase().includes(searchTerm.toLowerCase())
    );

  const paginated = filtered.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage
  );

  const handleAuditPageChange = (newPage) => {
    setAuditFilters((prev) => ({
      ...prev,
      page: newPage,
    }));
  };

  const handleOpenModal = (type, user = null) => {
    setError("");
    setSuccess("");
    setModal(type);

    if ((type === "edit" || type === "password") && user) {
      setEditId(user._id);
      setSelectedEmployee(user);
      setForm({
        firstName: user.firstName,
        secondName: user.secondName,
        lastName: user.lastName,
        departments:
          user.departments?.map((d) => ({ label: d, value: d })) || [],
        designation: user.designation,
        employeeId: user.employeeId,
        userRoles: user.userRoles?.map((r) => ({ label: r, value: r })) || [],
        password: "",
        confirmPassword: "",
        email: user.email || "",
      });
    } else if (type === "delete" && user) {
      setDeleteId(user._id);
      setSelectedEmployee(user);
    } else if ((type === "deactivate" || type === "activate") && user) {
      setSelectedEmployee(user);
      setDeactivationReason("");
    } else if (type === "audit" && user) {
      setSelectedEmployee(user);
    } else {
      setForm(initialForm);
      setEditId(null);
      setDeleteId(null);
      setSelectedEmployee(null);
    }
  };

  const handleCloseModal = () => {
    setModal(null);
    setForm(initialForm);
    setEditId(null);
    setDeleteId(null);
    setSelectedEmployee(null);
    setDeactivationReason("");
    setError("");
    setSuccess("");
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const departmentsValues = form.departments?.map((d) => d.value) || [];
    const userRolesValues = form.userRoles?.map((r) => r.value) || [];

    const validation = validateUserFields({
      ...form,
      departments: departmentsValues,
      userRoles: userRolesValues,
    });
    if (validation) return setError(validation);

    try {
      const payload = {
        firstName: form.firstName,
        secondName: form.secondName,
        lastName: form.lastName,
        departments: departmentsValues,
        designation: form.designation,
        employeeId: form.employeeId,
        userRoles: userRolesValues,
        password: form.password,
        confirmPassword: form.confirmPassword,
        createdBy: currentEmployeeId,
        email: userRolesValues.some((r) => r !== "User")
          ? form.email
          : undefined,
      };

      await createUser(payload);
      setSuccess("User created successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch (err) {
      setError(
        err.response?.data?.error ||
          err.response?.data?.message ||
          "Failed to create user."
      );
    }
  };

  const handleEdit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    const payload = {
      firstName: form.firstName,
      secondName: form.secondName,
      lastName: form.lastName,
      departments: form.departments.map((d) => d.value),
      designation: form.designation,
      employeeId: form.employeeId,
      userRoles: form.userRoles.map((r) => r.value),
      email: form.email,
      ...(form.password
        ? { password: form.password, confirmPassword: form.confirmPassword }
        : {}),
    };

    try {
      await editUser(editId, payload);
      setSuccess("User updated successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update user.");
    }
  };

  const handleDelete = async () => {
    setProcessing(true);
    setError("");
    setSuccess("");
    try {
      await deleteUser(deleteId);
      setSuccess("User deleted successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch {
      setError("Failed to delete user.");
    } finally {
      setProcessing(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!validatePassword(form.password)) {
      return setError(
        "Password must be at least 8 characters, include a number, a letter, and a special character."
      );
    }
    if (form.password !== form.confirmPassword) {
      return setError("Passwords do not match.");
    }
    try {
      await changePassword(editId, form.password, form.confirmPassword);
      setSuccess("Password changed successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch {
      setError("Failed to change password.");
    }
  };

  const handleActivateUser = async () => {
    setProcessing(true);
    setError("");
    setSuccess("");

    try {
      await activateUser(selectedEmployee.employeeId, deactivationReason);
      setSuccess("User activated successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to activate user.");
    } finally {
      setProcessing(false);
    }
  };

  const handleDeactivateUser = async () => {
    if (!deactivationReason.trim()) {
      setError("Please provide a reason for deactivation.");
      return;
    }

    setProcessing(true);
    setError("");
    setSuccess("");

    try {
      await deactivateUser(selectedEmployee.employeeId, deactivationReason);
      setSuccess("User deactivated successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to deactivate user.");
    } finally {
      setProcessing(false);
    }
  };

  const handleForceLogout = async (employeeId) => {
    if (!window.confirm("Are you sure you want to force logout this user?")) {
      return;
    }

    try {
      await forceLogoutUser(employeeId, "Force logout by admin");
      setSuccess("User has been logged out from all sessions.");
      fetchUsers();
    } catch (err) {
      setError(err.response?.data?.error || "Failed to force logout user.");
    }
  };

  const handleExport = () => {
    try {
      const dataToExport = employees.map((employee) => ({
        "First Name": employee.firstName,
        "Middle Name": employee.secondName,
        "Last Name": employee.lastName,
        Departments: employee.departments.join(", "),
        Designation: employee.designation,
        "Employee ID": employee.employeeId,
        "User Roles": employee.userRoles.join(", "),
        Email: employee.email,
        "Account Status": employee.isActive ? "Active" : "Inactive",
        "Requires Password Reset": employee.requiresPasswordReset
          ? "Yes"
          : "No",
        "Created By": employee.createdBy,
        "Created At": new Date(employee.createdAt).toLocaleString(),
      }));

      const ws = XLSX.utils.json_to_sheet(dataToExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Employees");
      XLSX.writeFile(
        wb,
        `EmployeeList_${new Date().toISOString().split("T")[0]}.xlsx`
      );
      setSuccess("Exported to Excel!");
      setTimeout(() => setSuccess(""), 1200);
    } catch {
      setError("Export failed. Please try again.");
    }
  };

  const handleExportCSV = () => {
    exportUsersToCSV(
      filtered,
      `users_${new Date().toISOString().split("T")[0]}.csv`
    );
    setSuccess("Exported to CSV!");
    setTimeout(() => setSuccess(""), 1200);
  };

  const handleExportAuditLogs = () => {
    exportAuditLogsToCSV(
      auditLogs,
      `audit_logs_${new Date().toISOString().split("T")[0]}.csv`
    );
    setSuccess("Audit logs exported!");
    setTimeout(() => setSuccess(""), 1200);
  };

  const handleStatusFilter = (status) => {
    setStatusFilter(status);
    setPage(0);
  };

  const handleAuditFilterChange = (field, value) => {
    setAuditFilters((prev) => ({
      ...prev,
      [field]: value,
      page: 1,
    }));
  };

  const StatusBadge = ({ user }) => {
    const badge = getUserStatusBadge(user);
    return (
      <span>
       
      </span>
    );
  };

  // Pagination
  const handleChangePage = (newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (e) => {
    setRowsPerPage(parseInt(e.target.value, 10));
    setPage(0);
  };

  return (
    <div className="ul-container">
      {/* Header */}
      <div className="ul-header ul-glass-card">
        <h1>
          👥 User Management{" "}
          <span className="ul-user-count">({employees.length} users)</span>
        </h1>

        {/* Status Filter Tabs */}
        <div className="status-filter-tabs">
          <button
            className={`status-tab ${statusFilter === "all" ? "active" : ""}`}
            onClick={() => handleStatusFilter("all")}
          >
            All ({employees.length})
          </button>
          <button
            className={`status-tab ${statusFilter === "active" ? "active" : ""}`}
            onClick={() => handleStatusFilter("active")}
          >
            Active ({employees.filter((e) => e.isActive).length})
          </button>
          <button
            className={`status-tab ${statusFilter === "inactive" ? "active" : ""}`}
            onClick={() => handleStatusFilter("inactive")}
          >
            Inactive ({employees.filter((e) => !e.isActive).length})
          </button>
        </div>

        <div className="ul-actions">
          <button
            className="ul-btn ul-btn-create"
            onClick={() => handleOpenModal("create")}
          >
            + Create User
          </button>

          <button className="ul-btn ul-btn-export" onClick={handleExport}>
            Export Excel
          </button>

          <button
            className={`ul-btn ${showAuditLogs ? "ul-btn-audit-active" : "ul-btn-audit"}`}
            onClick={() => setShowAuditLogs(!showAuditLogs)}
          >
            {showAuditLogs ? "Hide Audit Logs" : "Show Audit Logs"}
          </button>
        </div>

        <input
          className="ul-search"
          type="text"
          placeholder="Search by Name, ID, Role or Department"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Audit Logs Section */}
      {showAuditLogs && (
        <div className="ul-audit-section ul-glass-card">
          <div className="audit-header">
            <h2>
              <HistoryOutlinedIcon /> User Management Audit Logs
            </h2>
            <div className="audit-header-actions">
              <button
                className="ul-btn ul-btn-export"
                onClick={handleExportAuditLogs}
              >
                Export Audit Logs
              </button>
              <button
                className="ul-btn ul-btn-refresh"
                onClick={fetchAuditLogs}
              >
                Refresh
              </button>
            </div>
          </div>

          {/* Audit Filters */}
          <div className="audit-filters">
            <Select
              className="audit-filter-select"
              options={auditActionOptions}
              placeholder="Filter by Action"
              isClearable
              value={auditActionOptions.find(
                (opt) => opt.value === auditFilters.action
              )}
              onChange={(option) =>
                handleAuditFilterChange("action", option?.value || "")
              }
            />
            <input
              className="audit-filter-input"
              type="text"
              placeholder="Target Employee ID"
              value={auditFilters.targetEmployeeId}
              onChange={(e) =>
                handleAuditFilterChange("targetEmployeeId", e.target.value)
              }
            />
            <input
              className="audit-filter-input"
              type="text"
              placeholder="Performed By Employee ID"
              value={auditFilters.performedByEmployeeId}
              onChange={(e) =>
                handleAuditFilterChange("performedByEmployeeId", e.target.value)
              }
            />
            <input
              className="audit-filter-input"
              type="date"
              placeholder="Start Date"
              value={auditFilters.startDate}
              onChange={(e) =>
                handleAuditFilterChange("startDate", e.target.value)
              }
            />
            <input
              className="audit-filter-input"
              type="date"
              placeholder="End Date"
              value={auditFilters.endDate}
              onChange={(e) =>
                handleAuditFilterChange("endDate", e.target.value)
              }
            />
          </div>

          {/* Audit Stats */}
          {auditStats && (
            <div className="audit-stats">
              <h3>
                <AssessmentOutlinedIcon /> Audit Statistics (Last 30 Days)
              </h3>
              <div className="stats-grid">
                {auditStats.stats?.map((stat, index) => (
                  <div key={index} className="stat-card">
                    <div className="stat-value">{stat.count}</div>
                    <div className="stat-label">
                      {formatAuditAction(stat._id)}
                    </div>
                    <div className="stat-date">
                      Last: {new Date(stat.lastPerformed).toLocaleDateString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Audit Logs Table */}
          <div className="audit-logs-table">
            <table className="ul-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>Action</th>
                  <th>Target User</th>
                  <th>Performed By</th>
                  <th>IP Address</th>
                  <th>Reason</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length > 0 ? (
                  auditLogs.map((log) => (
                    <tr key={log._id}>
                      <td>{new Date(log.createdAt).toLocaleString()}</td>
                      <td>
                        <span
                          className={`audit-action audit-${log.action.toLowerCase()}`}
                        >
                          {formatAuditAction(log.action)}
                        </span>
                      </td>
                      <td>
                        {log.targetEmployeeId}
                      </td>
                      <td>
                        {log.performedByEmployeeId}
                      </td>
                      
                      <td>{log.ipAddress || "-"}</td>
                      <td>{log.reason || log.action||  "-"}</td>
                      <td>
                        <span
                          className={`audit-status audit-${log.status.toLowerCase()}`}
                        >
                          {log.status}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={8} className="ul-empty-state">
                      No audit logs found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* User Table */}
      <div className="ul-table-container ul-glass-card">
        {loading ? (
          <div className="ul-loading-spinner" />
        ) : (
          <table className="ul-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Employee ID</th>
               
                <th>Departments</th>
                <th>Designation</th>
                <th>User Roles</th>
                <th>Email</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.length > 0 ? (
                paginated.map((employee) => (
                  <tr
                    key={employee._id}
                    className={!employee.isActive ? "user-inactive" : ""}
                  >
                    <td>
                      {employee.firstName} {employee.lastName}
                      {employee.secondName && ` ${employee.secondName}`}
                    </td>
                    <td>
                      <strong>{employee.employeeId}</strong>
                      {employee.requiresPasswordReset && (
                        <div className="password-reset-badge">
                          <Tooltip
                            title="Requires password reset"
                            placement="right"
                          >
                            <span className="badge-warning">
                              Reset Required
                            </span>
                          </Tooltip>
                        </div>
                      )}
                    </td>
                    
                    <td>{employee.departments.join(", ")}</td>
                    <td>{employee.designation}</td>
                    <td>{employee.userRoles.join(", ")}</td>
                    <td>{employee.email || "NA"}</td>
                    <td>
                      <div className="ul-action-group">
                        <>
                          <button
                            className="ul-action-btn ul-edit"
                            onClick={() => handleOpenModal("edit", employee)}
                          >
                            <Tooltip title="Edit User" placement="right">
                              <EditOutlinedIcon fontSize="small" />
                            </Tooltip>
                          </button>

                          <button
                            className="ul-action-btn ul-audit"
                            onClick={() => handleOpenModal("audit", employee)}
                          >
                            <Tooltip title="View Audit Logs" placement="right">
                              <HistoryOutlinedIcon fontSize="small" />
                            </Tooltip>
                          </button>

                          {employee.isActive ? (
                            <button
                              className="ul-action-btn ul-deactivate"
                              onClick={() =>
                                handleOpenModal("deactivate", employee)
                              }
                            >
                              <Tooltip
                                title="Deactivate User"
                                placement="right"
                              >
                                <PersonOffOutlinedIcon fontSize="small" />
                              </Tooltip>
                            </button>
                          ) : (
                            <button
                              className="ul-action-btn ul-activate"
                              onClick={() =>
                                handleOpenModal("activate", employee)
                              }
                            >
                              <Tooltip title="Activate User" placement="right">
                                <PersonAddOutlinedIcon fontSize="small" />
                              </Tooltip>
                            </button>
                          )}

                          {employee.activeToken && isAdmin && (
                            <button
                              className="ul-action-btn ul-force-logout"
                              onClick={() =>
                                handleForceLogout(employee.employeeId)
                              }
                            >
                              <Tooltip title="Force Logout" placement="right">
                                <LogoutOutlinedIcon fontSize="small" />
                              </Tooltip>
                            </button>
                          )}
                          {isUserLocked(employee) && (
                            <button
                              className="ul-action-btn ul-unlock"
                              onClick={() => handleOpenUnlockModal(employee)}
                              title="Unlock Account"
                            >
                              <Tooltip title="Unlock Account" placement="right">
                                <LockOpenOutlinedIcon fontSize="small" />
                              </Tooltip>
                            </button>
                          )}

                          <button
                            className="ul-action-btn ul-password"
                            onClick={() =>
                              handleOpenModal("password", employee)
                            }
                          >
                            <Tooltip title="Change Password" placement="right">
                              <ChangeCircleOutlinedIcon fontSize="small" />
                            </Tooltip>
                          </button>

                          <button
                            className="ul-action-btn ul-delete"
                            onClick={() => handleOpenModal("delete", employee)}
                          >
                            <Tooltip title="Delete User" placement="right">
                              <DeleteForeverOutlinedIcon fontSize="small" />
                            </Tooltip>
                          </button>
                        </>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="ul-empty-state">
                    No results found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Controls */}
      <div className="ul-pagination-controls">
        <button
          className="ul-pagination-btn"
          onClick={() => handleChangePage(Math.max(page - 1, 0))}
          disabled={page === 0}
        >
          &lt;
        </button>
        <span>
          Page {page + 1} of {Math.ceil(filtered.length / rowsPerPage) || 1}
        </span>
        <button
          className="ul-pagination-btn"
          onClick={() =>
            handleChangePage(
              Math.min(page + 1, Math.ceil(filtered.length / rowsPerPage) - 1)
            )
          }
          disabled={page >= Math.ceil(filtered.length / rowsPerPage) - 1}
        >
          &gt;
        </button>
        <select value={rowsPerPage} onChange={handleChangeRowsPerPage}>
          <option value={5}>5</option>
          <option value={10}>10</option>
          <option value={25}>25</option>
          <option value={50}>50</option>
        </select>
      </div>

      {processing && (
        <div className="fullscreen-overlay">
          <div className="loader-content">
            <div className="spinner"></div>
            <p>Processing your request...</p>
          </div>
        </div>
      )}

      {/* Audit Logs Pagination */}
      {auditTotalPages > 1 && (
        <div className="audit-pagination">
          <button
            className="pagination-btn"
            onClick={() =>
              handleAuditPageChange(Math.max(auditFilters.page - 1, 1))
            }
            disabled={auditFilters.page === 1}
          >
            &lt; Previous
          </button>
          <span className="pagination-info">
            Page {auditFilters.page} of {auditTotalPages}
          </span>
          <button
            className="pagination-btn"
            onClick={() =>
              handleAuditPageChange(
                Math.min(auditFilters.page + 1, auditTotalPages)
              )
            }
            disabled={auditFilters.page === auditTotalPages}
          >
            Next &gt;
          </button>
        </div>
      )}
      {/* ===== Modals (Create/Edit/Password/Delete/Activate/Deactivate) ===== */}
      {(modal === "create" || modal === "edit") && (
        <div className="ul-modal-overlay">
          <div className="ul-modal-card">
            <button className="ul-modal-close-btn" onClick={handleCloseModal}>
              ✖
            </button>
            <div className="ul-modal-title">
              <h3>{modal === "create" ? "Create User" : "Edit User"}</h3>
              {modal === "edit" && selectedEmployee && (
                <StatusBadge user={selectedEmployee} />
              )}
            </div>
            <form
              onSubmit={modal === "create" ? handleCreate : handleEdit}
              className="ul-modal-form"
            >
              <div className="ul-form-row">
                <input
                  type="text"
                  placeholder="First Name"
                  value={form.firstName}
                  onChange={(e) =>
                    setForm({ ...form, firstName: e.target.value })
                  }
                  required
                />
                <input
                  type="text"
                  placeholder="Middle Name"
                  value={form.secondName}
                  onChange={(e) =>
                    setForm({ ...form, secondName: e.target.value })
                  }
                />
              </div>

              <input
                type="text"
                placeholder="Last Name"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                required
              />

              <Select
                className="select-department"
                isMulti
                options={departmentOptions}
                placeholder="Departments"
                value={form.departments}
                onChange={(selected) =>
                  setForm({ ...form, departments: selected })
                }
              />
              <select
                value={form.designation}
                onChange={(e) =>
                  setForm({ ...form, designation: e.target.value })
                }
                required
              >
                <option value="">Select Designation</option>
                {designationOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>

              <input
                type="text"
                placeholder="Employee ID"
                value={form.employeeId}
                onChange={(e) => {
                  const value = e.target.value.toUpperCase();
                  if (/^[A-Z0-9]{0,6}$/.test(value))
                    setForm({ ...form, employeeId: value });
                }}
                required
                maxLength={6}
              />

              <Select
                className="select-department"
                isMulti
                options={roleOptions}
                placeholder="User Roles"
                value={form.userRoles}
                onChange={(selected) =>
                  setForm({ ...form, userRoles: selected || [] })
                }
              />

              {form.userRoles.some((r) => r.value !== "User") && (
                <input
                  type="email"
                  placeholder="Email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  required
                />
              )}

              {(modal === "create" || form.password) && (
                <div className="ul-form-row">
                  <input
                    type="password"
                    placeholder="Password"
                    value={form.password}
                    onChange={(e) =>
                      setForm({ ...form, password: e.target.value })
                    }
                    required={modal === "create"}
                  />
                  <input
                    type="password"
                    placeholder="Confirm Password"
                    value={form.confirmPassword}
                    onChange={(e) =>
                      setForm({ ...form, confirmPassword: e.target.value })
                    }
                    required={modal === "create"}
                  />
                </div>
              )}

              <div className="ul-modal-actions">
                <button type="submit" className="ul-btn-submit">
                  {modal === "create" ? "Create" : "Save"}
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="ul-btn-cancel"
                >
                  Cancel
                </button>
              </div>
            </form>
            {error && <div className="ul-error-message">❌ {error}</div>}
            {success && <div className="ul-success-message">✅ {success}</div>}
          </div>
        </div>
      )}

      {/* Unlock Account Modal */}
      {unlockModal && unlockEmployee && (
        <div className="ul-modal-overlay">
          <div className="ul-modal-card">
            <button
              className="ul-modal-close-btn"
              onClick={handleCloseUnlockModal}
            >
              ✖
            </button>

            <h2 className="ul-modal-title">
              <LockOpenOutlinedIcon style={{ marginRight: "10px" }} />
              Unlock Account
            </h2>

            {loadingLockStatus ? (
              <div
                className="ul-loading-spinner"
                style={{ margin: "30px auto" }}
              />
            ) : (
              <>
                <div className="user-details">
                  <p>
                    <strong>Name:</strong> {unlockEmployee.firstName}{" "}
                    {unlockEmployee.lastName}
                  </p>
                  <p>
                    <strong>Employee ID:</strong> {unlockEmployee.employeeId}
                  </p>
                  <p>
                    <strong>Status:</strong>{" "}
                    <StatusBadge user={unlockEmployee} />
                  </p>

                  {lockStatus && (
                    <div className="lock-status-details">
                      <h4>Lock Status Details:</h4>
                      <div className="status-grid">
                        <div className="status-item">
                          <span className="status-label">Failed Attempts:</span>
                          <span className="status-value">
                            {lockStatus.failedLoginAttempts}
                          </span>
                        </div>
                        <div className="status-item">
                          <span className="status-label">
                            Currently Locked:
                          </span>
                          <span
                            className={`status-value ${lockStatus.isLocked ? "status-locked" : "status-unlocked"}`}
                          >
                            {lockStatus.isLocked ? "Yes" : "No"}
                          </span>
                        </div>
                        {lockStatus.lockoutUntil && (
                          <div className="status-item">
                            <span className="status-label">Locked Until:</span>
                            <span className="status-value">
                              {new Date(
                                lockStatus.lockoutUntil
                              ).toLocaleString()}
                            </span>
                          </div>
                        )}
                        {lockStatus.lastFailedAttempt && (
                          <div className="status-item">
                            <span className="status-label">
                              Last Failed Attempt:
                            </span>
                            <span className="status-value">
                              {new Date(
                                lockStatus.lastFailedAttempt
                              ).toLocaleString()}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <p className="warning-text">
                  ⚠️ Are you sure you want to unlock this account? This will
                  reset all failed login attempts.
                </p>

                <div className="ul-modal-actions">
                  <button
                    type="button"
                    className="ul-btn-unlock"
                    onClick={handleUnlockAccount}
                    disabled={processing}
                  >
                    {processing ? "Unlocking..." : "Unlock Account"}
                  </button>
                  <button
                    type="button"
                    onClick={handleCloseUnlockModal}
                    className="ul-btn-cancel"
                  >
                    Cancel
                  </button>
                </div>
              </>
            )}

            {error && <div className="ul-error-message">❌ {error}</div>}
            {success && <div className="ul-success-message">✅ {success}</div>}
          </div>
        </div>
      )}

      {modal === "password" && (
        <div className="ul-modal-overlay">
          <div className="ul-modal-card">
            <button className="ul-modal-close-btn" onClick={handleCloseModal}>
              ✖
            </button>
            <h2 className="ul-modal-title">Change Password</h2>
            <p className="ul-modal-subtitle">
              For user: {selectedEmployee?.firstName}{" "}
              {selectedEmployee?.lastName} ({selectedEmployee?.employeeId})
            </p>
            <form onSubmit={handleChangePassword} className="ul-modal-form">
              <input
                type="password"
                placeholder="New Password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
              <input
                type="password"
                placeholder="Confirm Password"
                value={form.confirmPassword}
                onChange={(e) =>
                  setForm({ ...form, confirmPassword: e.target.value })
                }
                required
              />
              <div className="ul-modal-actions">
                <button type="submit" className="ul-btn-submit">
                  Change Password
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="ul-btn-cancel"
                >
                  Cancel
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === "delete" && (
        <div className="ul-modal-overlay">
          <div className="ul-modal-card">
            <button className="ul-modal-close-btn" onClick={handleCloseModal}>
              ✖
            </button>
            <h2 className="ul-modal-title">Delete User</h2>
            <p className="ul-modal-warning">
              Are you sure you want to delete this user?
            </p>
            {selectedEmployee && (
              <div className="user-details">
                <p>
                  <strong>Name:</strong> {selectedEmployee.firstName}{" "}
                  {selectedEmployee.lastName}
                </p>
                <p>
                  <strong>Employee ID:</strong> {selectedEmployee.employeeId}
                </p>
                <p>
                  <strong>Roles:</strong>{" "}
                  {selectedEmployee.userRoles.join(", ")}
                </p>
              </div>
            )}
            <p className="warning-text">
              ⚠️ This action cannot be undone. All user data will be permanently
              deleted.
            </p>
            <div className="ul-modal-actions">
              <button
                type="button"
                className="ul-btn-delete"
                onClick={handleDelete}
              >
                Delete User
              </button>
              <button
                type="button"
                onClick={handleCloseModal}
                className="ul-btn-cancel"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {modal === "activate" && (
        <div className="ul-modal-overlay">
          <div className="ul-modal-card">
            <button className="ul-modal-close-btn" onClick={handleCloseModal}>
              ✖
            </button>
            <h2 className="ul-modal-title">Activate User</h2>
            {selectedEmployee && (
              <div className="user-details">
                <p>
                  <strong>Name:</strong> {selectedEmployee.firstName}{" "}
                  {selectedEmployee.lastName}
                </p>
                <p>
                  <strong>Employee ID:</strong> {selectedEmployee.employeeId}
                </p>
                <p>
                  <strong>Current Status:</strong> Inactive
                </p>
                {selectedEmployee.deactivationInfo && (
                  <p>
                    <strong>Deactivated on:</strong>{" "}
                    {new Date(
                      selectedEmployee.deactivationInfo.deactivatedAt
                    ).toLocaleDateString()}
                  </p>
                )}
              </div>
            )}
            <div className="ul-modal-form">
              <textarea
                placeholder="Optional: Reason for activation..."
                value={deactivationReason}
                onChange={(e) => setDeactivationReason(e.target.value)}
                rows={3}
              />
              <div className="ul-modal-actions">
                <button
                  type="button"
                  className="ul-btn-submit"
                  onClick={handleActivateUser}
                >
                  Activate User
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="ul-btn-cancel"
                >
                  Cancel
                </button>
              </div>
            </div>
            {error && <div className="ul-error-message">❌ {error}</div>}
            {success && <div className="ul-success-message">✅ {success}</div>}
          </div>
        </div>
      )}

      {modal === "deactivate" && (
        <div className="ul-modal-overlay">
          <div className="ul-modal-card">
            <button className="ul-modal-close-btn" onClick={handleCloseModal}>
              ✖
            </button>
            <h2 className="ul-modal-title">Deactivate User</h2>
            {selectedEmployee && (
              <div className="user-details">
                <p>
                  <strong>Name:</strong> {selectedEmployee.firstName}{" "}
                  {selectedEmployee.lastName}
                </p>
                <p>
                  <strong>Employee ID:</strong> {selectedEmployee.employeeId}
                </p>
                <p>
                  <strong>Current Status:</strong> Active
                </p>
              </div>
            )}
            <div className="ul-modal-form">
              <p className="warning-text">⚠️ Deactivating a user will:</p>
              <ul className="warning-list">
                <li>Prevent them from logging in</li>
                <li>Log them out from all active sessions</li>
                <li>Preserve their data for reactivation</li>
              </ul>
              <textarea
                placeholder="Reason for deactivation (required)..."
                value={deactivationReason}
                onChange={(e) => setDeactivationReason(e.target.value)}
                rows={3}
                required
              />
              <div className="ul-modal-actions">
                <button
                  type="button"
                  className="ul-btn-deactivate"
                  onClick={handleDeactivateUser}
                >
                  Deactivate User
                </button>
                <button
                  type="button"
                  onClick={handleCloseModal}
                  className="ul-btn-cancel"
                >
                  Cancel
                </button>
              </div>
            </div>
            {error && <div className="ul-error-message">❌ {error}</div>}
            {success && <div className="ul-success-message">✅ {success}</div>}
          </div>
        </div>
      )}

      {modal === "audit" && selectedEmployee && (
        <div className="ul-modal-overlay ul-audit-modal">
          <div className="ul-modal-card ul-audit-card">
            <button className="ul-modal-close-btn" onClick={handleCloseModal}>
              ✖
            </button>
            <h2 className="ul-modal-title">
              <HistoryOutlinedIcon /> Audit Logs for{" "}
              {selectedEmployee.firstName} {selectedEmployee.lastName}
            </h2>
            <p className="ul-modal-subtitle">
              Employee ID: {selectedEmployee.employeeId}
            </p>
            <div className="user-audit-content">
              <UserAuditContent employeeId={selectedEmployee.employeeId} />
            </div>
            <div className="ul-modal-actions">
              <button
                type="button"
                onClick={handleCloseModal}
                className="ul-btn-cancel"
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

// Separate component for user audit logs to manage its own state
const UserAuditContent = ({ employeeId }) => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchUserAuditLogs();
  }, [employeeId]);

  const fetchUserAuditLogs = async () => {
    setLoading(true);
    try {
      const auditLogs = await getUserAuditLogsByEmployee(employeeId);

      // Normalize various possible response shapes into an array
      let entries = [];
      if (!auditLogs) {
        entries = [];
      } else if (Array.isArray(auditLogs)) {
        entries = auditLogs;
      } else if (Array.isArray(auditLogs.logs)) {
        entries = auditLogs.logs;
      } else if (Array.isArray(auditLogs.data)) {
        entries = auditLogs.data;
      } else if (auditLogs.data && Array.isArray(auditLogs.data.logs)) {
        entries = auditLogs.data.logs;
      } else if (auditLogs.logs && Array.isArray(auditLogs.logs.data)) {
        entries = auditLogs.logs.data;
      } else {
        // Fallback: try to coerce single object into array
        entries = [];
      }

      setLogs(entries);
    } catch (err) {
      console.error("Failed to fetch user audit logs:", err);
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <div className="ul-loading-spinner" />;

  if (!Array.isArray(logs) || logs.length === 0) {
    return (
      <div className="ul-empty-state">No audit logs found for this user.</div>
    );
  }

  return (
    <div className="user-audit-table">
      <table className="ul-table">
        <thead>
          <tr>
            <th>Timestamp</th>
            <th>Action</th>
            <th>Performed By</th>
            <th>IP Address</th>
            <th>Reason</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((log) => (
            <tr key={log._id || JSON.stringify(log)}>
              <td>
                {log.createdAt ? new Date(log.createdAt).toLocaleString() : "-"}
              </td>
              <td>
                <span
                  className={`audit-action audit-${(log.action || "").toString().toLowerCase()}`}
                >
                  {formatAuditAction(log.action || "")}
                </span>
              </td>
              <td>
                {log.performedByEmployeeId || "-"}
                <div className="audit-subtext">{log.performedByName || ""}</div>
              </td>
              <td>{log.ipAddress || "-"}</td>
              <td>{log.reason || "-"}</td>
              <td>
                <span
                  className={`audit-status audit-${(log.status || "").toString().toLowerCase()}`}
                >
                  {log.status || "-"}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

export default UserList;
