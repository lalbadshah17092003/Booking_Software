/* eslint-disable no-undef */
import React, { useEffect, useState } from "react";
import axios from "axios";
import "./Approval.css";
import { jwtDecode } from "jwt-decode";
import { useMsal } from "@azure/msal-react";
import { loginRequest } from "../../authConfig";
import { Snackbar, Alert } from "@mui/material";
const extractErrorMessage = (error, fallback = "An error occurred.") => {
  if (error.response?.data?.message) return error.response.data.message;
  if (error.message) return error.message;
  return fallback;
};

const Approval = () => {
  const [bookings, setBookings] = useState([]);
  const [editMode, setEditMode] = useState(false);
  const [currentBooking, setCurrentBooking] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [updatedData, setUpdatedData] = useState({
    room: "",
    date: "",
    startTime: "",
    endTime: "",
  });

  const [filter, setFilter] = useState({
    room: "",
    date: new Date().toISOString().split("T")[0], // today's date in YYYY-MM-DD
    status: "pending",
  });


  const [showConfirmation, setShowConfirmation] = useState(false);
  const [actionType, setActionType] = useState("");
  const [bookingToConfirm, setBookingToConfirm] = useState(null);
  const [remark, setRemark] = useState("");
  const [approvedBy, setApprovedBy] = useState("");
  const [declinedBy, setDeclinedBy] = useState("");
  const [flippedCards, setFlippedCards] = useState(new Set());
  const [sortField, setSortField] = useState("date");
  const [sortOrder, setSortOrder] = useState("asc");
  const { instance, accounts } = useMsal();
  const [loadingActionId, setLoadingActionId] = useState(null); // For approve/decline
  const [loadingEditId, setLoadingEditId] = useState(null); // For edit/update

  const [processing, setProcessing] = useState(false);
  const [loadingApprovalId, setLoadingApprovalId] = useState(null);
  const [loadingUpdate, setLoadingUpdate] = useState(false);
  const [approvalConfirmation, setApprovalConfirmation] = useState({
    show: false,
    booking: null,
    status: null,
  });

  useEffect(() => {
    const fetchBookings = async () => {
      const response = await axios.get(
        "https://apodashboard:5050/api/booking"
      );
      setBookings(response.data);
    };
    fetchBookings();
  }, []);

  // Handle remark change
  const handleRemarkChange = (e) => {
    setRemark(e.target.value);
  };

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilter((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSort = (field) => {
    if (sortField === field) {
      setSortOrder(sortOrder === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const handleLogin = async () => {
    try {
      await instance.loginPopup(loginRequest);
      alert("✅ Login successful!");
    } catch (e) {
      console.error(e);
    }
  };

  // Flip card functionality
  const handleCardFlip = (bookingId) => {
    setFlippedCards((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(bookingId)) {
        newSet.delete(bookingId);
      } else {
        newSet.add(bookingId);
      }
      return newSet;
    });
  };
  // Helper: Check for booking conflict (client-side)
  const hasConflict = (room, date, startTime, endTime, excludeId = null) => {
    const conflict = bookings.some((b) => {
      if (b.status !== "approved" && b.status !== "ongoing") return false;
      if (excludeId && b._id === excludeId) return false;
      if (b.room !== room || b.date !== date) return false;

      const bStart = new Date(`${b.date}T${b.startTime}`);
      const bEnd = new Date(`${b.date}T${b.endTime}`);
      const newStart = new Date(`${date}T${startTime}`);
      const newEnd = new Date(`${date}T${endTime}`);

      return newStart < bEnd && newEnd > bStart;
    });

    if (conflict) {
      setErrorMessage(
        "⚠️ Conflict detected: selected time overlaps with another approved/ongoing booking."
      );
    }
    return conflict;
  };

  const handleStatusChange = async (id, status, booking) => {
    // For approvals → show confirmation popup
    if (status === "approved") {
      if (
        hasConflict(
          booking.room,
          booking.date,
          booking.startTime,
          booking.endTime,
          id
        )
      ) {
        setErrorMessage(
          "Cannot approve: selected slot conflicts with another booking."
        );
        return;
      }
      setApprovalConfirmation({ show: true, booking, status });
      return;
    }

    // For declines → simple confirmation
    setActionType("statusChange");
    setBookingToConfirm({ id, status });
    setShowConfirmation(true);
  };

  const handleApprovalCancel = () => {
    setApprovalConfirmation({ show: false, booking: null, status: null });
  };

  const handleGeneralConfirm = async () => {
    setProcessing(true);
    const { id, status } = bookingToConfirm;
    const token = sessionStorage.getItem("token");

    try {
      await axios.put(
        `https://apodashboard:5050/api/booking/${id}`,
        {
          status: status,
          declinedBy: status === "declined" ? declinedBy : undefined,
          remark,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const updatedBookings = bookings.map((booking) =>
        booking._id === id ? { ...booking, status: status, remark } : booking
      );
      setBookings(updatedBookings);
      setRemark("");
      setSuccessMessage(`Booking ${status} successfully!`);
      setTimeout(() => setSuccessMessage(""), 2500);
    } catch (err) {
      if (err.response && err.response.data) {
        setErrorMessage(
          err.response.data.message || `Failed to ${status} booking.`
        );
      } else {
        setErrorMessage(`Failed to ${status} booking.`);
      }
    } finally {
      setShowConfirmation(false);
      setBookingToConfirm(null);
      setActionType("");
      setProcessing(false);
      setLoadingActionId(null);
    }
  };

  const handleEdit = (booking) => {
    setEditMode(true);
    setCurrentBooking(booking);
    setRemark(booking.remark || "");
    setUpdatedData({
      room: booking.room,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
    });
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setUpdatedData((prevData) => ({
      ...prevData,
      [name]: value,
    }));
  };

  const handleCloseEditForm = () => {
    setEditMode(false);
  };

  const handleApprovalConfirm = async () => {
    setProcessing(true);
    const { booking, status } = approvalConfirmation;
    const id = booking._id;

    console.log(`🟡 Attempting to approve booking ID: ${id}`);

    if (
      hasConflict(
        booking.room,
        booking.date,
        booking.startTime,
        booking.endTime,
        id
      )
    ) {
      console.warn("⚠️ Conflict detected, approval aborted.");
      setErrorMessage(
        "Cannot approve: time slot conflicts with another approved/ongoing booking."
      );
      setApprovalConfirmation({ show: false, booking: null, status: null });
      return;
    }

    const adminToken = sessionStorage.getItem("token");
    if (!adminToken) {
      console.error("❌ No admin token found in sessionStorage.");
      alert("❌ Admin token missing. Please log in again.");
      return;
    }

    let msGraphToken = null;

    try {
      // ✅ Always acquire token (for Teams + Offline)
      console.log("🔵 Acquiring Microsoft Graph token...");
      if (!accounts || accounts.length === 0) {
        alert("Please sign in with Microsoft first!");
        console.error("❌ No Microsoft account logged in.");
        return;
      }

      try {
        const tokenResponse = await instance.acquireTokenSilent({
          ...loginRequest,
          account: accounts[0],
        });
        msGraphToken = tokenResponse.accessToken;
        console.log("✅ MS Graph token acquired silently.");
      } catch (silentError) {
        console.warn("Silent token failed, trying popup...");
        const popupResponse = await instance.acquireTokenPopup(loginRequest);
        msGraphToken = popupResponse.accessToken;
        console.log("✅ MS Graph token acquired via popup.");
      }

      console.log(
        "📤 Sending approval to backend with token:",
        msGraphToken ? "✅ Present" : "❌ Missing"
      );

      // ✅ Send to backend
      const res = await axios.put(
        `https://apodashboard:5050/api/booking/${id}`,
        {
          status: "approved",
          remark,
          msGraphToken,
        },
        {
          headers: {
            Authorization: `Bearer ${adminToken}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (res.data.teamsLinkCreated) {
        console.log(
          "✅ Teams meeting link created:",
          res.data.booking.meetingLink
        );
        setSuccessMessage(`Booking Approved! Teams link created.`);
      } else {
        console.log("✅ Outlook calendar event created successfully.");
        setSuccessMessage("Booking Approved! Added to Outlook Calendar.");
      }

      setBookings((prev) =>
        prev.map((b) => (b._id === id ? res.data.booking : b))
      );
      console.log(`✅ Booking ID ${id} approved successfully.`);
    } catch (error) {
      console.error(
        "❌ Approval error:",
        error.response?.data || error.message
      );
      setErrorMessage(extractErrorMessage(error, "Approval failed."));
    } finally {
      setApprovalConfirmation({ show: false, booking: null, status: null });
      setLoadingApprovalId(null);
      setProcessing(false);
      setLoadingActionId(null);
    }
  };

  const handleUpdate = async () => {
    setProcessing(true);
    const { room, date, startTime, endTime } = updatedData;
    const meetingType = currentBooking?.meetingType;

    console.log(`🟢 Updating booking ID: ${currentBooking?._id}`);

    if (!room || !date || !startTime || !endTime) {
      setErrorMessage("All fields are required!");
      console.warn("⚠️ Missing required fields.");
      return;
    }

    const now = new Date();
    const startDateTime = new Date(`${date}T${startTime}`);
    const endDateTime = new Date(`${date}T${endTime}`);

    if (startDateTime < now) {
      setErrorMessage("Cannot book a past time.");
      return;
    }

    if (endDateTime <= startDateTime) {
      setErrorMessage("End time must be after start time.");
      return;
    }

    if (hasConflict(room, date, startTime, endTime, currentBooking._id)) {
      setErrorMessage(
        "⚠️ Cannot update: selected time conflicts with another approved/ongoing booking."
      );
      setLoadingUpdate(false);
      setProcessing(false);
      return;
    }

    const adminToken = sessionStorage.getItem("token");
    if (!adminToken) {
      console.error("❌ No admin token found.");
      setErrorMessage("Please log in as admin again.");
      return;
    }

    setLoadingUpdate(true);
    let msGraphToken = null;

    try {
      // ✅ Get Microsoft Graph token if Teams or Offline
      if (meetingType === "Microsoft Teams" || meetingType === "Offline") {
        console.log(`🔵 Acquiring MS Graph token for ${meetingType} update...`);
        if (!accounts || accounts.length === 0) {
          setErrorMessage("Please sign in with Microsoft first.");
          return;
        }

        try {
          const tokenResponse = await instance.acquireTokenSilent({
            ...loginRequest,
            account: accounts[0],
          });
          msGraphToken = tokenResponse.accessToken;
          console.log("✅ MS Graph token acquired silently.");
        } catch (silentError) {
          console.warn("Silent token failed, trying popup...");
          const popupResponse = await instance.acquireTokenPopup(loginRequest);
          msGraphToken = popupResponse.accessToken;
          console.log("✅ MS Graph token acquired via popup.");
        }
      }

      // ✅ Send request to backend
      console.log("🚀 Sending update request to backend...");
      const res = await axios.put(
        `https://apodashboard:5050/api/booking/update/${currentBooking._id}`,
        {
          ...updatedData,
          remark,
          status: "approved",
          meetingType,
          msGraphToken,
        },
        { headers: { Authorization: `Bearer ${adminToken}` } }
      );

      const updatedBooking = res.data;

      setBookings((prev) =>
        prev.map((b) =>
          b._id === currentBooking._id
            ? {
              ...b,
              ...updatedData,
              remark,
              status: "approved",
              meetingLink: updatedBooking.meetingLink,
            }
            : b
        )
      );

      console.log(
        `✅ Booking updated successfully. Meeting link: ${updatedBooking.meetingLink || "N/A"}`
      );

      if (updatedBooking.meetingLink) {
        setSuccessMessage(`Teams link created: ${updatedBooking.meetingLink}`);
      } else {
        setSuccessMessage(
          "Booking updated & added to Outlook Calendar successfully."
        );
      }
    } catch (error) {
      console.error("❌ Update error:", error.response?.data || error.message);
      setErrorMessage(extractErrorMessage(error, "Failed to update booking."));
    } finally {
      setLoadingUpdate(false);
      setEditMode(false);
      setProcessing(false);
    }
  };

  const handleClose = async (bookingId) => {
    setProcessing(true);
    try {
      const token = sessionStorage.getItem("token");
      await axios.put(
        `https://apodashboard:5050/api/booking/${bookingId}`,
        {
          status: "completed",
          remark: "Manually completed by admin",
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      const updatedBookings = bookings.map((booking) =>
        booking._id === bookingId
          ? { ...booking, status: "completed" }
          : booking
      );
      setBookings(updatedBookings);
    } catch (err) {
      setErrorMessage("Failed to complete booking.");
    } finally {
      setProcessing(false);
    }
  };

  const handleCancel = () => {
    setErrorMessage("");
    setShowConfirmation(false);
  };

  const getLoggedInUser = () => {
    const token = sessionStorage.getItem("token");
    if (token) {
      return jwtDecode(token);
    }
    return null;
  };

  useEffect(() => {
    const loggedInUser = getLoggedInUser();
    if (loggedInUser) {
      setApprovedBy(loggedInUser.employeeId);
      setDeclinedBy(loggedInUser.employeeId);
    }
  }, []);

  const filteredBookings = bookings.filter((booking) => {
    const matchesRoom = booking.room
      .toLowerCase()
      .includes(filter.room.toLowerCase());
    const matchesDate = filter.date ? booking.date === filter.date : true;
    const matchesStatus = filter.status
      ? booking.status === filter.status
      : true;
    return matchesRoom && matchesDate && matchesStatus;
  });

  const getStatusColor = (status) => {
    const statusColors = {
      pending: "#ffc107",
      approved: "#28a745",
      declined: "#dc3545",
      cancelled: "#6c757d",
      closed: "#343a40",
      completed: "#17a2b8",
      ongoing: "#007bff",
    };
    return statusColors[status] || "#6c757d";
  };

  const formatTime = (time) => {
    return time ? time.substring(0, 5) : "";
  };

  // Sort bookings before rendering
  const sortedBookings = [...filteredBookings].sort((a, b) => {
    let aValue = a[sortField];
    let bValue = b[sortField];
    if (sortField === "date") {
      aValue = new Date(aValue);
      bValue = new Date(bValue);
    }
    if (aValue < bValue) return sortOrder === "asc" ? -1 : 1;
    if (aValue > bValue) return sortOrder === "asc" ? 1 : -1;
    return 0;
  });

  return (
    <div className="main-content">
      {/* Show login status */}
      <div
        style={{
          marginBottom: 20,
          padding: 10,
          backgroundColor: accounts.length > 0 ? "#e8f5e8" : "#ffe8e8",
          borderRadius: 5,
        }}
      >
        <strong>Microsoft Status:</strong>{" "}
        {accounts.length > 0
          ? `✅ Signed in as ${accounts[0].name}`
          : "❌ Not signed in with Microsoft"}
      </div>
      {accounts.length === 0 ? (
        <div style={{ marginBottom: 20 }}>
          <p>You need to sign in with Microsoft to approve Teams meetings.</p>
          <button
            onClick={handleLogin}
            style={{
              padding: "10px 20px",
              backgroundColor: "#0078d4",
              color: "white",
              border: "none",
              borderRadius: 5,
              cursor: "pointer",
            }}
          >
            Sign in with Microsoft
          </button>
        </div>
      ) : (
        <div></div>
      )}

      <div className="filter-container">
        <label>
          <b>Room:</b>
          <select
            name="room"
            placeholder="Filter by Room"
            value={filter.room}
            onChange={handleFilterChange}
          >
            <option value="">Select Room</option>
            <option value="Admin Conference Room">Admin Conference Room</option>
            <option value="QA Conference Room">QA Conference Room</option>
            <option value="QA Training Room">QA Training Room</option>
            <option value="Meeting Room 1">Meeting Room 1</option>
            <option value="Meeting Room 2">Meeting Room 2</option>
          </select>
        </label>
        <label>
          <b>Date:</b>
          <input
            type="date"
            name="date"
            value={filter.date}
            onChange={handleFilterChange}
          />
        </label>
        <label>
          <b>Status:</b>
          <select
            type="text"
            name="status"
            value={filter.status}
            onChange={handleFilterChange}
          >
            <option value="">Select Status</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="declined">Declined</option>
            <option value="cancelled">Cancelled</option>
            <option value="closed">Closed</option>
            <option value="completed">Completed</option>
            <option value="ongoing">Ongoing</option>
          </select>
        </label>
        <label>
          <b>Sort </b>

          <button
            type="button"
            className={`sort-btn ${sortOrder}`}
            onClick={() => handleSort(sortField)}
            title={`Sort ${sortOrder === "asc" ? "Descending" : "Ascending"}`}
          >
            {sortOrder === "asc" ? "⬆️" : "⬇️"}
          </button>
        </label>
      </div>

      <div className="approval-page">
        <div className="flip-cards-container">
          {sortedBookings.map((booking) => (
            <div
              key={booking._id}
              className={`flip-card ${flippedCards.has(booking._id) ? "flipped" : ""}`}
            >
              {/* Front Side - Important Details */}
              <div className="flip-card-front">
                <div className="floating-elements">
                  <div className="floating-element"></div>
                  <div className="floating-element"></div>
                  <div className="floating-element"></div>
                </div>

                <div
                  className="status-badge"
                  style={{ backgroundColor: getStatusColor(booking.status) }}
                >
                  {booking.status.toUpperCase()}
                </div>

                <div className="front-content">
                  <div className="employee-info">
                    <div className="profile-avatar">
                      {booking.empName &&
                        booking.empName
                          .split(" ")
                          .map((n) => n[0])
                          .join("")
                          .substring(0, 2)
                          .toUpperCase()}
                    </div>
                    <div>
                      <h3 className="employee-name1">{booking.empName}</h3>
                      <p className="employee-id1">ID: {booking.employeeId}</p>
                    </div>
                  </div>

                  <div className="booking-info">
                    <div className="room-time">
                      <span className="room-name1">{booking.room}</span>
                      <span className="bullet-separator">•</span>
                      <span className="booking-time">
                        {formatTime(booking.startTime)} -{" "}
                        {formatTime(booking.endTime)}
                      </span>
                    </div>
                    <p className="booking-date">{booking.date}</p>
                  </div>
                </div>
                <div className="action-buttons">
                  {booking.status !== "closed" &&
                    booking.status !== "completed" &&
                    new Date() <
                    new Date(`${booking.date}T${booking.endTime}`) && (
                      <>
                        <button
                          onClick={() => {
                            setLoadingActionId(booking._id);
                            handleStatusChange(
                              booking._id,
                              "approved",
                              booking
                            );
                          }}
                          className="action-btn approve-btn"
                          disabled={
                            booking.status === "approved" ||
                            booking.status === "ongoing" ||
                            loadingActionId === booking._id
                          }
                        >
                          {loadingActionId === booking._id ? (
                            <span
                              className="spinner-approve"
                              style={{
                                display: "inline-block",
                                verticalAlign: "middle",
                                marginRight: 8,
                                width: 18,
                                height: 18,
                                border: "3px solid #fff",
                                borderTop: "3px solid #28a745",
                                borderRadius: "50%",
                                animation: "spin 1s linear infinite",
                              }}
                            ></span>
                          ) : (
                            "✅"
                          )}{" "}
                          Approve
                        </button>
                        <button
                          onClick={() => {
                            setLoadingActionId(booking._id);
                            handleStatusChange(
                              booking._id,
                              "declined",
                              booking
                            );
                          }}
                          className="action-btn decline-btn"
                          disabled={
                            booking.status === "declined" ||
                            booking.status === "ongoing" ||
                            loadingActionId === booking._id
                          }
                        >
                          {loadingActionId === booking._id ? (
                            <span
                              className="spinner-approve"
                              style={{
                                display: "inline-block",
                                verticalAlign: "middle",
                                marginRight: 8,
                                width: 18,
                                height: 18,
                                border: "3px solid #fff",
                                borderTop: "3px solid #dc3545",
                                borderRadius: "50%",
                                animation: "spin 1s linear infinite",
                              }}
                            ></span>
                          ) : (
                            "❌"
                          )}{" "}
                          Decline
                        </button>

                        <button
                          onClick={() => handleEdit(booking)}
                          className="action-btn edit-btn"
                          disabled={
                            booking.status === "completed" ||
                            booking.status === "closed" ||
                            booking.status === "ongoing"
                          }
                        >
                          ✏️ Edit
                        </button>
                        {booking.status === "ongoing" && (
                          <button
                            onClick={() => handleClose(booking._id)}
                            className="action-btn complete-btn"
                            disabled={
                              booking.status === "completed" ||
                              booking.status === "approved" ||
                              booking.status === "declined"
                            }
                          >
                            ✅ Complete
                          </button>
                        )}
                      </>
                    )}
                </div>
              </div>

              {/* Back Side - Detailed Information */}
              <div className="flip-card-back">
                <div className="back-content">
                  {/* Contact Information */}
                  <div className="info-section">
                    <h4>📧 Contact Information</h4>
                    <div className="contact-details">
                      <p>
                        <strong>Email:</strong> {booking.email}
                      </p>
                      <div className="cc-section">
                        <strong>CC Emails:</strong>
                        <div className="cc-tags">
                          {Array.isArray(booking.cc) ? (
                            booking.cc.map((email, index) => (
                              <span className="cc-tag" key={index}>
                                {email.trim()}
                              </span>
                            ))
                          ) : typeof booking.cc === "string" &&
                            booking.cc.trim() !== "" ? (
                            booking.cc.split(",").map((email, index) => (
                              <span className="cc-tag" key={index}>
                                {email.trim()}
                              </span>
                            ))
                          ) : (
                            <span className="no-cc">No CC</span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Meeting Details */}
                  <div className="info-section">
                    <h4>📅 Meeting Details</h4>
                    <div className="meeting-details">
                      <p>
                        <strong>Type:</strong>{" "}
                        {booking.meetingType || "Not specified"}
                      </p>
                      <p>
                        <strong>Status:</strong>
                        <span
                          className="status-text"
                          style={{
                            backgroundColor: getStatusColor(booking.status),
                          }}
                        >
                          {booking.status}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Meeting Agenda */}
                  <div className="info-section">
                    <h4>📝 Meeting Agenda</h4>
                    <div className="agenda-box">
                      {booking.ma || "No agenda provided"}
                    </div>
                  </div>

                  {/* Admin Remarks */}
                  {booking.remark && (
                    <div className="info-section">
                      <h4>💬 Admin Remarks</h4>
                      <div className="remarks-box">{booking.remark}</div>
                    </div>
                  )}
                </div>
              </div>

              {/* Click overlay to flip */}
              <div
                className="flip-overlay"
                onClick={() => handleCardFlip(booking._id)}
              ></div>
            </div>
          ))}
        </div>

        {editMode && (
          <div className="edit-form" onClick={handleCloseEditForm}>
            <div className="overlay" />
            <div
              className="edit-form-content"
              onClick={(e) => e.stopPropagation()}
            >
              <h2>Edit Booking</h2>
              <div className="edit-form-row">
                <label>
                  Room:
                  <select
                    name="room"
                    value={updatedData.room}
                    onChange={handleInputChange}
                    required
                  >
                    <option value="">Select Room</option>
                    <option value="Admin Conference Room">
                      Admin Conference Room
                    </option>
                    <option value="QA Conference Room">
                      QA Conference Room
                    </option>
                    <option value="QA Training Room">QA Training Room</option>
                    <option value="Meeting Room 1">Meeting Room 1</option>
                    <option value="Meeting Room 2">Meeting Room 2</option>
                  </select>
                </label>
                <label>
                  Date:
                  <input
                    type="date"
                    name="date"
                    value={updatedData.date}
                    onChange={handleInputChange}
                    required
                  />
                </label>
              </div>
              <div className="edit-form-row">
                <label>
                  Start Time:
                  <input
                    type="time"
                    name="startTime"
                    value={updatedData.startTime}
                    onChange={handleInputChange}
                    required
                  />
                </label>
                <label>
                  End Time:
                  <input
                    type="time"
                    name="endTime"
                    value={updatedData.endTime}
                    onChange={handleInputChange}
                    required
                  />
                </label>
              </div>
              <label>
                Remark:
                <textarea
                  value={remark}
                  onChange={handleRemarkChange}
                  placeholder="Add a remark..."
                  style={{ minHeight: 36, maxHeight: 60 }}
                />
              </label>
              <div className="edit-form-buttons">
                <button
                  onClick={handleCloseEditForm}
                  className="cancel-btn"
                  disabled={loadingUpdate}
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdate}
                  className="update-btn"
                  disabled={loadingUpdate}
                >
                  {loadingUpdate ? (
                    <span
                      className="spinner-approve"
                      style={{
                        display: "inline-block",
                        verticalAlign: "middle",
                        marginRight: 8,
                        width: 18,
                        height: 18,
                        border: "3px solid #fff",
                        borderTop: "3px solid #28a745",
                        borderRadius: "50%",
                        animation: "spin 1s linear infinite",
                      }}
                    ></span>
                  ) : (
                    "Update"
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {showConfirmation && (
          <div className="confirmation-modal fade-in-slide">
            <div className="modal-content glass-modal">
              <div className="modal-icon-title">
                <span className="modal-icon">⚠️</span>
                <h2>Are you sure?</h2>
              </div>
              <p>Once you confirm, the status will be updated.</p>
              <div className="remark-field-group">
                <textarea
                  placeholder=" "
                  value={remark}
                  onChange={handleRemarkChange}
                  className="remark-textarea"
                  required
                  id="remark-textarea"
                />
                <label htmlFor="remark-textarea" className="remark-label">
                  Add a remark...
                </label>
              </div>
              <div className="modal-btn-group">
                <button onClick={handleCancel} className="cancel-btn">
                  Cancel
                </button>
                <button onClick={handleGeneralConfirm} className="confirm-btn">
                  Confirm
                </button>
              </div>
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
        {/* Approval Confirmation Popup */}
        {approvalConfirmation.show && (
          <div className="confirmation-modal fade-in-slide">
            <div className="modal-content glass-modal">
              <div className="modal-icon-title">
                <span className="modal-icon">✅</span>
                <h2>Confirm Approval</h2>
              </div>
              <p>Do you want to approve this meeting?</p>
              <div className="meeting-details-preview">
                <p>
                  <strong>Room:</strong> {approvalConfirmation.booking?.room}
                </p>
                <p>
                  <strong>Date:</strong> {approvalConfirmation.booking?.date}
                </p>
                <p>
                  <strong>Time:</strong>{" "}
                  {formatTime(approvalConfirmation.booking?.startTime)} -{" "}
                  {formatTime(approvalConfirmation.booking?.endTime)}
                </p>
                <p>
                  <strong>Type:</strong>{" "}
                  {approvalConfirmation.booking?.meetingType || "Not specified"}
                </p>
              </div>
              <div className="modal-btn-group">
                <button
                  onClick={handleApprovalCancel}
                  className="cancel-btn"
                  disabled={
                    loadingApprovalId === approvalConfirmation.booking?._id
                  }
                >
                  Cancel
                </button>
                <button
                  onClick={handleApprovalConfirm}
                  className="confirm-btn"
                  disabled={
                    loadingApprovalId === approvalConfirmation.booking?._id
                  }
                >
                  {loadingApprovalId === approvalConfirmation.booking?._id ? (
                    <>
                      <span
                        className="spinner-approve"
                        style={{
                          display: "inline-block",
                          verticalAlign: "middle",
                          marginRight: 8,
                          width: 18,
                          height: 18,
                          border: "3px solid #fff",
                          borderTop: "3px solid #28a745",
                          borderRadius: "50%",
                          animation: "spin 1s linear infinite",
                        }}
                      ></span>
                      Approving...
                    </>
                  ) : (
                    "OK"
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ✅ Modern Toast Notifications */}
      <Snackbar
        open={!!successMessage || !!errorMessage}
        autoHideDuration={4000}
        onClose={() => {
          setSuccessMessage("");
          setErrorMessage("");
        }}
        anchorOrigin={{ vertical: "top", horizontal: "center" }}
        TransitionProps={{ timeout: 300 }}
      >
        <Alert
          onClose={() => {
            setSuccessMessage("");
            setErrorMessage("");
          }}
          severity={successMessage ? "success" : "error"}
          variant="filled"
          sx={{
            background: successMessage
              ? "linear-gradient(135deg, #00b09b, #96c93d)"
              : "linear-gradient(135deg, #ff416c, #ff4b2b)",
            color: "#fff",
            fontWeight: 500,
            fontSize: "1rem",
            boxShadow: "0 8px 32px rgba(0,0,0,0.2)",
            borderRadius: "12px",
            backdropFilter: "blur(10px)",
            textAlign: "center",
            width: "100%",
            maxWidth: "420px",
            padding: "14px 18px",
            letterSpacing: "0.3px",
          }}
          iconMapping={{
            success: <span style={{ fontSize: "1.5rem" }}>🎉</span>,
            error: <span style={{ fontSize: "1.5rem" }}>⚠️</span>,
          }}
        >
          {successMessage || errorMessage}
        </Alert>
      </Snackbar>
    </div>
  );
};

export default Approval;
