import React, { useEffect, useState } from "react";
import axios from "axios";
import Modal from "react-modal";
import AOS from "aos";
import "aos/dist/aos.css";
import {
  Plus, Edit, Trash2, Megaphone, UserPlus, Calendar,
  X, Upload, Save, AlertCircle, CheckCircle, Clock, MapPin,
} from "lucide-react";
import "./AdminPage.css";

Modal.setAppElement("#root");

const API_BASE_URL = process.env.REACT_APP_API_URL || "/api";
const SERVER_URL = API_BASE_URL.replace(/\/api\/?$/, "");

const AdminPage = () => {
  const [activeTab, setActiveTab] = useState("announcements");
  const [announcements, setAnnouncements] = useState([]);
  const [joiners, setJoiners] = useState([]);
  const [events, setEvents] = useState([]);
  const [birthdays, setBirthdays] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [deleteConfirm, setDeleteConfirm] = useState(null);

  // Birthday form state
  const [birthdayForm, setBirthdayForm] = useState({
    name: "",
    employeeId: "",
    department: "",
    birthday: "",
  });
  const [birthdayFile, setBirthdayFile] = useState(null);
  const [uploadMessage, setUploadMessage] = useState("");

  // Common form data for announcements, joiners, events
  const [formData, setFormData] = useState({
    title: "",
    content: "",
    files: [],
    name: "",
    employeeId: "",
    department: "",
    designation: "",
    email: "",
    phone: "",
    joiningDate: "",
    bio: "",
    photo: null,
    description: "",
    date: "",
    time: "",
    location: "",
    organizer: "",
    type: "general",
  });
  const [previews, setPreviews] = useState([]);

  useEffect(() => {
    AOS.init({ duration: 800 });
  }, []);

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      let response;
      switch (activeTab) {
        case "announcements":
          response = await axios.get(`${API_BASE_URL}/news`);
          setAnnouncements(response.data);
          break;
        case "joiners":
          response = await axios.get(`${API_BASE_URL}/new-joiners/all`);
          setJoiners(response.data);
          break;
        case "events":
          response = await axios.get(`${API_BASE_URL}/events/all`);
          setEvents(response.data);
          break;
        case "birthdays":
          response = await axios.get(`${API_BASE_URL}/birthdays`);
          const birthdayList = Array.isArray(response.data)
            ? response.data
            : response.data?.birthdays;
          if (!Array.isArray(birthdayList)) {
            throw new TypeError("Birthday response must contain an array.");
          }
          setBirthdays(birthdayList);
          break;
        default:
          break;
      }
    } catch (err) {
      setError("Failed to fetch data. Please check your connection.");
      console.error("Fetch error:", err);
    } finally {
      setLoading(false);
    }
  };

  // ---------- BIRTHDAY HANDLERS ----------
  const handleBirthdayChange = (e) => {
    setBirthdayForm({ ...birthdayForm, [e.target.name]: e.target.value });
  };

  const handleBirthdayFileChange = (e) => {
    setBirthdayFile(e.target.files[0]);
  };

  const handleBirthdaySubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(`${API_BASE_URL}/birthdays`, birthdayForm);
      setSuccess("✅ Birthday added!");
      setBirthdayForm({ name: "", employeeId: "", department: "", birthday: "" });
      fetchData();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError("❌ Failed to add birthday.");
      console.error(err);
    }
  };

  const handleBirthdayUpload = async (e) => {
    e.preventDefault();
    if (!birthdayFile) {
      setUploadMessage("⚠️ Please select an Excel file first.");
      return;
    }
    const formData = new FormData();
    formData.append("file", birthdayFile);
    try {
      const res = await axios.post(`${API_BASE_URL}/birthdays/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setUploadMessage(`✅ ${res.data.message} (${res.data.count} records added)`);
      setBirthdayFile(null);
      fetchData();
      setTimeout(() => setUploadMessage(""), 4000);
    } catch (err) {
      setUploadMessage("❌ Excel upload failed.");
      console.error(err);
    }
  };

  const handleDeleteBirthday = async (id) => {
    try {
      await axios.delete(`${API_BASE_URL}/birthdays/${id}`);
      setSuccess("Birthday deleted!");
      setDeleteConfirm(null);
      fetchData();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      setError("Failed to delete birthday.");
      console.error(err);
    }
  };

  // ---------- COMMON HANDLERS ----------
  const handleInputChange = (e) => {
    const { name, value, files } = e.target;
    if (name === "files") {
      const selectedFiles = Array.from(files);
      setFormData({ ...formData, files: selectedFiles });
      const newPreviews = selectedFiles.map((file) => ({
        type: file.type.startsWith("image/") ? "image" : "file",
        url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
        name: file.name,
        size: (file.size / 1024).toFixed(2) + " KB",
        icon: getFileIcon(file.type),
      }));
      setPreviews(newPreviews);
    } else if (files && files.length === 1) {
      setFormData({ ...formData, [name]: files[0] });
    } else if (!files) {
      setFormData({ ...formData, [name]: value });
    }
  };

  const getFileIcon = (mimeType) => {
    if (mimeType === "application/pdf") return "📄";
    if (mimeType.includes("word") || mimeType.includes("document")) return "📝";
    if (mimeType.includes("excel") || mimeType.includes("spreadsheet")) return "📊";
    return "📎";
  };

  const openCreateModal = () => {
    setEditItem(null);
    setFormData({
      title: "",
      content: "",
      files: [],
      name: "",
      employeeId: "",
      department: "",
      designation: "",
      email: "",
      phone: "",
      joiningDate: "",
      bio: "",
      photo: null,
      description: "",
      date: "",
      time: "",
      location: "",
      organizer: "",
      type: "general",
    });
    setPreviews([]);
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditItem(item);
    setFormData({
      title: item.title || "",
      content: item.content || "",
      files: [],
      name: item.name || "",
      employeeId: item.employeeId || "",
      department: item.department || "",
      designation: item.designation || "",
      email: item.email || "",
      phone: item.phone || "",
      joiningDate: item.joiningDate ? item.joiningDate.split("T")[0] : "",
      bio: item.bio || "",
      photo: null,
      description: item.description || "",
      date: item.date ? item.date.split("T")[0] : "",
      time: item.time || "",
      location: item.location || "",
      organizer: item.organizer || "",
      type: item.type || "general",
    });
    setPreviews([]);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    const formDataObj = new FormData();
    if (activeTab === "announcements") {
      formDataObj.append("title", formData.title);
      formDataObj.append("content", formData.content);
      formData.files.forEach((file) => formDataObj.append("files", file));
    } else {
      Object.keys(formData).forEach((key) => {
        if (
          formData[key] !== null &&
          formData[key] !== "" &&
          key !== "files" &&
          key !== "image" &&
          key !== "photo"
        ) {
          formDataObj.append(key, formData[key]);
        }
      });
      if (formData.image) formDataObj.append("image", formData.image);
      if (formData.photo) formDataObj.append("photo", formData.photo);
    }

    try {
      let endpoint;
      if (activeTab === "announcements") endpoint = "news";
      else if (activeTab === "joiners") endpoint = "new-joiners";
      else endpoint = "events";

      const url = editItem
        ? `${API_BASE_URL}/${endpoint}/${editItem._id}`
        : `${API_BASE_URL}/${endpoint}`;

      const config = { headers: { "Content-Type": "multipart/form-data" } };

      if (editItem) {
        await axios.put(url, formDataObj, config);
      } else {
        await axios.post(url, formDataObj, config);
      }

      setSuccess(editItem ? "Updated successfully!" : "Created successfully!");
      setShowModal(false);
      fetchData();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error(err);
      setError(err.response?.data?.error || "Failed to save.");
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (item) => {
    try {
      let endpoint;
      if (activeTab === "announcements") endpoint = "news";
      else if (activeTab === "joiners") endpoint = "new-joiners";
      else endpoint = "events";

      await axios.delete(`${API_BASE_URL}/${endpoint}/${item._id}`);
      setSuccess("Deleted successfully!");
      setDeleteConfirm(null);
      fetchData();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error(err);
      setError("Failed to delete.");
    }
  };

  const getImageUrl = (imagePath) => {
    if (!imagePath) return null;
    if (imagePath.startsWith("http")) return imagePath;
    return `${SERVER_URL}${imagePath}`;
  };

  const handleFileView = (file) => {
    if (file.fileType === "image" || file.fileType === "pdf") {
      window.open(getImageUrl(file.path), "_blank");
    } else {
      const link = document.createElement("a");
      link.href = getImageUrl(file.path);
      link.download = file.originalName;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }
  };

  // ---------- RENDER TABS ----------
  const renderTabContent = () => {
    switch (activeTab) {
      case "announcements":
        return renderAnnouncementsTab();
      case "joiners":
        return renderJoinersTab();
      case "events":
        return renderEventsTab();
      case "birthdays":
        return renderBirthdaysTab();
      default:
        return null;
    }
  };

  // ---------- ANNOUNCEMENTS TAB ----------
  const renderAnnouncementsTab = () => (
    <>
      <div className="admin-toolbar">
        <h2>News & Announcements</h2>
        <button className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={18} /> Add News
        </button>
      </div>

      <div className="admin-grid">
        {announcements.map((item) => (
          <div key={item._id} className="admin-card" data-aos="fade-up">
            {item.files && item.files.length > 0 && item.files[0].fileType === "image" && (
              <div className="admin-card-image">
                <img src={getImageUrl(item.files[0].path)} alt={item.title} />
              </div>
            )}
            <div className="admin-card-content">
              <h3>{item.title}</h3>
              <p>{item.content?.substring(0, 120)}...</p>
              <div className="admin-card-meta">
                <span className="date">
                  {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "N/A"}
                </span>
                {item.files && item.files.length > 0 && (
                  <span className="file-count">📎 {item.files.length} file(s)</span>
                )}
              </div>
              <div className="admin-card-actions">
                <button
                  className="btn btn-sm btn-secondary"
                  onClick={() => openEditModal(item)}
                >
                  <Edit size={14} /> Edit
                </button>
                <button
                  className="btn btn-sm btn-danger"
                  onClick={() => setDeleteConfirm({ type: "announcement", item })}
                >
                  <Trash2 size={14} /> Delete
                </button>
              </div>
            </div>
            {item.files && item.files.length > 0 && (
              <div className="news-attachments-preview">
                {item.files.slice(0, 3).map((file, idx) => (
                  <div
                    key={idx}
                    className="attachment-pill"
                    onClick={() => handleFileView(file)}
                  >
                    {file.fileType === "image" ? (
                      <img src={getImageUrl(file.path)} alt={file.originalName} />
                    ) : (
                      <span>{file.fileType === "pdf" ? "📄" : "📎"}</span>
                    )}
                    <span className="att-name">{file.originalName}</span>
                  </div>
                ))}
                {item.files.length > 3 && (
                  <span className="more-files">+{item.files.length - 3} more</span>
                )}
              </div>
            )}
          </div>
        ))}
        {announcements.length === 0 && !loading && (
          <div className="empty-state">
            <Megaphone size={48} />
            <p>No news yet</p>
            <button className="btn btn-primary" onClick={openCreateModal}>
              Create First News
            </button>
          </div>
        )}
      </div>
    </>
  );

  // ---------- JOINERS TAB ----------
  const renderJoinersTab = () => (
    <>
      <div className="admin-toolbar">
        <h2>New Joiners Management</h2>
        <button className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={18} /> Add New Joiner
        </button>
      </div>
      <div className="joiners-table-container">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Photo</th>
              <th>Name</th>
              <th>Employee ID</th>
              <th>Department</th>
              <th>Designation</th>
              <th>Joining Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {joiners.map((joiner) => (
              <tr key={joiner._id} data-aos="fade-up">
                <td>
                  <div className="table-avatar">
                    {joiner.photo ? (
                      <img src={getImageUrl(joiner.photo)} alt={joiner.name} />
                    ) : (
                      <span>{joiner.name?.charAt(0)}</span>
                    )}
                  </div>
                </td>
                <td className="name-cell">
                  <strong>{joiner.name}</strong>
                  <small>{joiner.email}</small>
                </td>
                <td>{joiner.employeeId}</td>
                <td>{joiner.department}</td>
                <td>{joiner.designation}</td>
                <td>
                  {joiner.joiningDate
                    ? new Date(joiner.joiningDate).toLocaleDateString()
                    : "N/A"}
                </td>
                <td>
                  <div className="table-actions">
                    <button
                      className="btn btn-sm btn-secondary"
                      onClick={() => openEditModal(joiner)}
                    >
                      <Edit size={14} />
                    </button>
                    <button
                      className="btn btn-sm btn-danger"
                      onClick={() => setDeleteConfirm({ type: "joiner", item: joiner })}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {joiners.length === 0 && !loading && (
          <div className="empty-state">
            <UserPlus size={48} />
            <p>No new joiners yet</p>
          </div>
        )}
      </div>
    </>
  );

  // ---------- EVENTS TAB ----------
  const renderEventsTab = () => (
    <>
      <div className="admin-toolbar">
        <h2>Events Management</h2>
        <button className="btn btn-primary" onClick={openCreateModal}>
          <Plus size={18} /> Add Event
        </button>
      </div>
      <div className="events-list">
        {events.map((event) => (
          <div key={event._id} className="event-card" data-aos="fade-up">
            <div className="event-card-header">
              <div className="event-date-badge">
                <span className="event-day">
                  {event.date ? new Date(event.date).getDate() : "-"}
                </span>
                <span className="event-month">
                  {event.date
                    ? new Date(event.date).toLocaleString("default", {
                        month: "short",
                      })
                    : "-"}
                </span>
              </div>
              <div className="event-info">
                <h3>{event.title}</h3>
                <div className="event-meta">
                  <span>
                    <Clock size={14} /> {event.time}
                  </span>
                  <span>
                    <MapPin size={14} /> {event.location}
                  </span>
                  <span className={`event-type ${event.type}`}>{event.type}</span>
                </div>
              </div>
              <div className="event-actions">
                <button
                  className="btn btn-sm btn-secondary"
                  onClick={() => openEditModal(event)}
                >
                  <Edit size={14} />
                </button>
                <button
                  className="btn btn-sm btn-danger"
                  onClick={() => setDeleteConfirm({ type: "event", item: event })}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            {event.description && (
              <div className="event-card-body">
                <p>{event.description}</p>
              </div>
            )}
          </div>
        ))}
        {events.length === 0 && !loading && (
          <div className="empty-state">
            <Calendar size={48} />
            <p>No events yet</p>
          </div>
        )}
      </div>
    </>
  );

  // ---------- BIRTHDAYS TAB ----------
  const renderBirthdaysTab = () => (
    <>
      <div className="admin-toolbar">
        <h2>🎂 Birthday Management</h2>
      </div>

      <div className="birthday-manager">
        <div className="birthday-forms">
          {/* Manual Entry */}
          <div className="birthday-form-card">
            <h3>➕ Add Single Birthday</h3>
            <form onSubmit={handleBirthdaySubmit} className="birthday-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={birthdayForm.name}
                    onChange={handleBirthdayChange}
                    required
                    placeholder="Employee name"
                  />
                </div>
                <div className="form-group">
                  <label>Employee ID *</label>
                  <input
                    type="text"
                    name="employeeId"
                    value={birthdayForm.employeeId}
                    onChange={handleBirthdayChange}
                    required
                    placeholder="EMP001"
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Department *</label>
                  <input
                    type="text"
                    name="department"
                    value={birthdayForm.department}
                    onChange={handleBirthdayChange}
                    required
                    placeholder="e.g. Quality Assurance"
                  />
                </div>
                <div className="form-group">
                  <label>Birthday *</label>
                  <input
                    type="date"
                    name="birthday"
                    value={birthdayForm.birthday}
                    onChange={handleBirthdayChange}
                    required
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary">
                Add Birthday
              </button>
            </form>
          </div>

          {/* Excel Upload */}
          <div className="birthday-form-card">
            <h3>📂 Bulk Upload (Excel)</h3>
            <form onSubmit={handleBirthdayUpload} className="birthday-form">
              <div className="form-group">
                <label>Select Excel File (.xlsx, .xls)</label>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  onChange={handleBirthdayFileChange}
                />
              </div>
              <button type="submit" className="btn btn-primary">
                <Upload size={16} /> Upload
              </button>
              {uploadMessage && (
                <p
                  className={
                    uploadMessage.includes("✅") ? "success-msg" : "error-msg"
                  }
                >
                  {uploadMessage}
                </p>
              )}
            </form>
            <p className="file-hint">
              Excel should have columns: name, employeeId, department, birthday (YYYY-MM-DD)
            </p>
          </div>
        </div>

        {/* Birthday List */}
        <div className="birthday-list-section">
          <h3>📋 All Birthdays</h3>
          {loading ? (
            <p>Loading...</p>
          ) : birthdays.length === 0 ? (
            <div className="empty-state">No birthdays yet.</div>
          ) : (
            <div className="joiners-table-container">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Employee ID</th>
                    <th>Department</th>
                    <th>Birthday</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {birthdays.map((b) => (
                    <tr key={b._id}>
                      <td>
                        <strong>{b.name}</strong>
                      </td>
                      <td>{b.employeeId}</td>
                      <td>{b.department}</td>
                      <td>
                        {b.birthday ? new Date(b.birthday).toLocaleDateString() : "N/A"}
                      </td>
                      <td>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() =>
                            setDeleteConfirm({ type: "birthday", item: b })
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );

  // ---------- MAIN RENDER ----------
  return (
    <div className="admin-page">
      <div className="admin-header">
        <h1>Admin Dashboard</h1>
        <p>Manage announcements, new joiners, events, and birthdays</p>
      </div>

      {success && (
        <div className="alert alert-success">
          <CheckCircle size={18} /> {success}
        </div>
      )}
      {error && (
        <div className="alert alert-error">
          <AlertCircle size={18} /> {error}
          <button
            onClick={() => setError(null)}
            style={{
              marginLeft: "auto",
              background: "none",
              border: "none",
              cursor: "pointer",
              color: "inherit",
            }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      <div className="admin-tabs">
        <button
          className={`tab ${activeTab === "announcements" ? "active" : ""}`}
          onClick={() => setActiveTab("announcements")}
        >
          <Megaphone size={18} /> Announcements{" "}
          <span className="count">{announcements.length}</span>
        </button>
        <button
          className={`tab ${activeTab === "joiners" ? "active" : ""}`}
          onClick={() => setActiveTab("joiners")}
        >
          <UserPlus size={18} /> New Joiners{" "}
          <span className="count">{joiners.length}</span>
        </button>
        <button
          className={`tab ${activeTab === "events" ? "active" : ""}`}
          onClick={() => setActiveTab("events")}
        >
          <Calendar size={18} /> Events{" "}
          <span className="count">{events.length}</span>
        </button>
        <button
          className={`tab ${activeTab === "birthdays" ? "active" : ""}`}
          onClick={() => setActiveTab("birthdays")}
        >
          🎂 Birthdays <span className="count">{birthdays.length}</span>
        </button>
      </div>

      <div className="admin-content">
        {loading && (
          <div className="loading-spinner">
            <div className="spinner"></div>
            <p>Loading...</p>
          </div>
        )}
        {!loading && renderTabContent()}
      </div>

      {/* ===== CREATE/EDIT MODAL (for announcements, joiners, events) ===== */}
      <Modal
        isOpen={showModal}
        onRequestClose={() => setShowModal(false)}
        className="admin-modal"
        overlayClassName="modal-overlay"
      >
        <div className="modal-header">
          <h2>
            {editItem ? "Edit" : "Create"}{" "}
            {activeTab === "announcements"
              ? "News"
              : activeTab === "joiners"
              ? "New Joiner"
              : "Event"}
          </h2>
          <button className="modal-close" onClick={() => setShowModal(false)}>
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="modal-form">
          {/* ---------- ANNOUNCEMENTS FORM ---------- */}
          {activeTab === "announcements" && (
            <>
              <div className="form-group">
                <label>Title *</label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  required
                  placeholder="Enter news title"
                />
              </div>
              <div className="form-group">
                <label>Content *</label>
                <textarea
                  name="content"
                  value={formData.content}
                  onChange={handleInputChange}
                  required
                  rows={5}
                  placeholder="Write news content..."
                />
              </div>
              <div className="form-group">
                <label>Upload Files (Images, PDF, Word, Excel)</label>
                <div className="file-upload">
                  <input
                    type="file"
                    name="files"
                    onChange={handleInputChange}
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                    multiple
                  />
                  <div className="file-upload-label">
                    <Upload size={18} />
                    <span>
                      {formData.files.length > 0
                        ? `${formData.files.length} file(s) selected`
                        : "Choose files"}
                    </span>
                  </div>
                </div>
                <p className="file-hint">Max 10MB per file. Multiple files allowed.</p>
              </div>

              {previews.length > 0 && (
                <div className="preview-section">
                  <h4>Selected Files:</h4>
                  <div className="preview-grid">
                    {previews.map((preview, idx) => (
                      <div key={idx} className="preview-item">
                        {preview.type === "image" ? (
                          <div className="image-preview">
                            <img
                              src={preview.url}
                              alt="Preview"
                              className="preview-img"
                            />
                            <span className="file-name">{preview.name}</span>
                          </div>
                        ) : (
                          <div className="file-preview">
                            <div className="file-icon">{preview.icon}</div>
                            <div className="file-info">
                              <div className="file-name">{preview.name}</div>
                              <div className="file-size">{preview.size}</div>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          {/* ---------- JOINERS FORM ---------- */}
          {activeTab === "joiners" && (
            <>
              <div className="form-row">
                <div className="form-group">
                  <label>Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Employee ID *</label>
                  <input
                    type="text"
                    name="employeeId"
                    value={formData.employeeId}
                    onChange={handleInputChange}
                    required
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Department *</label>
                  <input
                    type="text"
                    name="department"
                    value={formData.department}
                    onChange={handleInputChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Designation *</label>
                  <input
                    type="text"
                    name="designation"
                    value={formData.designation}
                    onChange={handleInputChange}
                    required
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Email</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleInputChange}
                  />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleInputChange}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Joining Date *</label>
                <input
                  type="date"
                  name="joiningDate"
                  value={formData.joiningDate}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>Photo</label>
                <div className="file-upload">
                  <input
                    type="file"
                    name="photo"
                    onChange={handleInputChange}
                    accept="image/*"
                  />
                  <div className="file-upload-label">
                    <Upload size={18} />
                    <span>
                      {formData.photo ? formData.photo.name : "Choose photo"}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          {/* ---------- EVENTS FORM ---------- */}
          {activeTab === "events" && (
            <>
              <div className="form-group">
                <label>Event Title *</label>
                <input
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleInputChange}
                  required
                />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows={4}
                />
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Date *</label>
                  <input
                    type="date"
                    name="date"
                    value={formData.date}
                    onChange={handleInputChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Time *</label>
                  <input
                    type="time"
                    name="time"
                    value={formData.time}
                    onChange={handleInputChange}
                    required
                  />
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label>Location *</label>
                  <input
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleInputChange}
                    required
                  />
                </div>
                <div className="form-group">
                  <label>Organizer</label>
                  <input
                    type="text"
                    name="organizer"
                    value={formData.organizer}
                    onChange={handleInputChange}
                  />
                </div>
              </div>
              <div className="form-group">
                <label>Event Type</label>
                <select
                  name="type"
                  value={formData.type}
                  onChange={handleInputChange}
                >
                  <option value="general">General</option>
                  <option value="meeting">Meeting</option>
                  <option value="training">Training</option>
                  <option value="celebration">Celebration</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className="form-group">
                <label>Image (Optional)</label>
                <div className="file-upload">
                  <input
                    type="file"
                    name="image"
                    onChange={handleInputChange}
                    accept="image/*"
                  />
                  <div className="file-upload-label">
                    <Upload size={18} />
                    <span>
                      {formData.image ? formData.image.name : "Choose event image"}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setShowModal(false)}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Save size={18} />
              {loading ? "Saving..." : editItem ? "Update" : "Create"}
            </button>
          </div>
        </form>
      </Modal>

      {/* ===== DELETE CONFIRMATION MODAL ===== */}
      <Modal
        isOpen={!!deleteConfirm}
        onRequestClose={() => setDeleteConfirm(null)}
        className="confirm-modal"
        overlayClassName="modal-overlay"
      >
        <div className="confirm-content">
          <AlertCircle size={48} className="confirm-icon" />
          <h3>Confirm Delete</h3>
          <p>
            Are you sure you want to delete this{" "}
            {deleteConfirm?.type === "birthday"
              ? "birthday"
              : deleteConfirm?.type === "announcement"
              ? "news"
              : deleteConfirm?.type === "joiner"
              ? "joiner"
              : "event"}
            ?
          </p>
          <p className="confirm-name">
            {deleteConfirm?.item?.title || deleteConfirm?.item?.name}
          </p>
          <div className="confirm-actions">
            <button
              className="btn btn-secondary"
              onClick={() => setDeleteConfirm(null)}
            >
              Cancel
            </button>
            <button
              className="btn btn-danger"
              onClick={() => {
                if (deleteConfirm?.type === "birthday") {
                  handleDeleteBirthday(deleteConfirm.item._id);
                } else {
                  handleDelete(deleteConfirm.item);
                }
              }}
            >
              <Trash2 size={16} /> Delete
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminPage;