// UserList.jsx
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

  const handleCreate = async (e) => {
    e.preventDefault();
    setProcessing(true);
    setError("");
    setSuccess("");
    const validation = validateUserFields(form);
    if (validation) {
      setError(validation);
      setProcessing(false);
      return;
    }
    try {
      await createUser({
        ...form,
        createdBy: sessionStorage.getItem("employeeId"),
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

  const handleEdit = async (e) => {
    e.preventDefault();
    setProcessing(true);
    setError("");
    setSuccess("");
    if (form.password || form.confirmPassword) {
      const validation = validateUserFields(form);
      if (validation) {
        setError(validation);
        setProcessing(false);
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

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setProcessing(true);
    setError("");
    setSuccess("");
    if (!validatePassword(form.password)) {
      setError(
        "Password must be at least 8 characters, include a number, a letter, and a special character."
      );
      setProcessing(false);
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      setProcessing(false);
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

  const handleChangePage = (newPage) => setPage(newPage);
  const handleChangeRowsPerPage = (e) => {
    setRowsPerPage(parseInt(e.target.value, 10));
    setPage(0);
  };

  return (
    <div className="um-container">
      {error && (
        <div className="um-alert um-alert--error">
          <span className="um-alert__icon">❌</span>
          <span className="um-alert__text">{error}</span>
        </div>
      )}
      {success && (
        <div className="um-alert um-alert--success">
          <span className="um-alert__icon">✅</span>
          <span className="um-alert__text">{success}</span>
        </div>
      )}

      {/* SINGLE HEADER ROW */}
      <div className="um-header um-glass-card">
        <div className="um-header__left">
          <h1 className="um-header__title">
            <i className="fas fa-users um-header__icon"></i>
            <span className="um-header__text">User Management</span>
            <span className="um-header__count">({employees.length})</span>
          </h1>
        </div>
        <div className="um-header__right">
          <div className="um-search">
            <i className="fas fa-search um-search__icon"></i>
            <input
              className="um-search__input"
              type="text"
              placeholder="Search by Name, ID or Role"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <button
            className="um-btn um-btn--create"
            onClick={() => handleOpenModal("create")}
            title="Create User"
          >
            <i className="fas fa-plus um-btn__icon"></i>
            <span className="um-btn__text">Create</span>
          </button>
          <button
            className="um-btn um-btn--export"
            onClick={handleExport}
            title="Export to Excel"
          >
            <i className="fas fa-file-export um-btn__icon"></i>
            <span className="um-btn__text">Export</span>
          </button>
        </div>
      </div>

      {/* TABLE */}
      <div className="um-table-card um-glass-card">
        {loading ? (
          <div className="um-spinner"></div>
        ) : (
          <div className="um-table-wrapper">
            <table className="um-table">
              <thead className="um-table__head">
                <tr>
                  <th className="um-table__th">Name</th>
                  <th className="um-table__th">Employee ID</th>
                  <th className="um-table__th">User Role</th>
                  <th className="um-table__th um-table__th--actions">Actions</th>
                </tr>
              </thead>
              <tbody className="um-table__body">
                {paginated.length > 0 ? (
                  paginated.map((user) => (
                    <tr key={user._id} className="um-table__row">
                      <td className="um-table__td um-table__td--name">{user.name}</td>
                      <td className="um-table__td">{user.employeeId}</td>
                      <td className="um-table__td">{user.userRole}</td>
                      <td className="um-table__td um-table__td--actions">
                        <button
                          className="um-action um-action--edit"
                          onClick={() => handleOpenModal("edit", user)}
                          title="Edit User"
                        >
                          <i className="fas fa-edit um-action__icon"></i>
                          <span className="um-action__text">Edit</span>
                        </button>
                        <button
                          className="um-action um-action--password"
                          onClick={() => handleOpenModal("password", user)}
                          title="Change Password"
                        >
                          <i className="fas fa-key um-action__icon"></i>
                          <span className="um-action__text">Password</span>
                        </button>
                        <button
                          className="um-action um-action--delete"
                          onClick={() => handleOpenModal("delete", user)}
                          title="Delete User"
                        >
                          <i className="fas fa-trash-alt um-action__icon"></i>
                          <span className="um-action__text">Delete</span>
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="um-table__empty">
                      No results found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PAGINATION */}
      <div className="um-pagination">
        <button
          className="um-pagination__btn"
          onClick={() => handleChangePage(Math.max(page - 1, 0))}
          disabled={page === 0}
          title="Previous Page"
        >
          <i className="fas fa-chevron-left"></i>
        </button>
        <span className="um-pagination__info">
          Page {page + 1} of {Math.ceil(filtered.length / rowsPerPage) || 1}
        </span>
        <button
          className="um-pagination__btn"
          onClick={() =>
            handleChangePage(
              Math.min(page + 1, Math.ceil(filtered.length / rowsPerPage) - 1)
            )
          }
          disabled={page >= Math.ceil(filtered.length / rowsPerPage) - 1}
          title="Next Page"
        >
          <i className="fas fa-chevron-right"></i>
        </button>
        <select
          className="um-pagination__select"
          value={rowsPerPage}
          onChange={handleChangeRowsPerPage}
        >
          <option value={5}>5 / page</option>
          <option value={10}>10 / page</option>
          <option value={25}>25 / page</option>
        </select>
      </div>

      {/* MODALS */}
      {modal === "create" && (
        <div className="um-modal" onClick={handleCloseModal}>
          <div className="um-modal__card" onClick={(e) => e.stopPropagation()}>
            <button
              className="um-modal__close"
              onClick={handleCloseModal}
              aria-label="Close"
            >
              ×
            </button>
            <h2 className="um-modal__title">Create User</h2>
            <form className="um-modal__form" onSubmit={handleCreate}>
              <input
                className="um-modal__input"
                type="text"
                placeholder="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                autoFocus
              />
              <input
                className="um-modal__input"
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
                className="um-modal__select"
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
                className="um-modal__input"
                type="password"
                placeholder="Password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
              <input
                className="um-modal__input"
                type="password"
                placeholder="Confirm Password"
                value={form.confirmPassword}
                onChange={(e) =>
                  setForm({ ...form, confirmPassword: e.target.value })
                }
                required
              />
              <div className="um-modal__actions">
                <button
                  className="um-modal__btn um-modal__btn--cancel"
                  type="button"
                  onClick={handleCloseModal}
                >
                  Cancel
                </button>
                <button
                  className="um-modal__btn um-modal__btn--submit"
                  type="submit"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === "edit" && (
        <div className="um-modal" onClick={handleCloseModal}>
          <div className="um-modal__card" onClick={(e) => e.stopPropagation()}>
            <button
              className="um-modal__close"
              onClick={handleCloseModal}
              aria-label="Close"
            >
              ×
            </button>
            <h2 className="um-modal__title">Edit User</h2>
            <form className="um-modal__form" onSubmit={handleEdit}>
              <input
                className="um-modal__input"
                type="text"
                placeholder="Name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
                autoFocus
              />
              <input
                className="um-modal__input"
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
                className="um-modal__select"
                value={form.userRole}
                onChange={(e) => setForm({ ...form, userRole: e.target.value })}
                required
              >
                <option value="">Select User Role</option>
                <option value="Admin">Admin</option>
                <option value="Hr">HR</option>
                <option value="User">User</option>
              </select>
              <div className="um-modal__actions">
                <button
                  className="um-modal__btn um-modal__btn--cancel"
                  type="button"
                  onClick={handleCloseModal}
                >
                  Cancel
                </button>
                <button
                  className="um-modal__btn um-modal__btn--submit"
                  type="submit"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === "password" && (
        <div className="um-modal" onClick={handleCloseModal}>
          <div className="um-modal__card" onClick={(e) => e.stopPropagation()}>
            <button
              className="um-modal__close"
              onClick={handleCloseModal}
              aria-label="Close"
            >
              ×
            </button>
            <h2 className="um-modal__title">Change Password</h2>
            <form className="um-modal__form" onSubmit={handleChangePassword}>
              <input
                className="um-modal__input"
                type="password"
                placeholder="New Password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
              <input
                className="um-modal__input"
                type="password"
                placeholder="Confirm Password"
                value={form.confirmPassword}
                onChange={(e) =>
                  setForm({ ...form, confirmPassword: e.target.value })
                }
                required
              />
              <div className="um-modal__actions">
                <button
                  className="um-modal__btn um-modal__btn--cancel"
                  type="button"
                  onClick={handleCloseModal}
                >
                  Cancel
                </button>
                <button
                  className="um-modal__btn um-modal__btn--submit"
                  type="submit"
                >
                  Change
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {modal === "delete" && (
        <div className="um-modal" onClick={handleCloseModal}>
          <div className="um-modal__card" onClick={(e) => e.stopPropagation()}>
            <button
              className="um-modal__close"
              onClick={handleCloseModal}
              aria-label="Close"
            >
              ×
            </button>
            <h2 className="um-modal__title">Delete User</h2>
            <p className="um-modal__message">
              Are you sure you want to delete this user?
            </p>
            <div className="um-modal__actions">
              <button
                className="um-modal__btn um-modal__btn--cancel"
                type="button"
                onClick={handleCloseModal}
              >
                Cancel
              </button>
              <button
                className="um-modal__btn um-modal__btn--delete"
                type="button"
                onClick={handleDelete}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {processing && (
        <div className="um-overlay">
          <div className="um-overlay__content">
            <div className="um-overlay__spinner"></div>
            <p className="um-overlay__text">Processing your request...</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default UserList;