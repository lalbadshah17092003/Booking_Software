import React, { useState, useEffect } from "react";
import {
  Box,
  Typography,
  Table,
  TableHead,
  TableRow,
  TableCell,
  TableBody,
  Paper,
  TableContainer,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Snackbar,
  Alert,
  Button,
  Chip,
  Grid,
  IconButton,
  Tooltip,
  CircularProgress,
  Card,
  CardMedia,
  CardContent,
  CardActionArea,
} from "@mui/material";

import {
  Edit,
  Cancel,
  CheckCircle,
  VideoCall,
  EventNote,
} from "@mui/icons-material";
import adminRoomImg from "../styles/AUM_0334.JPG";
import qaRoomImg from "../styles/QA_conference.jpg";
import qaTrainingImg from "../styles/QA_Training.jpg";
import axios from "axios";
import "./MyBookings.css";

const MyBookings = () => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [snackbar, setSnackbar] = useState({
    open: false,
    message: "",
    severity: "success",
  });
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [roomModalOpen, setRoomModalOpen] = useState(false);
  const [room, setRoom] = useState("");
  const [currentBooking, setCurrentBooking] = useState(null);
  const [updatedData, setUpdatedData] = useState({
    room: "",
    date: "",
    startTime: "",
    endTime: "",
  });
  const [conflictDetails, setConflictDetails] = useState(null);

  const roomOptions = [
    { name: "Admin Conference Room", image: adminRoomImg },
    { name: "QA Conference Room", image: qaRoomImg },
    { name: "QA Training Room", image: qaTrainingImg },
  ];
  useEffect(() => {
    const fetchBookings = async () => {
      try {
        const token = sessionStorage.getItem("token");

        if (!token) {
          throw new Error("No token found");
        }

        const response = await axios.get(
          "https://apodashboard:5050/api/booking/my-booking",
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );

        setBookings(response.data);
      } catch (error) {
        console.error(error);
        handleSnackbar("Failed to fetch your bookings.", "error");
      } finally {
        setLoading(false);
      }
    };

    fetchBookings();
  }, []);
  const handleSnackbar = (message, severity = "success") => {
    setSnackbar({ open: true, message, severity });
  };

  const handleCloseSnackbar = () => {
    setSnackbar({ ...snackbar, open: false });
  };

  const getStatusChip = (status) => {
    const statusConfig = {
      pending: { color: "warning", className: "status-pending" },
      ongoing: { color: "info", className: "status-ongoing" },
      completed: { color: "secondary", className: "status-completed" },
      cancelled: { color: "error", className: "status-cancelled" },
      approved: { color: "success", className: "status-approved" },
    };

    const config = statusConfig[status] || { color: "default", className: "" };

    return (
      <Chip
        label={status}
        color={config.color}
        size="small"
        className={`status-chip ${config.className}`}
      />
    );
  };

  const handleEdit = (booking) => {
    setCurrentBooking(booking);
    setRoom(booking.room);
    setUpdatedData({
      room: booking.room,
      date: booking.date,
      startTime: booking.startTime,
      endTime: booking.endTime,
    });
    setEditDialogOpen(true);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setUpdatedData((prev) => ({ ...prev, [name]: value }));
  };

  const validateTime = () => {
    setConflictDetails(null);
    const now = new Date();
    const todayDate = now.toISOString().split("T")[0];
    const { date, startTime, endTime } = updatedData;

    if (!startTime || !endTime) return false;

    const start = new Date(`${date}T${startTime}`);
    const end = new Date(`${date}T${endTime}`);

    if (start >= end) {
      setConflictDetails({
        message: "Start time must be before end time.",
      });
      return false;
    }

    if (date < todayDate || (date === todayDate && start < now)) {
      setConflictDetails({
        message: "You cannot set a booking in the past. Please change the meeting time.",
      });
      return false;
    }

    const conflict = bookings.find((b) => {
      if (
        b._id === currentBooking._id ||
        b.status === "cancelled" ||
        b.room !== room ||
        b.date !== date
      )
        return false;
      const bStart = new Date(`${b.date}T${b.startTime}`);
      const bEnd = new Date(`${b.date}T${b.endTime}`);
      return start < bEnd && end > bStart;
    });

    if (conflict) {
      setConflictDetails({
        message: "This time slot conflicts with an existing booking.",
        room: conflict.room,
        date: conflict.date,
        startTime: conflict.startTime,
        endTime: conflict.endTime,
      });
      return false;
    }

    return true;
  };

  const handleUpdate = async () => {
    if (!validateTime()) return;

    try {
      const token = sessionStorage.getItem("token");
      await axios.put(
        `https://apodashboard:5050/update-byuser/${currentBooking._id}`,
        {
          ...updatedData,
          room,
        },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      setBookings((prev) =>
        prev.map((b) => (b._id === currentBooking._id ? { ...b, ...updatedData, room } : b))
      );
      setEditDialogOpen(false);
      handleSnackbar("Booking updated successfully");
    } catch (error) {
      const msg = error.response?.data?.message || error.response?.data || error.message || "Failed to update booking.";
      handleSnackbar(msg, "error");
    }
  };

  const handleCancel = async (bookingId) => {
    try {
      const token = sessionStorage.getItem("token");
      await axios.put(
        `https://apodashboard:5050/api/booking/${bookingId}`,
        { status: "cancelled" },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      setBookings((prev) =>
        prev.map((b) =>
          b._id === bookingId ? { ...b, status: "cancelled" } : b
        )
      );
      handleSnackbar("Booking cancelled");
    } catch (error) {
      const msg = error.response?.data?.message || error.response?.data || error.message || "Failed to cancel booking.";
      handleSnackbar(msg, "error");
    }
  };

  const handleCloseBooking = async (bookingId) => {
    try {
      const token = sessionStorage.getItem("token");
      await axios.post(
        "https://apodashboard:5050/api/booking/close",
        { bookingId },
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      setBookings((prev) =>
        prev.map((b) =>
          b._id === bookingId ? { ...b, status: "completed" } : b
        )
      );
      handleSnackbar("Booking marked as completed");
    } catch {
      handleSnackbar("Failed to complete booking.", "error");
    }
  };

  const handleJoinMeeting = (meetingLink) => {
    if (meetingLink) {
      window.open(meetingLink, "_blank");
    } else {
      handleSnackbar("Meeting link not available", "error");
    }
  };

  return (
    <Box className="my-bookings-container">
      <Box className="my-bookings-header">
        <Typography variant="h4">📅 My Bookings</Typography>
      </Box>

      {loading ? (
        <Box className="loading-container">
          <CircularProgress className="loading-spinner" size={60} />
        </Box>
      ) : bookings.length === 0 ? (
        <Box className="empty-state">
          <EventNote className="empty-state-icon" />
          <Typography className="empty-state-text">
            📭 No bookings found.
          </Typography>
        </Box>
      ) : (
        <TableContainer component={Paper} className="my-bookings-table">
          <Table>
            <TableHead sx={{ backgroundColor: "#f9f9f9" }}>
              <TableRow>
                <TableCell>Room</TableCell>
                <TableCell>Date</TableCell>
                <TableCell>Start</TableCell>
                <TableCell>End</TableCell>
                <TableCell>Meeting Type</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {bookings.map((booking) => (
                <TableRow key={booking._id}>
                  <TableCell>{booking.room}</TableCell>
                  <TableCell>{booking.date}</TableCell>
                  <TableCell>{booking.startTime}</TableCell>
                  <TableCell>{booking.endTime}</TableCell>
                  <TableCell>{booking.meetingType}</TableCell>
                  <TableCell>{getStatusChip(booking.status)}</TableCell>
                  <TableCell>
                    {booking.status === "pending" && (
                      <>
                        <Tooltip title="Edit">
                          <IconButton
                            size="small"
                            onClick={() => handleEdit(booking)}
                            className="action-button"
                            sx={{ color: "#667eea" }}
                          >
                            <Edit />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Cancel">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={() => handleCancel(booking._id)}
                            className="action-button"
                          >
                            <Cancel />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                    {booking.status === "approved" &&
                      booking.meetingType === "Microsoft Teams" &&
                      booking.meetingLink && (
                        <Tooltip title="Join Teams Meeting">
                          <Button
                            size="small"
                            onClick={() =>
                              handleJoinMeeting(booking.meetingLink)
                            }
                            className="join-meeting-button"
                            startIcon={<VideoCall />}
                          >
                            Join
                          </Button>
                        </Tooltip>
                      )}
                    {booking.status === "ongoing" && (
                      <>
                        {booking.meetingLink && (
                          <Tooltip title="Join Meeting">
                            <Button
                              size="small"
                              onClick={() => handleJoinMeeting(booking.meetingLink)}
                              className="join-meeting-button"
                              startIcon={<VideoCall />}
                            >
                              Join
                            </Button>
                          </Tooltip>
                        )}
                        <Tooltip title="Complete">
                          <IconButton
                            size="small"
                            color="success"
                            onClick={() => handleCloseBooking(booking._id)}
                            className="action-button"
                          >
                            <CheckCircle />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Edit Booking Dialog */}
      <Dialog
        open={editDialogOpen}
        onClose={() => {
          setEditDialogOpen(false);
          setConflictDetails(null);
        }}
        fullWidth
        maxWidth="sm"
        className="booking-dialog"
      >
        <DialogTitle>Edit Booking</DialogTitle>
        <DialogContent>
          {conflictDetails && (
            <div className="conflict-banner">
              <span className="msg-icon" role="img" aria-label="Conflict">⚠️</span>
              <span>
                {conflictDetails.message}
                {conflictDetails.room && (
                  <>
                    <br />
                    <b>Room:</b> {conflictDetails.room} <b>Date:</b> {conflictDetails.date} <b>Time:</b> {conflictDetails.startTime} - {conflictDetails.endTime}
                  </>
                )}
              </span>
            </div>
          )}
          <TextField
            label="Room"
            value={room}
            onClick={() => setRoomModalOpen(true)}
            fullWidth
            margin="normal"
            InputProps={{ readOnly: true }}
          />
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6}>
              <TextField
                type="date"
                name="date"
                label="Date"
                fullWidth
                margin="normal"
                InputProps={{
                  inputProps: {
                    min: new Date().toISOString().split("T")[0], // disables past dates
                  },
                }}
                InputLabelProps={{ shrink: true }}
                value={updatedData.date}
                onChange={handleInputChange}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                type="time"
                name="startTime"
                label="Start Time"
                fullWidth
                margin="normal"
                InputLabelProps={{ shrink: true }}
                value={updatedData.startTime}
                onChange={handleInputChange}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                type="time"
                name="endTime"
                label="End Time"
                fullWidth
                margin="normal"
                InputLabelProps={{ shrink: true }}
                value={updatedData.endTime}
                onChange={handleInputChange}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => {
            setEditDialogOpen(false);
            setConflictDetails(null);
          }}>Cancel</Button>
          <Button variant="contained" onClick={handleUpdate} disabled={!!conflictDetails}>
            Save
          </Button>
        </DialogActions>
      </Dialog>

      {/* Room Selection Dialog */}
      <Dialog
        open={roomModalOpen}
        onClose={() => setRoomModalOpen(false)}
        maxWidth="md"
        fullWidth
        className="booking-dialog"
      >
        <DialogTitle>Select a Room</DialogTitle>
        <DialogContent>
          <Grid container spacing={2}>
            {roomOptions.map((option) => (
              <Grid item xs={12} sm={6} md={4} key={option.name}>
                <Card
                  className={`room-card ${room === option.name ? "selected" : ""}`}
                >
                  <CardActionArea
                    onClick={() => {
                      setRoom(option.name);
                      setRoomModalOpen(false);
                    }}
                  >
                    <CardMedia
                      component="img"
                      height="140"
                      image={option.image}
                      alt={option.name}
                    />
                    <CardContent>
                      <Typography variant="h6" align="center">
                        {option.name}
                      </Typography>
                    </CardContent>
                  </CardActionArea>
                </Card>
              </Grid>
            ))}
          </Grid>
        </DialogContent>
      </Dialog>

      {/* Snackbar */}
      <Snackbar
        open={snackbar.open}
        autoHideDuration={4000}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        className="custom-snackbar"
      >
        <Alert
          severity={snackbar.severity}
          variant="filled"
          onClose={handleCloseSnackbar}
          sx={{
            width: "100%",
            backgroundColor: "transparent",
            boxShadow: "none",
            color: "inherit",
          }}
        >
          {snackbar.message}
        </Alert>
      </Snackbar>
    </Box>
  );
};

export default MyBookings;
