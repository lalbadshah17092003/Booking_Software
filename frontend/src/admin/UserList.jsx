import React, { useState, useEffect } from "react";
import * as XLSX from "xlsx";
import {
  listUsers,
  createUser,
  editUser,
  deleteUser,
  changePassword,
  validateUserFields,
  validatePassword,
} from "./userManagement";
import "./UserList.css";

const initialForm = {
  name: "",
  employeeId: "",
  userRole: "",
  password: "",
  confirmPassword: "",
};

const UserList = () => {
  // State
  const [employees, setEmployees] = useState([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [modal, setModal] = useState(null); // 'create' | 'edit' | 'delete' | 'password' | null
  const [form, setForm] = useState(initialForm);
  const [editId, setEditId] = useState(null);
  const [deleteId, setDeleteId] = useState(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(5);

  const [processing, setProcessing] = useState(false);

  // Fetch users
  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await listUsers();
      setEmployees(res.data);
    } catch (err) {
      setError("Failed to load users.");
    } finally {
      setLoading(false);
    }
  };

  // Search and pagination
  const filtered = employees.filter(
    (e) =>
      e.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.employeeId.toLowerCase().includes(searchTerm.toLowerCase()) ||
      e.userRole.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const paginated = filtered.slice(
    page * rowsPerPage,
    page * rowsPerPage + rowsPerPage
  );

  // Handlers
  const handleOpenModal = (type, user = null) => {
    setError("");
    setSuccess("");
    setModal(type);
    if (type === "edit" && user) {
      setEditId(user._id);
      setForm({
        name: user.name,
        employeeId: user.employeeId,
        userRole: user.userRole,
        password: "",
        confirmPassword: "",
      });
    } else if (type === "password" && user) {
      setEditId(user._id);
      setForm({
        name: user.name,
        employeeId: user.employeeId,
        userRole: user.userRole,
        password: "",
        confirmPassword: "",
      });
    } else if (type === "delete" && user) {
      setDeleteId(user._id);
    } else {
      setForm(initialForm);
      setEditId(null);
      setDeleteId(null);
    }
  };

  const handleCloseModal = () => {
    setModal(null);
    setForm(initialForm);
    setEditId(null);
    setDeleteId(null);
    setError("");
    setSuccess("");
  };

  // Create user
  const handleCreate = async (e) => {
    setProcessing(true);
    e.preventDefault();
    setError("");
    setSuccess("");
    const validation = validateUserFields(form);
    if (validation) {
      setError(validation);
      return;
    }
    try {
      await createUser({
        ...form,
        createdBy: sessionStorage.getItem("employeeId"), // or however you store the admin's ID
      });
      setSuccess("User created successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to create user.");
    } finally {
      setProcessing(false);
    }
  };

  // Edit user
  const handleEdit = async (e) => {
    setProcessing(true);
    e.preventDefault();
    setError("");
    setSuccess("");
    // Only validate password if provided
    if (form.password || form.confirmPassword) {
      const validation = validateUserFields(form);
      if (validation) {
        setError(validation);
        return;
      }
    }
    try {
      await editUser(editId, {
        name: form.name,
        employeeId: form.employeeId,
        userRole: form.userRole,
        ...(form.password
          ? { password: form.password, confirmPassword: form.confirmPassword }
          : {}),
      });
      setSuccess("User updated successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to update user.");
    } finally {
      setProcessing(false);
    }
  };

  // Delete user
  const handleDelete = async () => {
    setProcessing(true);
    setError("");
    setSuccess("");
    try {
      await deleteUser(deleteId);
      setSuccess("User deleted successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch (err) {
      setError("Failed to delete user.");
    } finally {
      setProcessing(false);
    }
  };

  // Change password
  const handleChangePassword = async (e) => {
    setProcessing(true);
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!validatePassword(form.password)) {
      setError(
        "Password must be at least 8 characters, include a number, a letter, and a special character."
      );
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    try {
      await changePassword(editId, form.password, form.confirmPassword);
      setSuccess("Password changed successfully!");
      fetchUsers();
      setTimeout(handleCloseModal, 1200);
    } catch (err) {
      setError("Failed to change password.");
    } finally {
      setProcessing(false);
    }
  };

  // Export to Excel
  const handleExport = () => {
    try {
      const dataToExport = employees.map((employee) => ({
        "Employee Name": employee.name,
        "Employee ID": employee.employeeId,
        "User Role": employee.userRole,
        "Created By": employee.createdBy,
      }));
      const ws = XLSX.utils.json_to_sheet(dataToExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Employees");
      XLSX.writeFile(wb, "EmployeeList.xlsx");
      setSuccess("Exported to Excel!");
      setTimeout(() => setSuccess(""), 1200);
    } catch (error) {
      setError("Export failed. Please try again.");
    }
  };

  // Pagination
  const handleChangePage = (newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (e) => {
    setRowsPerPage(parseInt(e.target.value, 10));
    setPage(0);
  };

  // UI
  return (
    <div className="userlist-container">
      {error && (
        <div className="custom-error-message">
          <span className="msg-icon" role="img" aria-label="Error">
            ❌
          </span>
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="custom-success-message">
          <span className="msg-icon" role="img" aria-label="Success">
            ✅
          </span>
          <span>{success}</span>
        </div>
      )}
      <div className="userlist-header glass-card">
        <h1>
          👥 User Management{" "}
          <span className="user-count">({employees.length} users)</span>
        </h1>
        <div className="userlist-actions">
          <button
            className="animated-btn"
            onClick={() => handleOpenModal("create")}
          >
            + Create User
          </button>
          <button className="animated-btn" onClick={handleExport}>
            Export
          </button>
        </div>
        <input
          className="userlist-search"
          type="text"
          placeholder="Search by Name, ID or Role"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      <div className="userlist-table glass-card">
        {loading ? (
          <div className="custom-loading-spinner" />
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Employee ID</th>
                <th>User Role</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.length > 0 ? (
                paginated.map((user) => (
                  <tr key={user._id}>
                    <td>{user.name}</td>
                    <td>{user.employeeId}</td>
                    <td>{user.userRole}</td>
                    <td>
                      <button
                        className="action-btn edit"
                        onClick={() => handleOpenModal("edit", user)}
                      >
                        Edit
                      </button>
                      <button
                        className="action-btn password"
                        onClick={() => handleOpenModal("password", user)}
                      >
                        Password
                      </button>
                      <button
                        className="action-btn delete"
                        onClick={() => handleOpenModal("delete", user)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="empty-state">
                    No results found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>

      {/* Pagination Controls */}
      <div className="pagination-controls">
        <button
          onClick={() => handleChangePage(Math.max(page - 1, 0))}
          disabled={page === 0}
        >
          &lt;
        </button>
        <span>
          Page {page + 1} of {Math.ceil(filtered.length / rowsPerPage) || 1}
        </span>
        <button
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
        </select>
      </div>

      {/* Modals */}
      {modal === "create" && (
        <div className="custom-modal">
        
          <div className="glass-card">
            <button
              className="close-btn"
              onClick={handleCloseModal}
              aria-label="Close"
            >
              ×
            </button>
            <h2>Create User</h2>
            <form onSubmit={handleCreate}>
              <input
                type="text"
                placeholder="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                autoFocus
              />
              <input
                type="text"
                placeholder="Employee ID (AP1234)"
                value={form.employeeId}
                onChange={(e) => {
                  let digits = e.target.value.replace(/\D/g, "");
                  if (digits.length > 4) digits = digits.slice(0, 4);
                  setForm({ ...form, employeeId: "AP" + digits });
                }}
                required
                maxLength={6}
              />
              <select
                value={form.userRole}
                onChange={(e) => setForm({ ...form, userRole: e.target.value })}
                required
              >
                <option value="">Select User Role</option>
                <option value="Admin">Admin</option>
                <option value="Hr">HR</option>
                <option value="User">User</option>
              </select>
              <input
                type="password"
                placeholder="Password"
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
              <div className="modal-actions">
                <button type="button" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === "edit" && (
        <div className="custom-modal">
          <div className="glass-card">
            <button
              className="close-btn"
              onClick={handleCloseModal}
              aria-label="Close"
            >
              ×
            </button>
            <h2>Edit User</h2>
            <form onSubmit={handleEdit}>
              <input
                type="text"
                placeholder="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                autoFocus
              />
              <input
                type="text"
                placeholder="Employee ID (AP1234)"
                value={form.employeeId}
                onChange={(e) => {
                  let digits = e.target.value.replace(/\D/g, "");
                  if (digits.length > 4) digits = digits.slice(0, 4);
                  setForm({ ...form, employeeId: "AP" + digits });
                }}
                required
                maxLength={6}
              />
              <select
                value={form.userRole}
                onChange={(e) => setForm({ ...form, userRole: e.target.value })}
                required
              >
                <option value="">Select User Role</option>
                <option value="Admin">Admin</option>
                <option value="Hr">HR</option>
                <option value="User">User</option>
              </select>

              <div className="modal-actions">
                <button type="button" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit">Save</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === "password" && (
        <div className="custom-modal">
          <div className="glass-card">
            <button
              className="close-btn"
              onClick={handleCloseModal}
              aria-label="Close"
            >
              ×
            </button>
            <h2>Change Password</h2>
            <form onSubmit={handleChangePassword}>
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
              <div className="modal-actions">
                <button type="button" onClick={handleCloseModal}>
                  Cancel
                </button>
                <button type="submit">Change</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {processing && (
        <div className="fullscreen-overlay">
          <div className="loader-content">
            <div className="spinner"></div>
            <p>Processing your request...</p>
          </div>
        </div>
      )}
      {modal === "delete" && (
        <div className="custom-modal">
          <div className="glass-card">
            <button
              className="close-btn"
              onClick={handleCloseModal}
              aria-label="Close"
            >
              ×
            </button>
            <h2>Delete User</h2>
            <p>Are you sure you want to delete this user?</p>
            <div className="modal-actions">
              <button type="button" onClick={handleCloseModal}>
                Cancel
              </button>
              <button type="button" className="delete" onClick={handleDelete}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserList;
