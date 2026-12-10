import React, { useEffect, useState } from "react";
import axios from "axios";
import FullCalendar from "@fullcalendar/react";
import dayGridPlugin from "@fullcalendar/daygrid";
import interactionPlugin from "@fullcalendar/interaction";
import timeGridPlugin from "@fullcalendar/timegrid";
import "./MyCalendar.css";

const MyCalendar = () => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({
    room: "",
    date: "",
    title: "" // Added title filter
  });
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [showEventDetails, setShowEventDetails] = useState(false);

  useEffect(() => {
    const fetchBookings = async () => {
      setLoading(true);
      try {
        const response = await axios.get(
          "https://apodashboard:5050/api/booking"
        );

        // Filter bookings by status ("approved" and "ongoing")
        const filteredBookings = response.data.filter(
          (booking) => booking.status === "approved" || booking.status === "ongoing"
        );

        setBookings(filteredBookings);
      } catch (err) {
        console.error("Error fetching bookings", err);
      } finally {
        setLoading(false);
      }
    };

    fetchBookings();
    const interval = setInterval(fetchBookings, 300000); // Fetch every 5 minutes

    return () => clearInterval(interval);
  }, []);

  // Handle filter changes
  const handleFilterChange = (e) => {
    setFilter({
      ...filter,
      [e.target.name]: e.target.value
    });
  };

  // Filter bookings based on room, date, and title
  const filteredBookings = bookings.filter((booking) => {
    const matchesRoom = booking.room
      .toLowerCase()
      .includes(filter.room.toLowerCase());
    const matchesDate = filter.date ? booking.date === filter.date : true;
    const matchesTitle = booking.empName
      .toLowerCase()
      .includes(filter.title.toLowerCase());
    return matchesRoom && matchesDate && matchesTitle;
  });

  // Convert bookings to FullCalendar event format
  const formattedBookings = filteredBookings.map((booking) => ({
    title: booking.empName,
    start: `${booking.date}T${booking.startTime}`,
    end: `${booking.date}T${booking.endTime}`,
    description: booking.ma,
    room: booking.room,
    status: booking.status
  }));

  const handleEventClick = (info) => {
    setSelectedEvent({
      title: info.event.title,
      room: info.event.extendedProps.room,
      description: info.event.extendedProps.description,
      startTime: info.event.start.toLocaleString(),
      endTime: info.event.end.toLocaleString(),
      status: info.event.extendedProps.status
    });
    setShowEventDetails(true);
  };

  const handleCloseEventDetails = () => {
    setShowEventDetails(false);
  };

  const makePopupDraggable = (e) => {
    const popup = document.getElementById("event-details-popup");
    let offsetX = e.clientX - popup.getBoundingClientRect().left;
    let offsetY = e.clientY - popup.getBoundingClientRect().top;

    const handleMouseMove = (moveEvent) => {
      popup.style.left = `${moveEvent.clientX - offsetX}px`;
      popup.style.top = `${moveEvent.clientY - offsetY}px`;
    };

    const handleMouseUp = () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  };

  return (
    <div>
      {loading ? (
        <div className="loading">Loading...</div>
      ) : (
        <div className="calendar-container">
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
                <option value="Admin Conference Room">
                  Admin Conference Room
                </option>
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
          </div>
          <FullCalendar
            plugins={[dayGridPlugin, interactionPlugin, timeGridPlugin]}
            initialView="timeGridWeek"
            events={formattedBookings}
            headerToolbar={{
              left: "prev,next today",
              center: "title",
              right: "timeGridWeek,timeGridDay,dayGridMonth"
            }}
            eventClick={handleEventClick}
          />
        </div>
      )}

      {showEventDetails && selectedEvent && (
        <div
          id="event-details-popup"
          className={`event-details-popup ${selectedEvent.status.toLowerCase()} ${selectedEvent.status === "ongoing" ? "ongoing-event" : ""}`}
          onMouseDown={makePopupDraggable}
        >
          <div className="event-details-header">
            <h3>Event Details</h3>
            <button
              onClick={handleCloseEventDetails}
              className="close-btn"
              title="close"
            >
              X
            </button>
          </div>
          <div className="event-details-body">
            <p>
              <strong>Room:</strong> {selectedEvent.room}
            </p>
            <p>
              <strong>Status:</strong> {selectedEvent.status}
            </p>
            <p>
              <strong>Start Time:</strong> {selectedEvent.startTime}
            </p>
            <p>
              <strong>End Time:</strong> {selectedEvent.endTime}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyCalendar;
