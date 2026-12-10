// Dashboard2.jsx (Updated for Multi-Role Users)
import React, { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Typography,
  Button,
  IconButton,
  Tooltip,
} from "@mui/material";
import {
  ExpandMore as ExpandMoreIcon,
  MeetingRoom as MeetingRoomIcon,
  Menu as MenuIcon,
  ChevronLeft as ChevronLeftIcon,
  ChevronRight,
  GridView as GridViewIcon,
} from "@mui/icons-material";
import { jwtDecode } from "jwt-decode";
import "./Dashboard2.css";

import RequestAnalyticsDashboard from "../ADMIN/Request-Admin/RequestAnalyticsDashboard";
import CreateUser2 from "../../IT-FORMS-SOFTWARE/ADMIN/CreateUser2";
import UserRequest from "../USER/UserRequest";
import MyRequest from "../USER/MyRequest";
import ApprovalRequest from "../ADMIN/Request-Admin/ApprovalRequest";
import DepartmentApprovals from "../PENDING/DepartmentRequests";
import PendingHRRequests from "../PENDING/PendingHRRequests";
import PendingITRequests from "../PENDING/PendingITRequests";
import PendingManagementRequests from "../PENDING/PendingManagementRequests";
import RequestTimeline from "../ADMIN/Request-Admin/RequestTimeLine";
import Annexure2 from "../USER/Annexure2";
import AppRegistrationIcon from "@mui/icons-material/AppRegistration";
import LogoutIcon from "@mui/icons-material/Logout";
import PendingActionsIcon from "@mui/icons-material/PendingActions";
import LibraryBooksIcon from "@mui/icons-material/LibraryBooks";
import GroupAddIcon from "@mui/icons-material/GroupAdd";
import ITRequestsList from "../ADMIN/ITRequestsList";

function Dashboard2() {
  const [selectedItem, setSelectedItem] = useState(null);
  const [roles, setRoles] = useState([]); // ✅ roles array
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [employees, setEmployees] = useState(null);
  const [expanded, setExpanded] = useState(null);
  const [loading, setLoading] = useState(true);

  const idleTimeoutRef = useRef(null);
  const isUnlimitedIdle = roles.includes("Admin") || roles.includes("IT Admin");
  const idleTimeLimit = isUnlimitedIdle ? null : 10 * 60 * 1000;
  const navigate = useNavigate();

  // ================= Load Token & Roles =================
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

    const timer = setTimeout(() => setLoading(false), 1000);
    return () => clearTimeout(timer);
  }, []);

  // ================= Idle Session Handling =================
  const resetIdleTimer = () => {
    if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
    if (isUnlimitedIdle) return;
    idleTimeoutRef.current = setTimeout(
      () => setSessionExpired(true),
      idleTimeLimit,
    );
  };

  useEffect(() => {
    const events = ["mousemove", "keydown", "click", "scroll"];
    events.forEach((event) => window.addEventListener(event, resetIdleTimer));
    resetIdleTimer();
    return () => {
      events.forEach((event) =>
        window.removeEventListener(event, resetIdleTimer),
      );
      clearTimeout(idleTimeoutRef.current);
    };
  }, [isUnlimitedIdle]);

  const handleSessionLogout = () => {
    sessionStorage.clear();
    sessionStorage.removeItem("token");
    sessionStorage.removeItem("role");
    sessionStorage.removeItem("employeeId");
    sessionStorage.removeItem("requiresPasswordReset");
    navigate("/", { replace: true });
  };

  const logout = async () => {
    const employeeId = sessionStorage.getItem("employeeId");

    try {
      // Notify the backend to clear activeToken
      await axios.post("https://apodashboard:5050/api/logout2", { employeeId });
    } catch (err) {
      console.error("Error during backend logout:", err);
    } finally {
      // Clear session on frontend
      sessionStorage.removeItem("token");
      sessionStorage.removeItem("role");
      sessionStorage.removeItem("employeeId");
      sessionStorage.removeItem("requiresPasswordReset");

      // Redirect to login
      navigate("/");
    }
  };

  const handleClick = (item) => setSelectedItem(item);
  const handleAccordionChange = (panel) => (e, isExpanded) =>
    setExpanded(isExpanded ? panel : null);

  const Unauthorized = () => (
    <div className="db2-unauthorized">
      <h3>🚫 Access Denied</h3>
      <p>You do not have permission to view this page.</p>
    </div>
  );

  // ================= Render Content =================
  const renderContent = () => {
    switch (selectedItem) {
      case "userrequest":
        return <UserRequest />;
      case "annexure2":
        return <Annexure2 />;
      case "myrequest":
        return <MyRequest />;
      case "departmentrequests":
        return roles.includes("Admin") ||
          roles.includes("IT Admin") ||
          roles.some(
            (r) =>
              r.endsWith("Head") &&
              r !== "HR & ADMIN Head" &&
              r !== "IT & SAP Head",
          ) ? (
          <DepartmentApprovals />
        ) : (
          <Unauthorized />
        );
      case "itassetapprovalrequest":
        return roles.includes("Admin") ||
          roles.includes("IT Admin") ||
          roles.some((r) => r.endsWith("Head")) ? (
          <ITRequestsList />
        ) : (
          <Unauthorized />
        );
      case "pending_hr_requests":
        return roles.includes("HR & ADMIN Head") ||
          roles.includes("Admin") ||
          roles.includes("IT Admin") ? (
          <PendingHRRequests />
        ) : (
          <Unauthorized />
        );
      case "pending_it_requests":
        return roles.includes("IT & SAP Head") ||
          roles.includes("Admin") ||
          roles.includes("IT Admin") ? (
          <PendingITRequests />
        ) : (
          <Unauthorized />
        );
      case "pending_management_requests":
        return roles.includes("Management") ||
          roles.includes("Admin") ||
          roles.includes("IT Admin") ? (
          <PendingManagementRequests />
        ) : (
          <Unauthorized />
        );
      case "approvalrequest":
        return <ApprovalRequest />;
      case "requesttimeline":
        return <RequestTimeline />;
      case "analyticsdashboard":
        return roles.includes("Admin") || roles.includes("IT Admin") ? (
          <RequestAnalyticsDashboard />
        ) : (
          <Unauthorized />
        );
      case "createuserform":
        return roles.includes("Admin") || roles.includes("IT Admin") ? (
          <CreateUser2 />
        ) : (
          <Unauthorized />
        );
      default:
        return (
          <div class="db2-welcome-card">
            <div class="db2-card-content">
              <h2 class="db2-welcome-title">𝐖𝐞𝐥𝐜𝐨𝐦𝐞 𝐭𝐨 𝐀𝐩𝐨𝐭𝐡𝐞𝐜𝐨𝐧𝐩𝐡𝐚𝐫𝐦𝐚</h2>
              <div class="db2-welcome-sub">Caring for Humanity</div>

              <div class="icon-row">
                <span>🧪</span>
                <span>💊</span>
                <span>🌿</span>
                <span>⚕️</span>
              </div>
            </div>
          </div>
        );
    }
  };

  // ================= Render =================
  return (
    <div className="db2-container">
      {/* Loading */}
      {loading && (
        <div className="db2-loading-overlay">
          <div className="db2-spinner" />
        </div>
      )}

      {/* Session Expired */}
      {sessionExpired && (
        <div className="db2-modal-overlay">
          <div className="db2-modal glass">
            <h2>⚠️ Session Expired</h2>
            <p>Your session expired due to inactivity.</p>
            <div className="db2-modal-actions">
              <button
                className="db2-btn db2-cancel"
                onClick={handleSessionLogout}
              >
                ✖ Logout
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sidebar */}
      <aside className={`db2-sidebar ${isSidebarOpen ? "open" : "closed"}`}>
        <div className="db2-sidebar-header">
          <IconButton
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            size="small"
          >
            <MenuIcon fontSize="small" />
            {isSidebarOpen ? (
              <ChevronLeftIcon fontSize="small" />
            ) : (
              <ChevronRight fontSize="small" />
            )}
          </IconButton>
        </div>

        {/* User Section */}
        <Accordion
          expanded={expanded === "user"}
          onChange={handleAccordionChange("user")}
          className="db2-accordion"
        >
          <AccordionSummary
            expandIcon={isSidebarOpen && <ExpandMoreIcon fontSize="small" />}
          >
            <Typography className="db2-accordion-title">
              {isSidebarOpen ? (
                "User"
              ) : (
                <Tooltip title="User Section" placement="right">
                  <MeetingRoomIcon fontSize="small" />
                </Tooltip>
              )}
            </Typography>
          </AccordionSummary>
          <AccordionDetails>
            {isSidebarOpen ? (
              <Button
                className={`db2-nav-btn ${selectedItem === "userrequest" ? "active" : ""}`}
                onClick={() => handleClick("userrequest")}
              >
                Annexure-1
              </Button>
            ) : (
              <Tooltip title="Annexure-1" placement="right">
                <button
                  className={`db2-nav-btn ${selectedItem === "userrequest" ? "active" : ""}`}
                  onClick={() => handleClick("userrequest")}
                >
                  <AppRegistrationIcon fontSize="small" />
                </button>
              </Tooltip>
            )}

            {isSidebarOpen ? (
              <Button
                className={`db2-nav-btn ${selectedItem === "annexure2" ? "active" : ""}`}
                onClick={() => handleClick("annexure2")}
              >
                Annexure-2
              </Button>
            ) : (
              <Tooltip title="Annexure-2" placement="right">
                <button
                  className={`db2-nav-btn ${selectedItem === "annexure2" ? "active" : ""}`}
                  onClick={() => handleClick("annexure2")}
                >
                  <AppRegistrationIcon fontSize="small" />
                </button>
              </Tooltip>
            )}

            {isSidebarOpen ? (
              <Button
                className={`db2-nav-btn ${selectedItem === "myrequest" ? "active" : ""}`}
                onClick={() => handleClick("myrequest")}
              >
                My Requests
              </Button>
            ) : (
              <Tooltip title="My Requests" placement="right">
                <button
                  className={`db2-nav-btn ${selectedItem === "myrequest" ? "active" : ""}`}
                  onClick={() => handleClick("myrequest")}
                >
                  <GridViewIcon fontSize="small" />
                </button>
              </Tooltip>
            )}
          </AccordionDetails>
        </Accordion>

        {/* Pending Section */}
        {(roles.includes("Admin") ||
          roles.includes("IT Admin") ||
          roles.includes("Management") ||
          roles.some((r) => r.endsWith("Head"))) && (
            <Accordion
              expanded={expanded === "pending"}
              onChange={handleAccordionChange("pending")}
              className="db2-accordion"
            >
              <AccordionSummary
                expandIcon={isSidebarOpen && <ExpandMoreIcon fontSize="small" />}
              >
                <Typography className="db2-accordion-title">
                  {isSidebarOpen ? (
                    "Pending Requests"
                  ) : (
                    <Tooltip title="Pending Requests" placement="right">
                      <PendingActionsIcon fontSize="small" />
                    </Tooltip>
                  )}
                </Typography>
              </AccordionSummary>
              <AccordionDetails>
                {(roles.includes("Admin") ||
                  roles.includes("IT Admin") ||
                  roles.some(
                    (r) =>
                      r.endsWith("Head") &&
                      r !== "HR & ADMIN Head" &&
                      r !== "IT & SAP Head",
                  )) && (
                    <Tooltip
                      title={!isSidebarOpen ? "Pending Department" : ""}
                      placement="right"
                      disableHoverListener={isSidebarOpen}
                    >
                      <Button
                        className={`db2-nav-btn ${selectedItem === "departmentrequests" ? "active" : ""}`}
                        onClick={() => handleClick("departmentrequests")}
                        startIcon={<PendingActionsIcon fontSize="small" />}
                      >
                        {isSidebarOpen ? "Pe-Dept" : ""}
                      </Button>
                    </Tooltip>
                  )}

                {(roles.includes("Admin") ||
                  roles.includes("IT Admin") ||
                  roles.includes("IT & SAP Head") ||
                  roles.some((r) => r.endsWith("Head"))) && (
                    <Tooltip
                      title={!isSidebarOpen ? "Pe-IT Assets" : ""}
                      placement="right"
                      disableHoverListener={isSidebarOpen}
                    >
                      <Button
                        className={`db2-nav-btn ${selectedItem === "itassetapprovalrequest" ? "active" : ""}`}
                        onClick={() => handleClick("itassetapprovalrequest")}
                        startIcon={<PendingActionsIcon fontSize="small" />}
                      >
                        {isSidebarOpen ? "Pe-IT Assets" : ""}
                      </Button>
                    </Tooltip>
                  )}

                {(roles.includes("HR & ADMIN Head") ||
                  roles.includes("Admin") ||
                  roles.includes("IT Admin")) && (
                    <Tooltip
                      title={!isSidebarOpen ? "Pending HR" : ""}
                      placement="right"
                      disableHoverListener={isSidebarOpen}
                    >
                      <Button
                        className={`db2-nav-btn ${selectedItem === "pending_hr_requests" ? "active" : ""}`}
                        onClick={() => handleClick("pending_hr_requests")}
                        startIcon={<PendingActionsIcon fontSize="small" />}
                      >
                        {isSidebarOpen ? "Pe-HR" : ""}
                      </Button>
                    </Tooltip>
                  )}

                {(roles.includes("IT & SAP Head") ||
                  roles.includes("Admin") ||
                  roles.includes("IT Admin")) && (
                    <Tooltip
                      title={!isSidebarOpen ? "Pending IT" : ""}
                      placement="right"
                      disableHoverListener={isSidebarOpen}
                    >
                      <Button
                        className={`db2-nav-btn ${selectedItem === "pending_it_requests" ? "active" : ""}`}
                        onClick={() => handleClick("pending_it_requests")}
                        startIcon={<PendingActionsIcon fontSize="small" />}
                      >
                        {isSidebarOpen ? "Pe-IT" : ""}
                      </Button>
                    </Tooltip>
                  )}

                {(roles.includes("Management") ||
                  roles.includes("Admin") ||
                  roles.includes("IT Admin")) && (
                    <Tooltip
                      title={!isSidebarOpen ? "Pending Management" : ""}
                      placement="right"
                      disableHoverListener={isSidebarOpen}
                    >
                      <Button
                        className={`db2-nav-btn ${selectedItem === "pending_management_requests" ? "active" : ""}`}
                        onClick={() => handleClick("pending_management_requests")}
                        startIcon={<PendingActionsIcon fontSize="small" />}
                      >
                        {isSidebarOpen ? "Pe-Mgmt" : ""}
                      </Button>
                    </Tooltip>
                  )}
              </AccordionDetails>
            </Accordion>
          )}

        {/* Admin Section */}
        {(roles.includes("Admin") || roles.includes("IT Admin")) && (
          <Accordion
            expanded={expanded === "admin"}
            onChange={handleAccordionChange("admin")}
            className="db2-accordion"
          >
            <AccordionSummary
              expandIcon={isSidebarOpen && <ExpandMoreIcon fontSize="small" />}
            >
              <Typography className="db2-accordion-title">
                {isSidebarOpen ? (
                  "Admin"
                ) : (
                  <Tooltip title="Admin" placement="right">
                    <GridViewIcon fontSize="small" />
                  </Tooltip>
                )}
              </Typography>
            </AccordionSummary>
            <AccordionDetails>
              {isSidebarOpen ? (
                <Button
                  className={`db2-nav-btn ${selectedItem === "analyticsdashboard" ? "active" : ""}`}
                  onClick={() => handleClick("analyticsdashboard")}
                  placement="right"
                >
                  Dashboard
                </Button>
              ) : (
                <Tooltip title="Dashboard" placement="right">
                  <button
                    className={`db2-nav-btn ${selectedItem === "analyticsdashboard" ? "active" : ""}`}
                    onClick={() => handleClick("analyticsdashboard")}
                  >
                    <GridViewIcon fontSize="small" />
                  </button>
                </Tooltip>
              )}
              {isSidebarOpen ? (
                <Button
                  className={`db2-nav-btn ${selectedItem === "approvalrequest" ? "active" : ""}`}
                  onClick={() => handleClick("approvalrequest")}
                >
                  Pe-IT Admin
                </Button>
              ) : (
                <Tooltip title="Pe-IT Admin" placement="right">
                  <button
                    className={`db2-nav-btn ${selectedItem === "approvalrequest" ? "active" : ""}`}
                    onClick={() => handleClick("approvalrequest")}
                  >
                    <PendingActionsIcon fontSize="small" />
                  </button>
                </Tooltip>
              )}

              {isSidebarOpen ? (
                <Button
                  className={`db2-nav-btn ${selectedItem === "requesttimeline" ? "active" : ""}`}
                  onClick={() => handleClick("requesttimeline")}
                >
                  Audit Logs
                </Button>
              ) : (
                <Tooltip title="Audit Logs" placement="right">
                  <button
                    className={`db2-nav-btn ${selectedItem === "requesttimeline" ? "active" : ""}`}
                    onClick={() => handleClick("requesttimeline")}
                  >
                    <LibraryBooksIcon fontSize="small" />
                  </button>
                </Tooltip>
              )}
              {isSidebarOpen ? (
                <Button
                  className={`db2-nav-btn ${selectedItem === "createuserform" ? "active" : ""}`}
                  onClick={() => handleClick("createuserform")}
                >
                  User Creation
                </Button>
              ) : (
                <Tooltip title="User Creation" placement="right">
                  <button
                    className={`db2-nav-btn ${selectedItem === "createuserform" ? "active" : ""}`}
                    onClick={() => handleClick("createuserform")}
                  >
                    <GroupAddIcon fontSize="small" />
                  </button>
                </Tooltip>
              )}
            </AccordionDetails>
          </Accordion>
        )}

        {/* Logout */}
        <Tooltip title="Logout" placement="right">
          <button className="db2-logout-floating" onClick={logout}>
            <LogoutIcon fontSize="small" /> {isSidebarOpen && "Logout"}
          </button>
        </Tooltip>

        {/* Profile Info */}
        {isSidebarOpen && (
          <div className="db2-profile-card">
            <div className="db2-profile-avatar">
              {employees?.firstName?.[0] || employees?.employeeId?.[0] || "U"}
            </div>
            <div className="db2-profile-info">
              <p>
                <b>
                  {employees?.firstName} {employees?.lastName}
                </b>
              </p>
              <p>ID: {employees?.employeeId}</p>
              <p className="db2-role">{roles.join(", ")}</p>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <main
        className={`db2-main ${isSidebarOpen ? "sidebar-open" : "sidebar-closed"
          }`}
      >
        {renderContent()}
      </main>
    </div>
  );
}

export default Dashboard2;
