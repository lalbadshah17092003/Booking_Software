// Sidebar2.jsx
import React, { useState, useEffect } from "react";
import { Accordion, AccordionSummary, AccordionDetails, Typography, Button, IconButton } from "@mui/material";
import { ExpandMore as ExpandMoreIcon, MeetingRoom as MeetingRoomIcon, FormatListBulleted as FormatListBulletedIcon, Logout as LogoutIcon, Menu as MenuIcon, ChevronLeft as ChevronLeftIcon, ChevronRight } from "@mui/icons-material";
import {jwtDecode} from "jwt-decode";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import GridViewIcon from "@mui/icons-material/GridView";
import "./Sidebar2.css";

function Sidebar2({ setSelectedSection, setSelectedItem, role, logout, isSidebarOpen, toggleSidebar }) {
  const [employees, setEmployees] = useState(null);
  const [expanded, setExpanded] = useState(null);

  useEffect(() => {
    const token = sessionStorage.getItem("token");
    if (token) {
      const decoded = jwtDecode(token);
      setEmployees(decoded);
    }
  }, []);

  const buttonStyle = {
    fontWeight: "bold",
    color: "#333",
    display: "flex",
    width: "100%",
    justifyContent: isSidebarOpen ? "flex-start" : "center",
  };

  const handleClick = (section, item) => {
    setSelectedSection(section);
    setSelectedItem(item);
  };

  const handleAccordionChange = (panel) => (event, isExpanded) => {
    setExpanded(isExpanded ? panel : null);
  };

  const isAdminOrHead = ["Admin", "HR & ADMIN Head", "IT & SAP Head", "Management", "IT Admin"].includes(role);

  return (
    <div className={`sidebar ${isSidebarOpen ? "open" : "closed"}`}>
      {/* Sidebar header toggle */}
      <div className="sidebar-header">
        <IconButton onClick={toggleSidebar}>
          <MenuIcon />
          {isSidebarOpen ? <ChevronLeftIcon /> : <ChevronRight />}
        </IconButton>
      </div>

      {/* User Accordion */}
      <Accordion expanded={expanded === "user"} onChange={handleAccordionChange("user")}>
        <AccordionSummary expandIcon={isSidebarOpen && <ExpandMoreIcon />}>
          <Typography sx={{ fontWeight: "bold", color: "#333" }}>
            {isSidebarOpen ? "User" : <MeetingRoomIcon />}
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Button onClick={() => handleClick("conference", "userrequest")} startIcon={<CalendarMonthIcon />} sx={buttonStyle}>
            {isSidebarOpen && "Request"}
          </Button>
          <Button onClick={() => handleClick("conference", "myrequest")} startIcon={<CalendarMonthIcon />} sx={buttonStyle}>
            {isSidebarOpen && "My Request"}
          </Button>
        </AccordionDetails>
      </Accordion>

      {/* Pending Requests - For all roles */}
      <Accordion expanded={expanded === "pending"} onChange={handleAccordionChange("pending")}>
        <AccordionSummary expandIcon={isSidebarOpen && <ExpandMoreIcon />}>
          <Typography sx={{ fontWeight: "bold", color: "#333" }}>
            {isSidebarOpen ? "Pending Requests" : <GridViewIcon />}
          </Typography>
        </AccordionSummary>
        <AccordionDetails>
          <Button onClick={() => handleClick("admin", "pending_dept_requests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
            {isSidebarOpen && "PE-DEPT"}
          </Button>
          <Button onClick={() => handleClick("admin", "pending_it_assets_requests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
            {isSidebarOpen && "PE-IT ASSETS"}
          </Button>
          <Button onClick={() => handleClick("admin", "pending_hr_requests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
            {isSidebarOpen && "PE-HR"}
          </Button>
          <Button onClick={() => handleClick("admin", "pending_it_requests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
            {isSidebarOpen && "PE-IT"}
          </Button>
          <Button onClick={() => handleClick("admin", "pending_mgmt_requests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
            {isSidebarOpen && "PE-MGMT"}
          </Button>
        </AccordionDetails>
      </Accordion>

      {/* HR & ADMIN Head */}
      {role === "HR & ADMIN Head" && (
        <Accordion expanded={expanded === "hra"} onChange={handleAccordionChange("hra")}>
          <AccordionSummary expandIcon={isSidebarOpen && <ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: "bold", color: "#333" }}>{isSidebarOpen ? "HR & ADMIN Head" : <GridViewIcon />}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Button onClick={() => handleClick("admin", "pending_hr_requests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
              {isSidebarOpen && "Pending HR Requests"}
            </Button>
          </AccordionDetails>
        </Accordion>
      )}

      {/* IT & SAP Head */}
      {role === "IT & SAP Head" && (
        <Accordion expanded={expanded === "it"} onChange={handleAccordionChange("it")}>
          <AccordionSummary expandIcon={isSidebarOpen && <ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: "bold", color: "#333" }}>{isSidebarOpen ? "IT & SAP Head" : <GridViewIcon />}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Button onClick={() => handleClick("admin", "pending_it_requests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
              {isSidebarOpen && "Pending IT Requests"}
            </Button>
          </AccordionDetails>
        </Accordion>
      )}

      {/* Management */}
      {role === "Management" && (
        <Accordion expanded={expanded === "management"} onChange={handleAccordionChange("management")}>
          <AccordionSummary expandIcon={isSidebarOpen && <ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: "bold", color: "#333" }}>{isSidebarOpen ? "Management" : <GridViewIcon />}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Button onClick={() => handleClick("admin", "pending_management_requests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
              {isSidebarOpen && "Pending Management Requests"}
            </Button>
          </AccordionDetails>
        </Accordion>
      )}

      {/* Admin / IT Admin */}
      {isAdminOrHead && (
        <Accordion expanded={expanded === "admin"} onChange={handleAccordionChange("admin")}>
          <AccordionSummary expandIcon={isSidebarOpen && <ExpandMoreIcon />}>
            <Typography sx={{ fontWeight: "bold", color: "#333" }}>{isSidebarOpen ? "Admin" : <GridViewIcon />}</Typography>
          </AccordionSummary>
          <AccordionDetails>
            <Button onClick={() => handleClick("admin", "departmentrequests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
              {isSidebarOpen && "Department Requests"}
            </Button>
            <Button onClick={() => handleClick("admin", "approvalrequest")} startIcon={<GridViewIcon />} sx={buttonStyle}>
              {isSidebarOpen && "Approval Request"}
            </Button>
            <Button onClick={() => handleClick("admin", "allrequests")} startIcon={<GridViewIcon />} sx={buttonStyle}>
              {isSidebarOpen && "All Requests"}
            </Button>
            {(role === "Admin" || role === "IT Admin") && (
              <Button onClick={() => handleClick("admin", "createuserform")} startIcon={<FormatListBulletedIcon />} sx={buttonStyle}>
                {isSidebarOpen && "User Creation"}
              </Button>
            )}
          </AccordionDetails>
        </Accordion>
      )}

      {/* Logout */}
      <Button onClick={logout} startIcon={<LogoutIcon />} color="error" variant="contained" className="logout-btn" sx={{ display: "flex", justifyContent: isSidebarOpen ? "flex-start" : "center" }}>
        {isSidebarOpen && "Logout"}
        {!isSidebarOpen && <LogoutIcon />}
      </Button>

      {/* Profile Info */}
      {isSidebarOpen && (
        <div className="profile-container">
          <div className="profile-details">
            <Typography variant="body2" sx={{ fontWeight: "bold" }}>
              <b>Employee ID:</b> {employees?.employeeId}
            </Typography>
            <Typography variant="body2" sx={{ fontWeight: "bold" }}>
              <b>Role:</b> {role}
            </Typography>
          </div>
        </div>
      )}
    </div>
  );
}

export default Sidebar2;
