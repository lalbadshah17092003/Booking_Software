import React, { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import "./RequestDetailsPage.css";
import axios from "axios";

import {
  Box,
  Button,
  Grid,
  Typography,
  Paper,
  Alert,
  CircularProgress,
  Chip,
  Divider,
  Card,
  CardContent,
  Stepper,
  Step,
  StepLabel,
  StepContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableRow,
  IconButton,
  Collapse,
} from "@mui/material";
import {
  ArrowBack,
  Download,
  Print,
  History,
  ExpandMore,
  ExpandLess,
  CheckCircle,
  Pending,
  Cancel,
} from "@mui/icons-material";
import { Tooltip } from "@mui/material";

const RequestDetailsPage = () => {
  const { requestNumber } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [requestData, setRequestData] = useState(null);
  const [expandedSections, setExpandedSections] = useState({
    details: true,
    items: true,
    approval: true,
    timeline: true,
  });

  useEffect(() => {
    fetchRequestDetails();
  }, [requestNumber]);

  const fetchRequestDetails = async () => {
    setLoading(true);
    setError("");

    try {
      const token = sessionStorage.getItem("token") || localStorage.getItem("token");
      const response = await axios.get(`https://apodashboard:5050/api/request-details/${requestNumber}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      setRequestData(response.data);
    } catch (err) {
      setError(err.response?.data?.error || "Failed to fetch request details.");
    } finally {
      setLoading(false);
    }
  };

  const toggleSection = (section) => {
    setExpandedSections((prev) => ({
      ...prev,
      [section]: !prev[section],
    }));
  };

  const getStatusColor = (status) => {
    const statusMap = {
      approved: "success",
      rejected: "error",
      pending: "warning",
      "in progress": "info",
      completed: "success",
      draft: "default",
    };
    return statusMap[status?.toLowerCase()] || "default";
  };

  const getRequestIcon = (type) => {
    switch (type?.toLowerCase()) {
      case "annexure1":
        return "🆔";
      case "annexure2":
        return "💻";
      case "annexure3":
        return "🖱️";
      default:
        return "📋";
    }
  };

  const renderItemsTable = (items) => {
    if (!items || items.length === 0) return null;

    return (
      <TableContainer component={Paper} variant="outlined">
        <Table size="small">
          <TableBody>
            {items.map((item, index) => (
              <TableRow key={index}>
                {Object.entries(item).map(([key, value]) => (
                  <TableCell key={key}>
                    <Typography variant="caption" color="textSecondary" display="block">
                      {key}
                    </Typography>
                    <Typography variant="body2">{String(value)}</Typography>
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    );
  };

  const renderApprovalFlow = (approvalHistory) => {
    if (!approvalHistory || approvalHistory.length === 0) return null;

    return (
      <Stepper orientation="vertical">
        {approvalHistory.map((step, index) => (
          <Step key={index} active={true} completed={step.status === "approved"}>
            <StepLabel
              StepIconComponent={() => {
                if (step.status === "approved") return <CheckCircle color="success" />;
                if (step.status === "rejected") return <Cancel color="error" />;
                return <Pending color="warning" />;
              }}
            >
              <Typography variant="subtitle2">{step.stage || step.role || `Step ${index + 1}`}</Typography>
              <Typography variant="body2" color="textSecondary">
                {step.action || "Pending Review"}
              </Typography>
            </StepLabel>
            <StepContent>
              <Typography variant="body2">{step.remarks || step.comments || "No remarks"}</Typography>
              <Typography variant="caption" color="textSecondary">
                {step.date ? new Date(step.date).toLocaleString() : ""}
                {step.approver && ` • ${step.approver}`}
              </Typography>
            </StepContent>
          </Step>
        ))}
      </Stepper>
    );
  };

  if (loading) {
    return (
      <Box className="request-details-container" sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "60vh" }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Box className="request-details-container">
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
        <Button startIcon={<ArrowBack />} onClick={() => navigate(-1)} variant="contained">
          Go Back
        </Button>
      </Box>
    );
  }

  if (!requestData) {
    return (
      <Box className="request-details-container">
        <Alert severity="warning">Request not found</Alert>
        <Button startIcon={<ArrowBack />} onClick={() => navigate(-1)} variant="contained" sx={{ mt: 2 }}>
          Go Back
        </Button>
      </Box>
    );
  }

  const { type, request } = requestData;

  return (
    <div className="request-details-container">
      {/* Header Section */}
      <Paper className="details-header" sx={{ p: 2, mb: 2 }}>
        <Grid container alignItems="center" spacing={2}>
          <Grid item>
            <IconButton onClick={() => navigate(-1)} size="small">
              <ArrowBack />
            </IconButton>
          </Grid>
          <Grid item xs>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
              <Typography variant="h5" component="h1">
                <span className="request-icon">{getRequestIcon(type)}</span>
                {type?.toUpperCase()} Request Details
              </Typography>
              <Chip
                label={request.status || request.currentStage || "Unknown"}
                color={getStatusColor(request.status || request.currentStage)}
                size="small"
              />
            </Box>
            <Typography variant="subtitle1" color="textSecondary">
              Request Number: {request.requestNumber || request._id}
            </Typography>
          </Grid>
          <Grid item>
            <Tooltip title="Print">
              <IconButton onClick={() => window.print()} size="small">
                <Print />
              </IconButton>
            </Tooltip>
            <Tooltip title="Download PDF">
              <IconButton size="small">
                <Download />
              </IconButton>
            </Tooltip>
          </Grid>
        </Grid>
      </Paper>

      {/* Main Content */}
      <Grid container spacing={2}>
        {/* Left Column - Basic Information */}
        <Grid item xs={12} md={6}>
          <Card className="details-card">
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
                <Typography variant="h6">Basic Information</Typography>
                <IconButton size="small" onClick={() => toggleSection("details")}>
                  {expandedSections.details ? <ExpandLess /> : <ExpandMore />}
                </IconButton>
              </Box>
              <Collapse in={expandedSections.details}>
                <Grid container spacing={2}>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="textSecondary">
                      Requester Name
                    </Typography>
                    <Typography variant="body1">
                      {request.requesterName || `${request.firstName || ""} ${request.lastName || ""}`.trim()}
                    </Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="textSecondary">
                      Employee ID
                    </Typography>
                    <Typography variant="body1">{request.employeeId || request.requesterId || "N/A"}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="textSecondary">
                      Department
                    </Typography>
                    <Typography variant="body1">{request.department || "N/A"}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="textSecondary">
                      Designation
                    </Typography>
                    <Typography variant="body1">{request.designation || "N/A"}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="textSecondary">
                      Contact Number
                    </Typography>
                    <Typography variant="body1">{request.contactNumber || request.phone || "N/A"}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="caption" color="textSecondary">
                      Email
                    </Typography>
                    <Typography variant="body1">{request.email || request.requesterEmail || "N/A"}</Typography>
                  </Grid>
                  <Grid item xs={12}>
                    <Typography variant="caption" color="textSecondary">
                      Submission Date
                    </Typography>
                    <Typography variant="body1">
                      {request.submittedAt ? new Date(request.submittedAt).toLocaleString() : "N/A"}
                    </Typography>
                  </Grid>
                </Grid>
              </Collapse>
            </CardContent>
          </Card>

          {/* Additional Information based on request type */}
          <Card className="details-card" sx={{ mt: 2 }}>
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
                <Typography variant="h6">Request Details</Typography>
                <IconButton size="small" onClick={() => toggleSection("items")}>
                  {expandedSections.items ? <ExpandLess /> : <ExpandMore />}
                </IconButton>
              </Box>
              <Collapse in={expandedSections.items}>
                {type === "annexure1" && (
                  <Grid container spacing={2}>
                    <Grid item xs={12}>
                      <Typography variant="body2">
                        <strong>Request Type:</strong> {request.requestType || "Windows/Email/Internet ID"}
                      </Typography>
                    </Grid>
                    <Grid item xs={6}>
                      <Typography variant="body2">
                        <strong>Windows ID Required:</strong> {request.windowsId ? "Yes" : "No"}
                      </Typography>
                    </Grid>
                    <Grid item xs={6}>
                      <Typography variant="body2">
                        <strong>Email ID Required:</strong> {request.emailId ? "Yes" : "No"}
                      </Typography>
                    </Grid>
                    <Grid item xs={6}>
                      <Typography variant="body2">
                        <strong>Internet ID Required:</strong> {request.internetId ? "Yes" : "No"}
                      </Typography>
                    </Grid>
                    <Grid item xs={6}>
                      <Typography variant="body2">
                        <strong>Folder Access Required:</strong> {request.folderAccess ? "Yes" : "No"}
                      </Typography>
                    </Grid>
                  </Grid>
                )}

                {type === "annexure2" && (
                  <Grid container spacing={2}>
                    <Grid item xs={12}>
                      <Typography variant="body2">
                        <strong>Asset Type:</strong> {request.assetType || "N/A"}
                      </Typography>
                    </Grid>
                    <Grid item xs={6}>
                      <Typography variant="body2">
                        <strong>Make:</strong> {request.make || "N/A"}
                      </Typography>
                    </Grid>
                    <Grid item xs={6}>
                      <Typography variant="body2">
                        <strong>Model:</strong> {request.model || "N/A"}
                      </Typography>
                    </Grid>
                    <Grid item xs={12}>
                      <Typography variant="body2">
                        <strong>Justification:</strong> {request.justification || "N/A"}
                      </Typography>
                    </Grid>
                  </Grid>
                )}

                {type === "annexure3" && (
                  <>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                      <strong>Request Type:</strong> {request.requestType || "New/Replacement/Transfer"}
                    </Typography>
                    {renderItemsTable(request.items)}
                  </>
                )}
              </Collapse>
            </CardContent>
          </Card>
        </Grid>

        {/* Right Column - Approval Flow and Timeline */}
        <Grid item xs={12} md={6}>
          <Card className="details-card">
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
                <Typography variant="h6">Approval Flow</Typography>
                <IconButton size="small" onClick={() => toggleSection("approval")}>
                  {expandedSections.approval ? <ExpandLess /> : <ExpandMore />}
                </IconButton>
              </Box>
              <Collapse in={expandedSections.approval}>
                {renderApprovalFlow(request.approvalHistory || request.requestHistory)}
                {(!request.approvalHistory || request.approvalHistory.length === 0) && (
                  <Typography variant="body2" color="textSecondary">
                    No approval history available
                  </Typography>
                )}
              </Collapse>
            </CardContent>
          </Card>

          <Card className="details-card" sx={{ mt: 2 }}>
            <CardContent>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 2 }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                  <History />
                  <Typography variant="h6">Timeline</Typography>
                </Box>
                <IconButton size="small" onClick={() => toggleSection("timeline")}>
                  {expandedSections.timeline ? <ExpandLess /> : <ExpandMore />}
                </IconButton>
              </Box>
              <Collapse in={expandedSections.timeline}>
                {request.timeline || request.history ? (
                  <Stepper orientation="vertical">
                    {(request.timeline || request.history || []).map((event, index) => (
                      <Step key={index} active={true}>
                        <StepLabel>
                          <Typography variant="subtitle2">{event.action || event.stage || "Update"}</Typography>
                          <Typography variant="body2" color="textSecondary">
                            {event.remarks || event.comments || ""}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            {event.date ? new Date(event.date).toLocaleString() : ""}
                            {event.user && ` • ${event.user}`}
                          </Typography>
                        </StepLabel>
                      </Step>
                    ))}
                  </Stepper>
                ) : (
                  <Typography variant="body2" color="textSecondary">
                    No timeline available
                  </Typography>
                )}
              </Collapse>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Action Buttons */}
      <Box sx={{ mt: 3, display: "flex", gap: 2, justifyContent: "flex-end" }}>
        <Button variant="outlined" onClick={() => navigate(-1)}>
          Back
        </Button>
        <Button variant="contained" color="primary">
          Take Action
        </Button>
      </Box>
    </div>
  );
};

export default RequestDetailsPage;