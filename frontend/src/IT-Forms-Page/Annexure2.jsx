import React, { useState, useEffect } from "react";
import axios from "axios";
import { useLocation, useNavigate } from "react-router-dom";

import logo from "../styles/Logo-apo.png";
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  TextField,
  Typography,
  Grid,
  Paper,
  Card,
  CardContent,
  Alert,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Radio,
  RadioGroup,
} from "@mui/material";

const departmentOptions = [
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
  "Management",
];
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
];

const isGeneralManagerOrAbove = (designation) => {
  if (!designation || typeof designation !== "string") return false;
  const d = designation.trim().toLowerCase();

  // Below General Manager
  if (
    d.includes("assistant general manager") ||
    d.includes("asst. general manager") ||
    d.includes("asst general manager") ||
    d.includes("deputy general manager") ||
    d.includes("dy. general manager") ||
    d.includes("dy general manager")
  ) {
    return false;
  }

  // General Manager or Senior General Manager
  if (
    d === "general manager" ||
    d === "senior general manager" ||
    d === "sr. general manager" ||
    d === "sr general manager" ||
    d.endsWith("general manager") ||
    d.includes("general manager") ||
    d === "gm" ||
    d === "sgm"
  ) {
    return true;
  }

  // AVP, VP, SVP, EVP, President, Director, CXO, etc.
  const highLevelPatterns = [
    /\bavp\b/i,
    /\bvp\b/i,
    /\bsvp\b/i,
    /\bevp\b/i,
    /vice\s*president/i,
    /president/i,
    /director/i,
    /\bceo\b/i,
    /\bcoo\b/i,
    /\bcfo\b/i,
    /\bcto\b/i,
    /\bcio\b/i,
    /\bmd\b/i,
  ];

  return highLevelPatterns.some((pattern) => pattern.test(d));
};

const roleMap = {
  "QA - API": "QA - API Head",
  "QA - Compliance": "QA - Compliance Head",
  "QA - Formulation": "QA - Formulation Head",
  "Quality Control": "Quality Control Head",
  "QC - Micro": "QC - Micro Head",
  "R&D": "R&D Head",
  "R&D - Peptide & Poly": "R&D - Peptide & Poly Head",
  IPR: "IPR Head",
  "R&D - HYD": "R&D - HYD Head",
  "ADL - HYD": "ADL - HYD Head",
  "ADL - API": "ADL - API Head",
  "ADL - Formulation": "ADL - Formulation Head",
  "ADL - In-Vitro": "ADL - In-Vitro Head",
  LVAPI: "LVAPI Head",
  SVAPI: "SVAPI Head",
  PEPTIDE: "PEPTIDE Head",
  "Formulation Production": "Formulation Production Head",
  "New OSD Manufacturing": "New OSD Manufacturing Head",
  "F&D [OSD / Injectables]": "F&D [OSD / Injectables] Head",
  "F&D [Packaging Dvpt.]": "F&D [Packaging Dvpt.] Head",
  "Engineering & Utillity": "Engineering & Utillity Head",
  Projects: "Projects Head",
  EHS: "EHS Head",
  "Regulatory Affairs": "Regulatory Affairs Head",
  Liasion: "Liasion Head",
  "Project Management": "Project Management Head",
  PPIC: "PPIC Head",
  "Sales & BD": "Sales & BD Head",
  "F&A": "F&A Head",
  Purchase: "Purchase Head",
  "IT & SAP": "IT & SAP Head",
  Stores: "Stores Head",
  "HR & ADMIN": "HR & ADMIN Head",
  Management: "Management",
};

const RequestAssetForm = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const editState = location.state || {};
  const isEditMode = Boolean(
    editState.editMode && editState.request && editState.editPassword,
  );
  const [editRequestId] = useState(editState.request?._id || "");
  const [editPassword] = useState(editState.editPassword || "");

  const [loading, setLoading] = useState(false);
  const [submitStatus, setSubmitStatus] = useState("");
  const [createdRequestNumber, setCreatedRequestNumber] = useState(
    editState.request?.requestNumber || "",
  );
  const [autoFillError, setAutoFillError] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);

  // Head modal
  const [showHodModal, setShowHodModal] = useState(false);
  const [hodEmployeeId, setHodEmployeeId] = useState("");
  const [hodEmail, setHodEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [allEmployees, setAllEmployees] = useState([]);
  const [hods, setHods] = useState([]);

  const [requesterName, setRequesterName] = useState("");
  const [requesterEmail, setRequesterEmail] = useState("");

  // Employee details
  const [employeeId, setEmployeeId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [secondName, setSecondName] = useState("");
  const [lastName, setLastName] = useState("");
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [detailsLocked, setDetailsLocked] = useState(false);
  const [errors, setErrors] = useState({});
  const [justification, setJustification] = useState("");

  // New Asset Request
  const [assetRequest, setAssetRequest] = useState({
    laptop: false,
    desktop: false,
    printer: false,
    monitor: false,
    storage: false,
    other: false,
    otherText: "",
  });

  // Requester
  const [requesterEmpId, setRequesterEmpId] = useState("");
  const [requestDate, setRequestDate] = useState("");

  useEffect(() => {
    setRequestDate(new Date().toISOString().split("T")[0]);
  }, []);

  // Allow page scroll (other routes lock body overflow via global CSS)
  useEffect(() => {
    const prevBody = document.body.style.overflow;
    const prevHtml = document.documentElement.style.overflow;
    document.body.style.overflow = "auto";
    document.documentElement.style.overflow = "auto";
    return () => {
      document.body.style.overflow = prevBody;
      document.documentElement.style.overflow = prevHtml;
    };
  }, []);

  useEffect(() => {
    if (!isEditMode) return;
    const req = editState.request;
    setEmployeeId(req.employeeId || "");
    setFirstName(req.firstName || "");
    setSecondName(req.secondName || "");
    setLastName(req.lastName || "");
    setDepartment(req.department || "");
    setDesignation(req.designation || "");
    setJustification(req.justification || "");
    setRequesterName(req.requesterName || "");
    setRequesterEmail(req.requesterEmail || "");
    setRequesterEmpId(req.requesterEmpId || "");
    setRequestDate(
      req.requestDate || new Date().toISOString().split("T")[0],
    );
    setHodEmployeeId(req.hodEmployeeId || "");
    setHodEmail(req.hodEmail || "");
    setDetailsLocked(true);
    setAssetRequest({
      laptop: Boolean(req.assetRequest?.laptop),
      desktop: Boolean(req.assetRequest?.desktop),
      printer: Boolean(req.assetRequest?.printer),
      monitor: Boolean(req.assetRequest?.monitor),
      storage: Boolean(req.assetRequest?.storage),
      other: Boolean(req.assetRequest?.other),
      otherText: req.assetRequest?.otherText || "",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditMode]);

  // Fetch all employees
  useEffect(() => {
    async function fetchAllEmployees() {
      try {
        const token = sessionStorage.getItem("token");
        const res = await axios.get(
          "https://apodashboard:5050/api/staff/universal",
          {
            headers: { Authorization: `Bearer ${token}` },
          }
        );
        setAllEmployees(res.data);
      } catch {
        setAllEmployees([]);
      }
    }
    fetchAllEmployees();
  }, []);

  // Auto Head selection based on department
  useEffect(() => {
    if (!department || allEmployees.length === 0) {
      setHods([]);
      setHodEmployeeId("");
      setHodEmail("");
      return;
    }

    const userRole = roleMap[department];
    // ✅ FIX: Properly handle arrays (userRoles[], departments[])
    const filteredHods = allEmployees.filter(
      (emp) =>
        emp.userRoles?.includes(userRole) &&
        emp.departments?.includes(department)
    );

    // ✅ Set available Heads, but do NOT auto-select any
    setHods(filteredHods);
    setHodEmployeeId("");
    setHodEmail("");
  }, [department, allEmployees]);

  // Submit
  const handleSubmit = (e) => {
    e.preventDefault();
    if (validateBeforeSubmit()) {
      setShowHodModal(true);
    }
  };


  const [error, setError] = useState(false);

  const handleEmailChange = (e) => {
    const value = e.target.value;
    setRequesterEmail(value);

    // Check if email ends with the correct domain
    if (value && !value.endsWith("@apotheconpharma.com")) {
      setError(true);
    } else {
      setError(false);
    }
  };

  const handleHodSubmit = async () => {
    setSendingEmail(true);
    try {
      const payload = {
        firstName,
        secondName,
        lastName,
        department,
        designation,
        employeeId,
        justification,
        assetRequest,
        requesterEmpId,
        requesterName,
        requesterEmail,
        requestDate,
        hodEmployeeId,
        hodEmail,
      };
      const token = sessionStorage.getItem("token");

      if (isEditMode) {
        const response = await axios.put(
          `https://apodashboard:5050/api/asset-request/${editRequestId}/resubmit-reverted`,
          { password: editPassword, updates: payload },
          { headers: token ? { Authorization: `Bearer ${token}` } : {} },
        );
        setCreatedRequestNumber(
          response?.data?.requestNumber ||
          response?.data?.request?.requestNumber ||
          createdRequestNumber,
        );
        setSubmitStatus("success");
        setShowSuccess(true);
        setShowHodModal(false);
        setTimeout(() => navigate("/it-forms-dashboard"), 2500);
      } else {
        const response = await axios.post(
          `https://apodashboard:5050/api/user/asset-request`,
          payload,
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        setCreatedRequestNumber(
          response?.data?.requestNumber ||
          response?.data?.request?.requestNumber ||
          "",
        );
        setSubmitStatus("success");
        setShowSuccess(true);
        setShowHodModal(false);
        setTimeout(() => window.location.reload(), 3000);
      }
    } catch {
      setSubmitStatus("error");
      setShowError(true);
      setTimeout(() => setShowError(false), 3000);
    }
    setSendingEmail(false);
  };
  const validateBeforeSubmit = () => {
    let isValid = true;
    let newErrors = {};

    // Asset selection validation
    const selectedAssets = Object.entries(assetRequest).filter(
      ([k, v]) => v && k !== "otherText"
    );

    if (selectedAssets.length === 0) {
      newErrors.assets = "Select at least one asset to request.";
      isValid = false;
    }

    // Other asset text validation
    if (assetRequest.other && !assetRequest.otherText.trim()) {
      newErrors.otherText = "Please specify the 'Other Asset' details.";
      isValid = false;
    }

    // Personal details validation
    if (!employeeId || !/^AP\d{4}$/i.test(employeeId)) {
      newErrors.employeeId = "Employee ID must be AP1234 format.";
      isValid = false;
    }
    if (!firstName) {
      newErrors.firstName = "First name is required.";
      isValid = false;
    }
    if (!lastName) {
      newErrors.lastName = "Last name is required.";
      isValid = false;
    }
    if (!department) {
      newErrors.department = "Department is required.";
      isValid = false;
    }
    if (!designation) {
      newErrors.designation = "Designation is required.";
      isValid = false;
    }

    // Justification
    if (!justification.trim()) {
      newErrors.justification = "Justification is required.";
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  return (
    <>
      <Box maxWidth={900} mx="auto" mt={4} mb={6} sx={{ overflow: "visible" }}>
        <Paper elevation={3} sx={{ p: 3, overflow: "visible" }}>
          <Box
            sx={{
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              mb: 3,
            }}
          >
            {/* Left-aligned image */}
            <Box
              component="img"
              src={logo}
              alt="Company Logo"
              sx={{
                position: "absolute",
                left: 0,
                top: "50%",
                transform: "translateY(-50%)",
                width: 200,
                height: "auto",
              }}
            />

            {/* Centered text */}
            <Box textAlign="center">
              <Typography variant="h5" gutterBottom align="center">
                Annexure - 2{isEditMode ? " (Edit & Resubmit)" : ""}
              </Typography>
              <Typography variant="subtitle1" gutterBottom align="center">
                (Request For New IT Asset)
              </Typography>
              {isEditMode && createdRequestNumber && (
                <Alert severity="warning" sx={{ mt: 1, textAlign: "left" }}>
                  Editing reverted request <b>{createdRequestNumber}</b>. After
                  submit, approval will restart from the beginning.
                </Alert>
              )}
            </Box>
          </Box>



          <form onSubmit={handleSubmit}>
            {/* Personal Details */}
            <Card sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
                  Employee Details
                </Typography>
                <TextField
                  label="Employee ID"
                  value={employeeId}
                  placeholder="AP1234"
                  onChange={(e) => {
                    let raw = e.target.value.toUpperCase();
                    raw = raw.replace(/[^A-Z0-9]/g, "");
                    if (/^\d{0,4}$/.test(raw)) raw = "AP" + raw;
                    if (raw.startsWith("AP")) {
                      const digits = raw
                        .slice(2)
                        .replace(/[^0-9]/g, "")
                        .slice(0, 4);
                      raw = "AP" + digits;
                    }
                    raw = raw.slice(0, 6);
                    setEmployeeId(raw);
                  }}
                  fullWidth
                  required
                  inputProps={{ maxLength: 6, pattern: "AP\\d{4}" }}
                  disabled={loading}
                  error={!!errors.employeeId}
                  helperText={errors.employeeId}
                />
                {loading && <CircularProgress size={20} />}
              </CardContent>{" "}
              <CardContent>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 4 }}>
                    <TextField
                      label="First Name"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      fullWidth
                      required
                      disabled={detailsLocked}
                      error={!!errors.firstName}
                      helperText={errors.firstName}
                    />
                  </Grid>
                  <Grid size={{ xs: 4 }}>
                    <TextField
                      label="Middle Name"
                      value={secondName}
                      onChange={(e) => setSecondName(e.target.value)}
                      fullWidth
                      disabled={detailsLocked}
                    />
                  </Grid>
                  <Grid size={{ xs: 4 }}>
                    <TextField
                      label="Last Name"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      fullWidth
                      required
                      disabled={detailsLocked}
                      error={!!errors.lastName}
                      helperText={errors.lastName}
                    />
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <TextField
                      select
                      label="Department"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      fullWidth
                      required
                      SelectProps={{ native: true }}
                      disabled={detailsLocked}
                    >
                      <option value=""></option>
                      {departmentOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </TextField>
                    {errors.department && (
                      <Typography
                        variant="body2"
                        color="error"
                        sx={{ mt: 0.5 }}
                      >
                        {errors.department}
                      </Typography>
                    )}
                  </Grid>
                  <Grid size={{ xs: 6 }}>
                    <TextField
                      select
                      label="Designation"
                      value={designation}
                      onChange={(e) => setDesignation(e.target.value)}
                      fullWidth
                      required
                      SelectProps={{ native: true }}
                      disabled={detailsLocked}
                      helperText={
                        isGeneralManagerOrAbove(designation)
                          ? "GM & above: Directly routes to HR, IT & Management (HOD approval skipped)"
                          : ""
                      }
                    >
                      <option value=""></option>
                      {designationOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </TextField>
                    {errors.designation && (
                      <Typography
                        variant="body2"
                        color="error"
                        sx={{ mt: 0.5 }}
                      >
                        {errors.designation}
                      </Typography>
                    )}
                  </Grid>
                </Grid>
              </CardContent>
            </Card>

            {/* Request New Asset */}
            <Card sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
                  Request New Asset
                </Typography>
                <Card sx={{ mb: 3 }}>
                  <CardContent>
                    <Grid container spacing={2}>
                      <Grid size={{ xs: 4 }}>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={assetRequest.laptop}
                              onChange={(e) =>
                                setAssetRequest({
                                  ...assetRequest,
                                  laptop: e.target.checked,
                                })
                              }
                            />
                          }
                          label="💻 Laptop"
                        />
                      </Grid>
                      <Grid size={{ xs: 4 }}>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={assetRequest.desktop}
                              onChange={(e) =>
                                setAssetRequest({
                                  ...assetRequest,
                                  desktop: e.target.checked,
                                })
                              }
                            />
                          }
                          label="🖥️ Desktop"
                        />
                      </Grid>
                      <Grid size={{ xs: 4 }}>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={assetRequest.printer}
                              onChange={(e) =>
                                setAssetRequest({
                                  ...assetRequest,
                                  printer: e.target.checked,
                                })
                              }
                            />
                          }
                          label="🖨️ Printer"
                        />
                      </Grid>
                      <Grid size={{ xs: 4 }}>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={assetRequest.monitor}
                              onChange={(e) =>
                                setAssetRequest({
                                  ...assetRequest,
                                  monitor: e.target.checked,
                                })
                              }
                            />
                          }
                          label="🖥️ Monitor"
                        />
                      </Grid>
                      <Grid size={{ xs: 4 }}>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={assetRequest.storage}
                              onChange={(e) =>
                                setAssetRequest({
                                  ...assetRequest,
                                  storage: e.target.checked,
                                })
                              }
                            />
                          }
                          label="💾 External Storage Media"
                        />
                      </Grid>
                      <Grid size={{ xs: 4 }}>
                        <FormControlLabel
                          control={
                            <Checkbox
                              checked={assetRequest.other}
                              onChange={(e) =>
                                setAssetRequest({
                                  ...assetRequest,
                                  other: e.target.checked,
                                })
                              }
                            />
                          }
                          label="🔧 Other Asset"
                        />
                      </Grid>
                      {assetRequest.other && (
                        <Grid size={{ xs: 12 }}>
                          <TextField
                            label="Specify Other Asset"
                            value={assetRequest.otherText}
                            onChange={(e) =>
                              setAssetRequest({
                                ...assetRequest,
                                otherText: e.target.value,
                              })
                            }
                            fullWidth
                            error={!!errors.otherText}
                            helperText={errors.otherText}
                          />
                        </Grid>
                      )}
                    </Grid>
                    {Object.entries(assetRequest).filter(
                      ([k, v]) => v && k !== "otherText"
                    ).length === 0 && (
                        <Typography
                          variant="body2"
                          sx={{ mt: 1 }}
                          color="text.secondary"
                        >
                          Select at least one asset to proceed.
                        </Typography>
                      )}
                    {errors.assets && (
                      <Typography variant="body2" color="error" sx={{ mt: 1 }}>
                        {errors.assets}
                      </Typography>
                    )}
                  </CardContent>
                </Card>
              </CardContent>
            </Card>

            {/* Justification */}
            <Card sx={{ mb: 3 }}>
              <CardContent>
                <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
                  Justification
                </Typography>
                <TextField
                  label="Provide business justification"
                  value={justification}
                  onChange={(e) => {
                    setJustification(e.target.value);
                    // Optional: live validation
                    if (e.target.value.length < 20) {
                      setErrors((prev) => ({
                        ...prev,
                        justification: "Minimum 20 characters required",
                      }));
                    } else {
                      setErrors((prev) => ({ ...prev, justification: "" }));
                    }
                  }}
                  fullWidth
                  required
                  multiline
                  minRows={3}
                  error={!!errors.justification}
                  helperText={errors.justification || "Minimum 20 characters"}
                />
                <Typography variant="h6" sx={{ mb: 1, fontWeight: 600 }}>
                  Requester Details
                </Typography>
                <Grid container spacing={2}>
                  <Grid size={{ xs: 4 }}>
                    <TextField
                      label="Requester Employee ID"
                      value={requesterEmpId}
                      onChange={(e) =>
                        setRequesterEmpId(e.target.value.toUpperCase())
                      }
                      placeholder="AP1234"
                      fullWidth
                      required
                      inputProps={{
                        pattern: "^AP\\d{4}$", // AP followed by 4 digits
                        title: "Employee ID must be in AP1234 format",
                        maxLength: 6,
                      }}
                      error={
                        !!requesterEmpId && !/^AP\d{4}$/.test(requesterEmpId)
                      }
                      helperText={
                        requesterEmpId && !/^AP\d{4}$/.test(requesterEmpId)
                          ? "Format must be AP followed by 4 digits (e.g., AP1234)"
                          : ""
                      }
                    />
                  </Grid>

                  <Grid size={{ xs: 4 }}>
                    <TextField
                      label="Requester Name"
                      value={requesterName}
                      onChange={(e) => setRequesterName(e.target.value)}
                      fullWidth
                      required
                    />
                  </Grid>
                  <Grid size={{ xs: 4 }}>
                    <TextField
                      label="Requester Email"
                      type="email"
                      value={requesterEmail}
                      onChange={handleEmailChange}
                      fullWidth
                      required
                      error={error}
                      helperText={
                        error ? "Email must end with @apotheconpharma.com" : ""
                      }
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
            <Button type="submit" variant="contained" color="primary">
              Submit Request
            </Button>
          </form>
        </Paper>
      </Box>

      {/* Review + Head Modal */}
      <Dialog
        open={showHodModal}
        onClose={() => setShowHodModal(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle
          sx={{
            fontWeight: "bold",
            textAlign: "center",
            bgcolor: "primary.main",
            color: "white",
          }}
        >
          Review & Confirm Request
        </DialogTitle>

        <DialogContent dividers sx={{ bgcolor: "#fafafa" }}>
          {/* Employee Details */}
          <Box
            sx={{
              mb: 3,
              p: 2,
              borderRadius: 2,
              bgcolor: "white",
              boxShadow: 1,
            }}
          >
            <Typography variant="h6" color="primary" gutterBottom>
              Employee Details
            </Typography>
            <Grid container spacing={1}>
              <Grid size={{ xs: 6 }}>
                <b>Name:</b> {firstName} {secondName} {lastName}
              </Grid>
              <Grid size={{ xs: 6 }}>
                <b>Employee ID:</b> {employeeId}
              </Grid>
              <Grid size={{ xs: 6 }}>
                <b>Department:</b> {department}
              </Grid>
              <Grid size={{ xs: 6 }}>
                <b>Designation:</b> {designation}
              </Grid>
            </Grid>
          </Box>

          {/* Requested Assets */}
          <Box
            sx={{
              mb: 3,
              p: 2,
              borderRadius: 2,
              bgcolor: "white",
              boxShadow: 1,
            }}
          >
            <Typography variant="h6" color="primary" gutterBottom>
              Requested Assets
            </Typography>
            {Object.entries(assetRequest).filter(
              ([k, v]) => v && k !== "otherText"
            ).length > 0 ? (
              <table style={{ width: "100%", borderCollapse: "collapse" }}>
                <thead>
                  <tr style={{ background: "#eef2ff" }}>
                    <th style={{ padding: 8, textAlign: "left" }}>Asset</th>
                    <th style={{ padding: 8, textAlign: "left" }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(assetRequest)
                    .filter(([k, v]) => v && k !== "otherText")
                    .map(([k]) => (
                      <tr key={k}>
                        <td
                          style={{ padding: 8, borderBottom: "1px solid #ddd" }}
                        >
                          {k}
                        </td>
                        <td
                          style={{ padding: 8, borderBottom: "1px solid #ddd" }}
                        >
                          {k === "other"
                            ? assetRequest.otherText || "-"
                            : "Requested"}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            ) : (
              <Typography color="text.secondary">
                No assets selected.
              </Typography>
            )}
          </Box>

          {/* Request Metadata */}
          <Box
            sx={{
              mb: 3,
              p: 2,
              borderRadius: 2,
              bgcolor: "white",
              boxShadow: 1,
            }}
          >
            <Typography variant="h6" color="primary" gutterBottom>
              Request Info
            </Typography>
            <Grid container spacing={1}>
              <Grid size={{ xs: 6 }}>
                <b>Requester ID:</b> {requesterEmpId}
              </Grid>
              <Grid size={{ xs: 6 }}>
                <b>Requester Name:</b> {requesterName}
              </Grid>
              <Grid size={{ xs: 6 }}>
                <b>Requester Email:</b> {requesterEmail}
              </Grid>

              <Grid size={{ xs: 6 }}>
                <b>Request Date:</b> {requestDate}
              </Grid>
              <Grid size={{ xs: 12 }}>
                <b>Justification:</b> {justification}
              </Grid>
            </Grid>
          </Box>
          {sendingEmail && (
            <Box
              sx={{
                position: "fixed",
                top: 0,
                left: 0,
                width: "100vw",
                height: "100vh",
                backgroundColor: "rgba(255, 255, 255, 0.7)",
                zIndex: 2000,
                display: "flex",
                flexDirection: "column",
                justifyContent: "center",
                alignItems: "center",
                backdropFilter: "blur(6px)",
              }}
            >
              <CircularProgress size={60} thickness={5} color="primary" />
              <Typography
                variant="h6"
                mt={2}
                sx={{ color: "#1976d2", fontWeight: 500 }}
              >
                Submitting, please wait...
              </Typography>
            </Box>
          )}
          {/* HOD Selection / Direct Flow */}
          <Box
            sx={{
              mb: 2,
              p: 2,
              borderRadius: 2,
              bgcolor: "white",
              boxShadow: 1,
            }}
          >
            <Typography variant="h6" color="primary" gutterBottom>
              {isGeneralManagerOrAbove(designation)
                ? "Approval Flow"
                : "Select Department Head"}
            </Typography>

            {isGeneralManagerOrAbove(designation) ? (
              <Alert severity="info" sx={{ mt: 1 }}>
                As your designation is <strong>{designation}</strong> (General Manager or above), Department Head approval is not required. This request will be routed directly to:
                <Box sx={{ mt: 1, fontWeight: 600, color: "#1976d2" }}>
                  HR &amp; ADMIN Head &rarr; IT &amp; SAP Head &rarr; Management
                </Box>
              </Alert>
            ) : hods.length === 0 ? (
              <Alert severity="warning">
                No department head found for <strong>{department}</strong>.
                Please verify your department selection or contact Admin.
              </Alert>
            ) : (
              <>
                <Typography variant="body1" sx={{ mb: 1 }}>
                  The following Head(s) were found for the{" "}
                  <strong>{department}</strong> department:
                </Typography>

                {/* Radio-based selection — no preselection */}
                <RadioGroup
                  value={hodEmployeeId || ""}
                  onChange={(e) => {
                    const selected = hods.find(
                      (h) => h.employeeId === e.target.value
                    );
                    if (selected) {
                      setHodEmployeeId(selected.employeeId);
                      setHodEmail(selected.email);
                    }
                  }}
                >
                  {hods.map((h) => (
                    <Card key={h.employeeId} variant="outlined" sx={{ mb: 1 }}>
                      <CardContent>
                        <FormControlLabel
                          value={h.employeeId}
                          control={<Radio />}
                          label={
                            <Box>
                              <Typography variant="subtitle1" fontWeight={600}>
                                {h.firstName} {h.secondName || ""} {h.lastName}
                              </Typography>
                              <Typography variant="body2">
                                <strong>ID:</strong> {h.employeeId}
                              </Typography>
                              <Typography variant="body2">
                                <strong>Email:</strong> {h.email}
                              </Typography>
                              <Typography variant="body2">
                                <strong>Roles:</strong>{" "}
                                {h.userRoles?.join(", ")}
                              </Typography>
                              <Typography variant="body2">
                                <strong>Departments:</strong>{" "}
                                {h.departments?.join(", ")}
                              </Typography>
                            </Box>
                          }
                        />
                      </CardContent>
                    </Card>
                  ))}
                </RadioGroup>
              </>
            )}
          </Box>
        </DialogContent>

        <DialogActions sx={{ justifyContent: "space-between", p: 2 }}>
          <Button
            onClick={() => setShowHodModal(false)}
            color="error"
            variant="outlined"
          >
            Cancel
          </Button>
          <Button
            onClick={handleHodSubmit}
            variant="contained"
            disabled={
              sendingEmail ||
              (!isGeneralManagerOrAbove(designation) && !hodEmployeeId)
            }
          >
            Confirm & Submit
          </Button>
        </DialogActions>
      </Dialog>

      {/* Status Modals */}
      <Dialog
        open={showSuccess}
        onClose={() => setShowSuccess(false)}
        sx={{ zIndex: 3000 }}
      >
        <DialogTitle>Success</DialogTitle>
        <DialogContent>
          <Typography>
            {submitStatus === "success"
              ? "Request submitted successfully!"
              : "Employee details loaded!"}
          </Typography>
          {createdRequestNumber && (
            <Box mt={1}>
              <strong>Request Number:</strong> {createdRequestNumber}
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowSuccess(false)}>OK</Button>
        </DialogActions>
      </Dialog>

      <Dialog
        open={showError}
        onClose={() => setShowError(false)}
        sx={{ zIndex: 3000 }}
      >
        <DialogTitle>Error</DialogTitle>
        <DialogContent>
          <Typography>
            {autoFillError || "Submission failed. Please try again."}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setShowError(false)}>OK</Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default RequestAssetForm;
