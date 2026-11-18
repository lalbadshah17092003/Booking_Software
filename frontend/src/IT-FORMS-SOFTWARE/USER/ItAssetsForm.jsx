import React, { useState, useEffect } from "react";
import axios from "axios";
import logo from "../../styles/Logo-apo.png";
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  FormGroup,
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
  IconButton,
  Collapse,
  Divider,
} from "@mui/material";
import { ExpandMore, ExpandLess } from "@mui/icons-material";

// ==================== CONSTANTS & CONFIG ====================
const API_BASE = process.env.REACT_APP_API_BASE || "https://01-30225:1010";

const DEPARTMENT_OPTIONS = [
  "Management", "QA - API", "QA - Compliance", "QA - Formulation",
  "Quality Control", "QC - Micro", "R&D", "R&D - Peptide & Poly",
  "IPR", "R&D - HYD", "ADL - HYD", "ADL - API", "ADL - Formulation",
  "ADL - In-Vitro", "LVAPI", "SVAPI", "PEPTIDE", "Formulation Production",
  "New OSD Manufacturing", "F&D [OSD / Injectables]", "F&D [Packaging Dvpt.]",
  "Engineering & Utillity", "Projects", "EHS", "Regulatory Affairs",
  "Liasion", "Project Management", "PPIC", "Sales & BD", "F&A",
  "Purchase", "IT & SAP", "Stores", "HR & ADMIN",
];

const DESIGNATION_OPTIONS = [
  "Intern", "Trainee", "Jr Officer", "Officer", "Sr Officer", "Executive",
  "Sr Executive", "Assistant Manager", "Deputy Manager", "Manager",
  "Senior Manager", "Assistant General Manager", "Deputy General Manager",
  "General Manager", "Senior General Manager", "AVP", "VP",
];

const ROLE_MAP = {
  Management: "Management", "QA - API": "QA - API Head",
  "QA - Compliance": "QA - Compliance Head", "QA - Formulation": "QA - Formulation Head",
  "Quality Control": "Quality Control Head", "QC - Micro": "QC - Micro Head",
  "R&D": "R&D Head", "R&D - Peptide & Poly": "R&D - Peptide & Poly Head",
  IPR: "IPR Head", "R&D - HYD": "R&D - HYD Head",
  "ADL - HYD": "ADL - HYD Head", "ADL - API": "ADL - API Head",
  "ADL - Formulation": "ADL - Formulation Head", "ADL - In-Vitro": "ADL - In-Vitro Head",
  LVAPI: "LVAPI Head", SVAPI: "SVAPI Head", PEPTIDE: "PEPTIDE Head",
  "Formulation Production": "Formulation Production Head",
  "New OSD Manufacturing": "New OSD Manufacturing Head",
  "F&D [OSD / Injectables]": "F&D [OSD / Injectables] Head",
  "F&D [Packaging Dvpt.]": "F&D [Packaging Dvpt.] Head",
  "Engineering & Utillity": "Engineering & Utillity Head",
  Projects: "Projects Head", EHS: "EHS Head",
  "Regulatory Affairs": "Regulatory Affairs Head", Liasion: "Liasion Head",
  "Project Management": "Project Management Head", PPIC: "PPIC Head",
  "Sales & BD": "Sales & BD Head", "F&A": "F&A Head", Purchase: "Purchase Head",
  "IT & SAP": "IT & SAP Head", Stores: "Stores Head", "HR & ADMIN": "HR & ADMIN Head",
};

const IT_ASSET_TYPES = [
  { id: "monitor", label: "Monitor", hasDetails: false, hasOldAssetId: true, newEnabled: false, replacementEnabled: true, assetDeactivationEnabled: true, transferEnabled: true },
  { id: "cpu", label: "CPU", hasDetails: false, hasOldAssetId: true, newEnabled: false, replacementEnabled: true, assetDeactivationEnabled: true, transferEnabled: true },
  { id: "keyboard", label: "Keyboard", hasDetails: false, hasOldAssetId: true, newEnabled: true, replacementEnabled: true, assetDeactivationEnabled: true, transferEnabled: true },
  { id: "mouse", label: "Mouse", hasDetails: false, hasOldAssetId: true, newEnabled: true, replacementEnabled: true, assetDeactivationEnabled: true, transferEnabled: true },
  { id: "telephone", label: "Telephone", hasDetails: false, hasOldAssetId: true, newEnabled: true, replacementEnabled: true, assetDeactivationEnabled: true, transferEnabled: true },
  { id: "pendrive", label: "Pendrive", hasDetails: false, hasOldAssetId: true, newEnabled: true, replacementEnabled: true, assetDeactivationEnabled: true, transferEnabled: true },
  { id: "other", label: "Other Assets", hasDetails: false, hasOldAssetId: false, newEnabled: true, replacementEnabled: true, assetDeactivationEnabled: true, transferEnabled: true },
];

// ==================== INITIAL STATE ====================
const INITIAL_ASSET_DETAILS = {
  monitor: { new: "", replacement: "", oldAssetId: "", assetDeactivation: { assetId: "", userName: "", employeeCode: "", remark: "" }, transfer: { assetId: "", currentUserName: "", currentEmployeeCode: "", currentEmailId: "", currentUserId: "", newUserName: "", newEmployeeCode: "", remark: "" } },
  cpu: { new: "", replacement: "", oldAssetId: "", assetDeactivation: { assetId: "", userName: "", employeeCode: "", remark: "" }, transfer: { assetId: "", currentUserName: "", currentEmployeeCode: "", currentEmailId: "", currentUserId: "", newUserName: "", newEmployeeCode: "", remark: "" } },
  keyboard: { new: "", replacement: "", oldAssetId: "", assetDeactivation: { assetId: "", userName: "", employeeCode: "", remark: "" }, transfer: { assetId: "", currentUserName: "", currentEmployeeCode: "", currentEmailId: "", currentUserId: "", newUserName: "", newEmployeeCode: "", remark: "" } },
  mouse: { new: "", replacement: "", oldAssetId: "", assetDeactivation: { assetId: "", userName: "", employeeCode: "", remark: "" }, transfer: { assetId: "", currentUserName: "", currentEmployeeCode: "", currentEmailId: "", currentUserId: "", newUserName: "", newEmployeeCode: "", remark: "" } },
  telephone: { new: "", replacement: "", oldAssetId: "", assetDeactivation: { assetId: "", userName: "", employeeCode: "", remark: "" }, transfer: { assetId: "", currentUserName: "", currentEmployeeCode: "", currentEmailId: "", currentUserId: "", newUserName: "", newEmployeeCode: "", remark: "" } },
  pendrive: { new: "", replacement: "", oldAssetId: "", assetDeactivation: { assetId: "", userName: "", employeeCode: "", remark: "" }, transfer: { assetId: "", currentUserName: "", currentEmployeeCode: "", currentEmailId: "", currentUserId: "", newUserName: "", newEmployeeCode: "", remark: "" }, allocationType: "permanent", startDate: "", endDate: "", returnDate: "" },
  other: { new: "", replacement: "", oldAssetId: "", assetDeactivation: { assetId: "", userName: "", employeeCode: "", remark: "" }, transfer: { assetId: "", currentUserName: "", currentEmployeeCode: "", currentEmailId: "", currentUserId: "", newUserName: "", newEmployeeCode: "", remark: "" } },
};

const INITIAL_DESKTOP_LAPTOP_DEACTIVATION = {
  desktop: { assetId: "", userName: "", employeeCode: "", remark: "" },
  laptop: { assetId: "", userName: "", employeeCode: "", remark: "" },
};

const INITIAL_SELECTED_DESKTOP_LAPTOP = { desktop: false, laptop: false };
const INITIAL_EXPANDED_DESKTOP_LAPTOP = { desktop: false, laptop: false };
const INITIAL_EMAIL_DEACTIVATION = { userName: "", employeeCode: "", emailId: "", remark: "" };

// ==================== UTILITY FUNCTIONS ====================
const formatEmployeeId = (value) => {
  let raw = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (/^\d{0,4}$/.test(raw)) raw = "AP" + raw;
  if (raw.startsWith("AP")) {
    const digits = raw.slice(2).replace(/[^0-9]/g, "").slice(0, 4);
    raw = "AP" + digits;
  }
  return raw.slice(0, 6);
};

const validateEmail = (email) => email.endsWith("@apotheconpharma.com");

// ==================== CUSTOM HOOKS ====================
const useEmployeeData = (onAutoFillError) => {
  const [allEmployees, setAllEmployees] = useState([]);
  const [autoFillError, setAutoFillError] = useState("");

  useEffect(() => {
    const fetchAllEmployees = async () => {
      try {
        const token = sessionStorage.getItem("token");
        const res = await axios.get(`${API_BASE}/api/staff/universal`, {
          headers: { Authorization: `Bearer ${token}` },
        });

        const normalized = (res.data || []).map((emp) => ({
          ...emp,
          userRoles: emp.userRoles || emp.roles || (emp.role ? [emp.role] : []) || [],
          departments: emp.departments || (emp.department ? [emp.department] : []) || [],
          employeeId: emp.employeeId || emp.empId || emp.id || emp.employeeID || "",
        }));

        setAllEmployees(normalized);
        setAutoFillError("");
      } catch (err) {
        console.error("Error fetching employees:", err);
        setAllEmployees([]);
        setAutoFillError(`Failed to fetch department heads: ${err?.message || String(err)}`);
      }
    };
    fetchAllEmployees();
  }, []);

  useEffect(() => {
    if (autoFillError) {
      onAutoFillError?.(autoFillError);
    }
  }, [autoFillError, onAutoFillError]);

  return { allEmployees, autoFillError, setAutoFillError };
};

const useFormValidation = () => {
  const [errors, setErrors] = useState({});

  const validateField = (name, value, additionalData = {}) => {
    let message = "";

    switch (name) {
      case "employeeId":
        if (!value) message = "Employee ID is required.";
        else if (!/^AP\d{4}$/i.test(value)) message = "Employee ID must follow format AP1234.";
        break;
      case "firstName":
        if (!value) message = "First name is required.";
        break;
      case "lastName":
        if (!value) message = "Last name is required.";
        break;
      case "department":
        if (!value) message = "Department is required.";
        break;
      case "designation":
        if (!value) message = "Designation is required.";
        break;
      case "hodEmail":
        if (!value) message = "Head email is required.";
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) message = "Invalid email format.";
        break;
      default:
        break;
    }

    setErrors((prev) => ({ ...prev, [name]: message }));
    return !message;
  };

  const clearError = (field) => {
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  return { errors, setErrors, validateField, clearError };
};

// ==================== COMPONENTS ====================

// Header Component
const FormHeader = () => (
  <Box sx={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center", mb: 3 }}>
    <Box component="img" src={logo} alt="Company Logo" sx={{ position: "absolute", left: 0, top: "50%", transform: "translateY(-50%)", width: 200, height: "auto" }} />
    <Box textAlign="center">
      <Typography variant="h5" gutterBottom>Annexure - 3</Typography>
      <Typography variant="subtitle1" gutterBottom>IT Assets Request Form</Typography>
    </Box>
  </Box>
);

// Status Dialogs Component
const StatusDialogs = ({
  showSuccess,
  showError,
  onCloseSuccess,
  onCloseError,
  submitStatus,
  submitErrorMessage,
  createdRequestId,
}) => (
  <>
    <Dialog
      open={showSuccess}
      onClose={onCloseSuccess}
      sx={{ zIndex: 3000 }}
    >
      <DialogTitle>Success</DialogTitle>
      <DialogContent>
        <Typography>
          {submitStatus === "success"
            ? "Request submitted successfully!"
            : "Employee details loaded!"}
        </Typography>
        {createdRequestId && (
          <Box mt={1}>
            <strong>Request ID:</strong> {createdRequestId}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCloseSuccess}>OK</Button>
      </DialogActions>
    </Dialog>

    <Dialog
      open={showError}
      onClose={onCloseError}
      sx={{ zIndex: 3000 }}
    >
      <DialogTitle>Error</DialogTitle>
      <DialogContent>
        <Typography>
          {submitErrorMessage || "Submission failed. Please try again."}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCloseError}>OK</Button>
      </DialogActions>
    </Dialog>
  </>
);

// Employee Details Component
const EmployeeDetails = ({ 
  employeeId, setEmployeeId, firstName, setFirstName, secondName, setSecondName,
  lastName, setLastName, department, setDepartment, designation, setDesignation,
  detailsLocked, loading, errors, validateField 
}) => (
  <Card sx={{ mb: 3 }}>
    <CardContent>
      <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>Employee Details</Typography>
      
      <TextField
        label="Employee ID"
        value={employeeId}
        placeholder="AP1234"
        onChange={(e) => setEmployeeId(formatEmployeeId(e.target.value))}
        onBlur={() => validateField("employeeId", employeeId)}
        fullWidth
        required
        inputProps={{ maxLength: 6 }}
        disabled={loading}
        error={!!errors.employeeId}
        helperText={errors.employeeId}
        sx={{ mb: 2 }}
      />

      {loading && <CircularProgress size={20} sx={{ mb: 2 }} />}

      <Grid container spacing={2}>
        <Grid size={{ xs: 4 }}>
          <TextField
            label="First Name"
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            onBlur={() => validateField("firstName", firstName)}
            fullWidth required disabled={detailsLocked}
            error={!!errors.firstName} helperText={errors.firstName}
          />
        </Grid>
        <Grid size={{ xs: 4 }}>
          <TextField label="Middle Name" value={secondName} onChange={(e) => setSecondName(e.target.value)} fullWidth disabled={detailsLocked} />
        </Grid>
        <Grid size={{ xs: 4 }}>
          <TextField label="Last Name" value={lastName} onChange={(e) => setLastName(e.target.value)} onBlur={() => validateField("lastName", lastName)} fullWidth required disabled={detailsLocked} />
        </Grid>
        <Grid size={{ xs: 6 }}>
          <TextField
            select label="Department" value={department} onChange={(e) => setDepartment(e.target.value)}
            onBlur={() => validateField("department", department)} fullWidth required
            SelectProps={{ native: true }} disabled={detailsLocked}
          >
            <option value=""></option>
            {DEPARTMENT_OPTIONS.map((opt) => (<option key={opt} value={opt}>{opt}</option>))}
          </TextField>
        </Grid>
        <Grid size={{ xs: 6 }}>
          <TextField
            select label="Designation" value={designation} onChange={(e) => setDesignation(e.target.value)}
            onBlur={() => validateField("designation", designation)} fullWidth required
            SelectProps={{ native: true }} disabled={detailsLocked}
          >
            <option value=""></option>
            {DESIGNATION_OPTIONS.map((opt) => (<option key={opt} value={opt}>{opt}</option>))}
          </TextField>
        </Grid>
      </Grid>
    </CardContent>
  </Card>
);

// Request Type Selection Component
const RequestTypeSelector = ({ assetRequestType, setAssetRequestType }) => (
  <Box sx={{ mb: 3 }}>
    <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>Request Type</Typography>
    <FormGroup row>
      <FormControlLabel control={<Radio checked={assetRequestType === "new"} onChange={() => setAssetRequestType("new")} value="new" />} label="New Assets" />
      <FormControlLabel control={<Radio checked={assetRequestType === "replacement"} onChange={() => setAssetRequestType("replacement")} value="replacement" />} label="Replacement Assets" />
      <FormControlLabel control={<Radio checked={assetRequestType === "transfer"} onChange={() => setAssetRequestType("transfer")} value="transfer" />} label="Transfer Assets" />
    </FormGroup>
  </Box>
);

// Asset Card Component
const AssetCard = ({ 
  asset, selected, expanded, onSelect, onToggleExpand, 
  assetRequestType, renderAssetFields, errors, assetDetails,
  desktopLaptopData, desktopLaptopType, onDesktopLaptopChange, onToggleDesktopLaptopExpand
}) => {
  if (desktopLaptopType) {
    return (
      <Grid size={{ xs: 12, sm: 6, md: 4 }}>
        <Card variant="outlined" sx={{ borderColor: selected ? "primary.main" : "divider", backgroundColor: selected ? "rgba(25, 118, 210, 0.04)" : "background.paper", boxShadow: selected ? 2 : 0, transition: "border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease" }}>
          <CardContent sx={{ p: 2 }}>
            <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <FormControlLabel
                sx={{ m: 0 }}
                control={<Checkbox checked={selected} onChange={(e) => onSelect(desktopLaptopType, e.target.checked)} />}
                label={<Typography variant="body1" fontWeight="medium">{asset.label}</Typography>}
              />
              {selected && (
                <IconButton size="small" sx={{ border: "1px solid", borderColor: "divider", bgcolor: expanded ? "primary.main" : "transparent", color: expanded ? "primary.contrastText" : "text.secondary", "&:hover": { bgcolor: expanded ? "primary.dark" : "action.hover" } }} onClick={() => onToggleDesktopLaptopExpand(desktopLaptopType)}>
                  {expanded ? <ExpandLess /> : <ExpandMore />}
                </IconButton>
              )}
            </Box>
            <Collapse in={selected && expanded}>
              <DesktopLaptopDeactivationFields type={desktopLaptopType} data={desktopLaptopData} onChange={onDesktopLaptopChange} errors={errors} />
            </Collapse>
          </CardContent>
        </Card>
      </Grid>
    );
  }

  return (
    <Grid size={{ xs: 12, sm: 6, md: 4 }}>
      <Card variant="outlined" sx={{ borderColor: selected ? "primary.main" : "divider", backgroundColor: selected ? "rgba(25, 118, 210, 0.04)" : "background.paper", boxShadow: selected ? 2 : 0, transition: "border-color 0.2s ease, box-shadow 0.2s ease, background-color 0.2s ease" }}>
        <CardContent sx={{ p: 2 }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <FormControlLabel
              sx={{ m: 0 }}
              control={<Checkbox checked={selected} onChange={(e) => onSelect(asset.id, e.target.checked)} />}
              label={<Typography variant="body1" fontWeight="medium">{asset.label}</Typography>}
            />
            {selected && (
              <IconButton size="small" sx={{ border: "1px solid", borderColor: "divider", bgcolor: expanded ? "primary.main" : "transparent", color: expanded ? "primary.contrastText" : "text.secondary", "&:hover": { bgcolor: expanded ? "primary.dark" : "action.hover" } }} onClick={() => onToggleExpand(asset.id)}>
                {expanded ? <ExpandLess /> : <ExpandMore />}
              </IconButton>
            )}
          </Box>
          {renderAssetFields(asset, selected, expanded)}
        </CardContent>
      </Card>
    </Grid>
  );
};

// Asset Detail Fields Components
const AssetDeactivationFields = ({ assetId, details, errors, onChange }) => (
  <Box sx={{ mt: 2, p: 2, borderRadius: 2, bgcolor: "grey.50", border: "1px solid", borderColor: "divider" }}>
    <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600, color: 'error.main' }}>Asset Deactivation Details</Typography>
    <TextField label="Asset ID" value={details?.assetId || ""} onChange={(e) => onChange(assetId, "assetDeactivation", "assetId", e.target.value)} fullWidth required placeholder="Enter asset ID" size="small" sx={{ mb: 1.5 }} error={!!errors[`${assetId}_assetDeactivation_assetId`]} helperText={errors[`${assetId}_assetDeactivation_assetId`]} />
    <TextField label="User Name" value={details?.userName || ""} onChange={(e) => onChange(assetId, "assetDeactivation", "userName", e.target.value)} fullWidth required placeholder="Enter user name" size="small" sx={{ mb: 1.5 }} error={!!errors[`${assetId}_assetDeactivation_userName`]} helperText={errors[`${assetId}_assetDeactivation_userName`]} />
    <TextField label="Employee Code" value={details?.employeeCode || ""} onChange={(e) => onChange(assetId, "assetDeactivation", "employeeCode", e.target.value)} fullWidth required placeholder="Enter employee code" size="small" sx={{ mb: 1.5 }} error={!!errors[`${assetId}_assetDeactivation_employeeCode`]} helperText={errors[`${assetId}_assetDeactivation_employeeCode`]} />
    <TextField label="Remark" value={details?.remark || ""} onChange={(e) => onChange(assetId, "assetDeactivation", "remark", e.target.value)} fullWidth required multiline minRows={2} placeholder="Enter reason for asset deactivation..." sx={{ mb: 1 }} error={!!errors[`${assetId}_assetDeactivation_remark`]} helperText={errors[`${assetId}_assetDeactivation_remark`] || "Explain in detail why deactivation is needed"} />
  </Box>
);

const TransferFields = ({ assetId, details, errors, onChange }) => (
  <Box sx={{ mt: 2, p: 2, borderRadius: 2, bgcolor: "grey.50", border: "1px solid", borderColor: "divider" }}>
    <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600, color: 'info.main' }}>Asset Transfer Details</Typography>
    
    <Typography variant="caption" sx={{ display: 'block', mb: 1, fontWeight: 600 }}>Current User Details</Typography>
    <TextField label="Asset ID" value={details?.assetId || ""} onChange={(e) => onChange(assetId, "transfer", "assetId", e.target.value)} fullWidth required placeholder="Enter asset ID" size="small" sx={{ mb: 1.5 }} error={!!errors[`${assetId}_transfer_assetId`]} helperText={errors[`${assetId}_transfer_assetId`]} />
    <TextField label="Current User Name" value={details?.currentUserName || ""} onChange={(e) => onChange(assetId, "transfer", "currentUserName", e.target.value)} fullWidth required placeholder="Enter current user name" size="small" sx={{ mb: 1.5 }} error={!!errors[`${assetId}_transfer_currentUserName`]} helperText={errors[`${assetId}_transfer_currentUserName`]} />
    <TextField label="Current Employee Code" value={details?.currentEmployeeCode || ""} onChange={(e) => onChange(assetId, "transfer", "currentEmployeeCode", e.target.value)} fullWidth required placeholder="Enter current employee code" size="small" sx={{ mb: 1.5 }} error={!!errors[`${assetId}_transfer_currentEmployeeCode`]} helperText={errors[`${assetId}_transfer_currentEmployeeCode`]} />
    <TextField label="Current Email ID (Optional)" value={details?.currentEmailId || ""} onChange={(e) => onChange(assetId, "transfer", "currentEmailId", e.target.value)} fullWidth placeholder="Enter current email ID" size="small" sx={{ mb: 1.5 }} />
    <TextField label="Current User ID (Optional)" value={details?.currentUserId || ""} onChange={(e) => onChange(assetId, "transfer", "currentUserId", e.target.value)} fullWidth placeholder="Enter current user ID" size="small" sx={{ mb: 1.5 }} />

    <Divider sx={{ my: 2 }} />
    
    <Typography variant="caption" sx={{ display: 'block', mb: 1, fontWeight: 600 }}>New User Details</Typography>
    <TextField label="New User Name" value={details?.newUserName || ""} onChange={(e) => onChange(assetId, "transfer", "newUserName", e.target.value)} fullWidth required placeholder="Enter new user name" size="small" sx={{ mb: 1.5 }} error={!!errors[`${assetId}_transfer_newUserName`]} helperText={errors[`${assetId}_transfer_newUserName`]} />
    <TextField label="New Employee Code" value={details?.newEmployeeCode || ""} onChange={(e) => onChange(assetId, "transfer", "newEmployeeCode", e.target.value)} fullWidth required placeholder="Enter new employee code" size="small" sx={{ mb: 1.5 }} error={!!errors[`${assetId}_transfer_newEmployeeCode`]} helperText={errors[`${assetId}_transfer_newEmployeeCode`]} />
    
    <Typography variant="caption" sx={{ display: 'block', mb: 1, fontWeight: 600, mt: 1 }}>Transfer Reason</Typography>
    <TextField label="Remark" value={details?.remark || ""} onChange={(e) => onChange(assetId, "transfer", "remark", e.target.value)} fullWidth required multiline minRows={2} placeholder="Enter reason for transfer..." sx={{ mb: 1 }} error={!!errors[`${assetId}_transfer_remark`]} helperText={errors[`${assetId}_transfer_remark`] || "Explain in detail why transfer is needed"} />
  </Box>
);

const PendriveNewFields = ({ assetId, details, errors, onChange }) => (
  <Box sx={{ mt: 2, p: 2, borderRadius: 2, bgcolor: "grey.50", border: "1px solid", borderColor: "divider" }}>
    <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: 'success.main' }}>Pendrive Allocation Details</Typography>
    
    <FormGroup sx={{ mb: 2 }}>
      <FormControlLabel control={<Radio checked={details?.allocationType === "permanent"} onChange={() => { onChange(assetId, "new", "allocationType", "permanent"); onChange(assetId, "new", "startDate", ""); onChange(assetId, "new", "endDate", ""); onChange(assetId, "new", "returnDate", ""); }} value="permanent" />} label="Permanent Allocation" />
      <FormControlLabel control={<Radio checked={details?.allocationType === "temporary"} onChange={() => onChange(assetId, "new", "allocationType", "temporary")} value="temporary" />} label="Temporary Allocation" />
    </FormGroup>

    {details?.allocationType === "temporary" && (
      <Grid container spacing={2}>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Receive Date" type="date" value={details?.startDate || ""} onChange={(e) => onChange(assetId, "new", "startDate", e.target.value)} fullWidth required InputLabelProps={{ shrink: true }} inputProps={{ min: new Date().toISOString().split('T')[0] }} size="small" error={!!errors[`${assetId}_startDate`]} helperText={errors[`${assetId}_startDate`]} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Return Date" type="date" value={details?.endDate || ""} onChange={(e) => onChange(assetId, "new", "endDate", e.target.value)} fullWidth required InputLabelProps={{ shrink: true }} inputProps={{ min: details?.startDate || new Date().toISOString().split('T')[0] }} size="small" error={!!errors[`${assetId}_endDate`]} helperText={errors[`${assetId}_endDate`]} />
        </Grid>
      </Grid>
    )}
  </Box>
);

const OtherNewFields = ({ assetId, details, onChange }) => (
  <Box sx={{ mt: 2, p: 2, borderRadius: 2, bgcolor: "grey.50", border: "1px solid", borderColor: "divider" }}>
    <Grid container spacing={2}>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField label="Specifications (Optional)" value={details?.brand || ""} onChange={(e) => onChange(assetId, "new", "brand", e.target.value)} fullWidth placeholder="Assets " size="small" sx={{ mb: 2 }} />
      </Grid>
      <Grid size={{ xs: 12, sm: 6 }}>
        <TextField label="Quantity (Optional)" value={details?.model || ""} onChange={(e) => onChange(assetId, "new", "model", e.target.value)} fullWidth placeholder="e.g., 1, 2, etc." size="small" sx={{ mb: 2 }} />
      </Grid>
    </Grid>
  </Box>
);

const DesktopLaptopDeactivationFields = ({ type, data, errors, onChange }) => (
  <Box sx={{ mt: 2, p: 2, borderRadius: 2, bgcolor: "grey.50", border: "1px solid", borderColor: "divider" }}>
    <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600, color: 'error.main' }}>{type === "desktop" ? "Desktop" : "Laptop"} Deactivation Details</Typography>
    <TextField label="Asset ID" value={data?.assetId || ""} onChange={(e) => onChange(type, "assetId", e.target.value)} fullWidth required placeholder="Enter asset ID" size="small" sx={{ mb: 1.5 }} error={!!errors[`${type}_assetId`]} helperText={errors[`${type}_assetId`]} />
    <TextField label="User Name" value={data?.userName || ""} onChange={(e) => onChange(type, "userName", e.target.value)} fullWidth required placeholder="Enter user name" size="small" sx={{ mb: 1.5 }} error={!!errors[`${type}_userName`]} helperText={errors[`${type}_userName`]} />
    <TextField label="Employee Code" value={data?.employeeCode || ""} onChange={(e) => onChange(type, "employeeCode", e.target.value)} fullWidth required placeholder="Enter employee code" size="small" sx={{ mb: 1.5 }} error={!!errors[`${type}_employeeCode`]} helperText={errors[`${type}_employeeCode`]} />
    <TextField label="Remark" value={data?.remark || ""} onChange={(e) => onChange(type, "remark", e.target.value)} fullWidth required multiline minRows={2} placeholder={`Enter reason for ${type} deactivation...`} sx={{ mb: 1 }} error={!!errors[`${type}_remark`]} helperText={errors[`${type}_remark`] || `Explain in detail why deactivation is needed`} />
  </Box>
);

const EmailDeactivationForm = ({ emailDeactivation, errors, onChange }) => (
  <Box sx={{ mb: 2 }}>
    <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600, color: 'error.main' }}>Email Deactivation Details</Typography>
    <Card variant="outlined" sx={{ p: 2 }}>
      <Grid container spacing={2}>
        <Grid size={{ xs: 12 }}>
          <TextField label="User Name" value={emailDeactivation.userName} onChange={(e) => onChange("userName", e.target.value)} fullWidth required placeholder="Enter user name" error={!!errors.emailDeactivation_userName} helperText={errors.emailDeactivation_userName} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Employee Code" value={emailDeactivation.employeeCode} onChange={(e) => onChange("employeeCode", e.target.value)} fullWidth required placeholder="Enter employee code" error={!!errors.emailDeactivation_employeeCode} helperText={errors.emailDeactivation_employeeCode} />
        </Grid>
        <Grid size={{ xs: 12, sm: 6 }}>
          <TextField label="Email ID" value={emailDeactivation.emailId} onChange={(e) => onChange("emailId", e.target.value)} fullWidth required placeholder="Enter email ID" error={!!errors.emailDeactivation_emailId} helperText={errors.emailDeactivation_emailId} />
        </Grid>
        <Grid size={{ xs: 12 }}>
          <TextField label="Remark" value={emailDeactivation.remark} onChange={(e) => onChange("remark", e.target.value)} fullWidth required multiline minRows={3} placeholder="Enter reason for email deactivation..." error={!!errors.emailDeactivation_remark} helperText={errors.emailDeactivation_remark || "Explain in detail why email deactivation is needed (minimum 10 characters)"} />
        </Grid>
      </Grid>
    </Card>
  </Box>
);

const JustificationAndRequester = ({ 
  assetRequestType, justification, setJustification, errors, setErrors,
  requesterEmpId, setRequesterEmpId, requesterName, setRequesterName,
  requesterEmail, setRequesterEmail, emailError, setEmailError 
}) => {
  const handleRequesterEmailChange = (e) => {
    const value = e.target.value;
    setRequesterEmail(value);
    setEmailError(value && !validateEmail(value));
  };

  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        {assetRequestType !== "emailDeactivation" && (
          <>
            <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>Justification</Typography>
            <TextField
              label="Provide business justification for this request"
              value={justification}
              onChange={(e) => {
                setJustification(e.target.value);
                if (e.target.value.length < 20) {
                  setErrors((prev) => ({ ...prev, justification: "Minimum 20 characters required" }));
                } else {
                  setErrors((prev) => ({ ...prev, justification: "" }));
                }
              }}
              fullWidth required multiline minRows={3}
              error={!!errors.justification}
              helperText={errors.justification || "Minimum 20 characters"}
              sx={{ mb: 3 }}
            />
          </>
        )}

        <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>Requester Details</Typography>
        <Grid container spacing={2}>
          <Grid size={{ xs: 4 }}>
            <TextField
              label="Requester Employee ID" value={requesterEmpId}
              onChange={(e) => setRequesterEmpId(e.target.value.toUpperCase())}
              placeholder="AP1234" fullWidth required inputProps={{ pattern: "^AP\\d{4}$", maxLength: 6 }}
              error={!!requesterEmpId && !/^AP\d{4}$/.test(requesterEmpId)}
              helperText={requesterEmpId && !/^AP\d{4}$/.test(requesterEmpId) ? "Format must be AP followed by 4 digits (e.g., AP1234)" : ""}
            />
          </Grid>
          <Grid size={{ xs: 4 }}>
            <TextField label="Requester Name" value={requesterName} onChange={(e) => setRequesterName(e.target.value)} fullWidth required />
          </Grid>
          <Grid size={{ xs: 4 }}>
            <TextField label="Requester Email" type="email" value={requesterEmail} onChange={handleRequesterEmailChange} fullWidth required error={emailError} helperText={emailError ? "Email must end with @apotheconpharma.com" : ""} />
          </Grid>
        </Grid>
      </CardContent>
    </Card>
  );
};

// HOD Selection Modal Component
const HODSelectionModal = ({ 
  open, onClose, assetRequestType, hodEmployeeId, setHodEmployeeId, hodEmail, setHodEmail,
  hods, autoFillError, sendingEmail, onSubmit, firstName, secondName, lastName, employeeId,
  department, designation, selectedAssets, selectedDesktopLaptop, assetDetails,
  desktopLaptopDeactivation, emailDeactivation, justification, requesterEmpId,
  requesterName, requesterEmail, requestDate
}) => {
  const getRequestTypeLabel = (type) => {
    const labels = {
      new: "New Assets", replacement: "Replacement Assets",
      assetDeactivation: "Asset Deactivation", emailDeactivation: "Email Deactivation",
      transfer: "Asset/ID Transfer",
    };
    return labels[type] || type;
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ fontWeight: "bold", textAlign: "center", bgcolor: "primary.main", color: "white" }}>
        Review & Confirm {getRequestTypeLabel(assetRequestType)} Request
      </DialogTitle>

      <DialogContent dividers sx={{ bgcolor: "#fafafa" }}>
        {/* Employee Details Summary */}
        <Box sx={{ mb: 3, p: 2, borderRadius: 2, bgcolor: "white", boxShadow: 1 }}>
          <Typography variant="h6" color="primary" gutterBottom>Employee Details</Typography>
          <Grid container spacing={1}>
            <Grid size={{ xs: 6 }}><b>Name:</b> {firstName} {secondName} {lastName}</Grid>
            <Grid size={{ xs: 6 }}><b>Employee ID:</b> {employeeId}</Grid>
            <Grid size={{ xs: 6 }}><b>Department:</b> {department}</Grid>
            <Grid size={{ xs: 6 }}><b>Designation:</b> {designation}</Grid>
          </Grid>
        </Box>

        {/* Request Details Summary */}
        <Box sx={{ mb: 3, p: 2, borderRadius: 2, bgcolor: "white", boxShadow: 1 }}>
          <Typography variant="h6" color="primary" gutterBottom>Request Details</Typography>
          <Typography variant="subtitle1" sx={{ mb: 2 }}><b>Request Type:</b> {getRequestTypeLabel(assetRequestType)}</Typography>

          {assetRequestType === "emailDeactivation" ? (
            <>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>Email Deactivation Details:</Typography>
              <Box sx={{ ml: 2 }}>
                <Typography variant="body2">User Name: {emailDeactivation.userName}</Typography>
                <Typography variant="body2">Employee Code: {emailDeactivation.employeeCode}</Typography>
                <Typography variant="body2">Email ID: {emailDeactivation.emailId}</Typography>
                <Typography variant="body2">Remark: {emailDeactivation.remark}</Typography>
              </Box>
            </>
          ) : (
            <>
              <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>Selected Items:</Typography>
              
              {/* Desktop */}
              {selectedDesktopLaptop.desktop && (
                <Box key="desktop" sx={{ mb: 2, ml: 2 }}>
                  <Typography variant="body1" fontWeight="bold">• Desktop</Typography>
                  <Box sx={{ ml: 3, mt: 0.5 }}>
                    <Typography variant="body2">Asset ID: {desktopLaptopDeactivation.desktop.assetId}</Typography>
                    <Typography variant="body2">User Name: {desktopLaptopDeactivation.desktop.userName}</Typography>
                    <Typography variant="body2">Employee Code: {desktopLaptopDeactivation.desktop.employeeCode}</Typography>
                    <Typography variant="body2">Remark: {desktopLaptopDeactivation.desktop.remark}</Typography>
                  </Box>
                </Box>
              )}

              {/* Laptop */}
              {selectedDesktopLaptop.laptop && (
                <Box key="laptop" sx={{ mb: 2, ml: 2 }}>
                  <Typography variant="body1" fontWeight="bold">• Laptop</Typography>
                  <Box sx={{ ml: 3, mt: 0.5 }}>
                    <Typography variant="body2">Asset ID: {desktopLaptopDeactivation.laptop.assetId}</Typography>
                    <Typography variant="body2">User Name: {desktopLaptopDeactivation.laptop.userName}</Typography>
                    <Typography variant="body2">Employee Code: {desktopLaptopDeactivation.laptop.employeeCode}</Typography>
                    <Typography variant="body2">Remark: {desktopLaptopDeactivation.laptop.remark}</Typography>
                  </Box>
                </Box>
              )}

              {/* Regular Assets */}
              {Object.entries(selectedAssets).filter(([_, isSelected]) => isSelected).map(([assetId, _]) => {
                const asset = IT_ASSET_TYPES.find((a) => a.id === assetId);
                const details = assetDetails[assetId];

                return (
                  <Box key={assetId} sx={{ mb: 2, ml: 2 }}>
                    <Typography variant="body1" fontWeight="bold">• {asset?.label}</Typography>
                    
                    {assetRequestType === "replacement" && (
                      <Box sx={{ ml: 3, mt: 0.5 }}>
                        <Typography variant="body2">Reason: {details?.replacement}</Typography>
                        {details?.oldAssetId && (<Typography variant="body2">Old Asset ID: {details.oldAssetId}</Typography>)}
                      </Box>
                    )}
                    
                    {assetRequestType === "assetDeactivation" && details?.assetDeactivation && (
                      <Box sx={{ ml: 3, mt: 0.5 }}>
                        <Typography variant="body2">Asset ID: {details.assetDeactivation.assetId}</Typography>
                        <Typography variant="body2">User Name: {details.assetDeactivation.userName}</Typography>
                        <Typography variant="body2">Employee Code: {details.assetDeactivation.employeeCode}</Typography>
                        <Typography variant="body2">Remark: {details.assetDeactivation.remark}</Typography>
                      </Box>
                    )}
                    
                    {assetRequestType === "transfer" && details?.transfer && (
                      <Box sx={{ ml: 3, mt: 0.5 }}>
                        <Typography variant="body2" fontWeight="medium">Current User:</Typography>
                        <Typography variant="body2">Asset ID: {details.transfer.assetId}</Typography>
                        <Typography variant="body2">Name: {details.transfer.currentUserName}</Typography>
                        <Typography variant="body2">Employee Code: {details.transfer.currentEmployeeCode}</Typography>
                        
                        <Typography variant="body2" fontWeight="medium" sx={{ mt: 1 }}>New User:</Typography>
                        <Typography variant="body2">Name: {details.transfer.newUserName}</Typography>
                        <Typography variant="body2">Employee Code: {details.transfer.newEmployeeCode}</Typography>
                        
                        <Typography variant="body2" sx={{ mt: 1 }}>Remark: {details.transfer.remark}</Typography>
                      </Box>
                    )}
                    
                    {assetRequestType === "new" && assetId === "other" && (
                      <Box sx={{ ml: 3, mt: 0.5 }}>
                        {details?.brand && (<Typography variant="body2">Specifications: {details.brand}</Typography>)}
                        {details?.model && (<Typography variant="body2">Quantity: {details.model}</Typography>)}
                      </Box>
                    )}
                  </Box>
                );
              })}
              
              {assetRequestType !== "emailDeactivation" && (
                <Box sx={{ mt: 2 }}>
                  <Typography variant="body2"><b>Justification:</b> {justification}</Typography>
                </Box>
              )}
            </>
          )}
        </Box>

        {/* Request Metadata Summary */}
        <Box sx={{ mb: 3, p: 2, borderRadius: 2, bgcolor: "white", boxShadow: 1 }}>
          <Typography variant="h6" color="primary" gutterBottom>Request Info</Typography>
          <Grid container spacing={1}>
            <Grid size={{ xs: 6 }}><b>Requester ID:</b> {requesterEmpId}</Grid>
            <Grid size={{ xs: 6 }}><b>Requester Name:</b> {requesterName}</Grid>
            <Grid size={{ xs: 6 }}><b>Requester Email:</b> {requesterEmail}</Grid>
            <Grid size={{ xs: 6 }}><b>Request Date:</b> {requestDate}</Grid>
          </Grid>
        </Box>

        {/* HOD Selection */}
        <Box sx={{ mb: 2, p: 2, borderRadius: 2, bgcolor: "white", boxShadow: 1 }}>
          <Typography variant="h6" color="primary" gutterBottom>Select Department Head</Typography>

          

          {hods.length === 0 ? (
            <Alert severity="warning">No department head found for <strong>{department}</strong>. Please verify your department selection or contact Admin.</Alert>
          ) : (
            <>
              <Typography variant="body1" sx={{ mb: 1 }}>The following Head(s) were found for the <strong>{department}</strong> department:</Typography>

              <RadioGroup value={hodEmployeeId || ""} onChange={(e) => {
                const selected = hods.find((h) => h.employeeId === e.target.value);
                if (selected) {
                  setHodEmployeeId(selected.employeeId);
                  setHodEmail(selected.email);
                }
              }}>
                {hods.map((h) => (
                  <Card key={h.employeeId} variant="outlined" sx={{ mb: 1 }}>
                    <CardContent>
                      <FormControlLabel
                        value={h.employeeId} control={<Radio />}
                        label={
                          <Box>
                            <Typography variant="subtitle1" fontWeight={600}>{h.firstName} {h.secondName || ""} {h.lastName}</Typography>
                            <Typography variant="body2"><strong>ID:</strong> {h.employeeId}</Typography>
                            <Typography variant="body2"><strong>Email:</strong> {h.email}</Typography>
                            <Typography variant="body2"><strong>Roles:</strong> {h.userRoles?.join(", ")}</Typography>
                            <Typography variant="body2"><strong>Departments:</strong> {h.departments?.join(", ")}</Typography>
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
        <Button onClick={onClose} color="error" variant="outlined">Cancel</Button>
        <Button onClick={onSubmit} variant="contained" color="primary" disabled={sendingEmail || !hodEmployeeId} startIcon={sendingEmail ? <CircularProgress size={20} color="inherit" /> : null}>
          {sendingEmail ? "Submitting..." : "Confirm & Submit"}
        </Button>
      </DialogActions>

      {sendingEmail && (
        <Box sx={{ position: "fixed", top: 0, left: 0, width: "100vw", height: "100vh", backgroundColor: "rgba(255, 255, 255, 0.7)", zIndex: 2000, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", backdropFilter: "blur(6px)" }}>
          <CircularProgress size={60} thickness={5} color="primary" />
          <Typography variant="h6" mt={2} sx={{ color: "#1976d2", fontWeight: 500 }}>Submitting, please wait...</Typography>
        </Box>
      )}
    </Dialog>
  );
};

// ==================== MAIN COMPONENT ====================
const RequestForm = () => {
  // State
  const [loading, setLoading] = useState(false);
  const [submitStatus, setSubmitStatus] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [showError, setShowError] = useState(false);
  const [createdRequestId, setCreatedRequestId] = useState("");
  const [submitErrorMessage, setSubmitErrorMessage] = useState("");
  const [emailError, setEmailError] = useState(false);
  
  // Modal state
  const [showHodModal, setShowHodModal] = useState(false);
  const [hodEmployeeId, setHodEmployeeId] = useState("");
  const [hodEmail, setHodEmail] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [hods, setHods] = useState([]);

  // Employee details
  const [employeeId, setEmployeeId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [secondName, setSecondName] = useState("");
  const [lastName, setLastName] = useState("");
  const [department, setDepartment] = useState("");
  const [designation, setDesignation] = useState("");
  const [detailsLocked, setDetailsLocked] = useState(false);

  // Justification and requester
  const [justification, setJustification] = useState("");
  const [requesterName, setRequesterName] = useState("");
  const [requesterEmail, setRequesterEmail] = useState("");
  const [requesterEmpId, setRequesterEmpId] = useState("");
  const [requestDate, setRequestDate] = useState("");

  // IT Assets - Request type
  const [assetRequestType, setAssetRequestType] = useState("new");
  const [selectedAssets, setSelectedAssets] = useState({});
  const [assetDetails, setAssetDetails] = useState(INITIAL_ASSET_DETAILS);
  const [expandedAssets, setExpandedAssets] = useState({});

  // Desktop and Laptop deactivation
  const [desktopLaptopDeactivation, setDesktopLaptopDeactivation] = useState(INITIAL_DESKTOP_LAPTOP_DEACTIVATION);
  const [selectedDesktopLaptop, setSelectedDesktopLaptop] = useState(INITIAL_SELECTED_DESKTOP_LAPTOP);
  const [expandedDesktopLaptop, setExpandedDesktopLaptop] = useState(INITIAL_EXPANDED_DESKTOP_LAPTOP);

  // Email Deactivation
  const [emailDeactivation, setEmailDeactivation] = useState(INITIAL_EMAIL_DEACTIVATION);

  // Custom hooks
  const { allEmployees, autoFillError, setAutoFillError } = useEmployeeData((message) => {
    setSubmitErrorMessage(message);
    setShowError(true);
  });
  const { errors, setErrors, validateField } = useFormValidation();

  // Effects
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

  // Auto Head selection based on department
  useEffect(() => {
    if (!department || allEmployees.length === 0) {
      setHods([]);
      setHodEmployeeId("");
      setHodEmail("");
      return;
    }

    const userRole = ROLE_MAP[department];
    const filteredHods = allEmployees.filter((emp) => {
      const roles = emp.userRoles || [];
      const deps = emp.departments || [];

      const roleMatch = userRole && (roles.includes(userRole) || roles.some((r) => r?.includes(userRole)));
      const depMatch = department && (deps.includes(department) || deps.some((d) => d?.includes(department)));

      return roleMatch && depMatch;
    });

    setHods(filteredHods);
    setHodEmployeeId("");
    setHodEmail("");
  }, [department, allEmployees]);

  // Clear selected assets when request type changes
  useEffect(() => {
    const updatedSelectedAssets = { ...selectedAssets };
    let hasChanges = false;

    IT_ASSET_TYPES.forEach(asset => {
      if (selectedAssets[asset.id]) {
        if ((assetRequestType === "new" && !asset.newEnabled) ||
            (assetRequestType === "replacement" && !asset.replacementEnabled) ||
            (assetRequestType === "assetDeactivation" && !asset.assetDeactivationEnabled) ||
            (assetRequestType === "transfer" && !asset.transferEnabled)) {
          updatedSelectedAssets[asset.id] = false;
          hasChanges = true;
          
          if (assetRequestType !== "assetDeactivation" && assetRequestType !== "transfer") {
            setAssetDetails((prev) => ({
              ...prev,
              [asset.id]: INITIAL_ASSET_DETAILS[asset.id],
            }));
          }
        }
      }
    });

    if (assetRequestType !== "assetDeactivation") {
      const anyDesktopLaptopSelected = Object.values(selectedDesktopLaptop).some(Boolean);
      if (anyDesktopLaptopSelected) {
        setSelectedDesktopLaptop(INITIAL_SELECTED_DESKTOP_LAPTOP);
        setDesktopLaptopDeactivation(INITIAL_DESKTOP_LAPTOP_DEACTIVATION);
        setExpandedDesktopLaptop(INITIAL_EXPANDED_DESKTOP_LAPTOP);
        hasChanges = true;
      }
    }

    if (hasChanges) {
      setSelectedAssets(updatedSelectedAssets);
      setSubmitErrorMessage(
        "Some previously selected items are not available for this request type and have been cleared."
      );
      setShowError(true);
    }
  }, [assetRequestType]);

  // Handlers
  const handleAssetSelection = (assetId, isChecked) => {
    const asset = IT_ASSET_TYPES.find(a => a.id === assetId);
    
    // Check if this asset is enabled for current request type
    if (assetRequestType === "new" && !asset.newEnabled) {
      setSubmitErrorMessage(
        `${asset.label} is not available for new asset requests.`
      );
      setShowError(true);
      return;
    }
    if (assetRequestType === "replacement" && !asset.replacementEnabled) {
      setSubmitErrorMessage(
        `${asset.label} is not available for replacement requests.`
      );
      setShowError(true);
      return;
    }
    if (assetRequestType === "assetDeactivation" && !asset.assetDeactivationEnabled) {
      setSubmitErrorMessage(
        `${asset.label} is not available for asset deactivation requests.`
      );
      setShowError(true);
      return;
    }
    if (assetRequestType === "transfer" && !asset.transferEnabled) {
      setSubmitErrorMessage(
        `${asset.label} is not available for transfer requests.`
      );
      setShowError(true);
      return;
    }

    setSelectedAssets((prev) => ({ ...prev, [assetId]: isChecked }));

    if (!isChecked) {
      setAssetDetails((prev) => ({
        ...prev,
        [assetId]: INITIAL_ASSET_DETAILS[assetId],
      }));
      setExpandedAssets((prev) => ({ ...prev, [assetId]: false }));
    } else {
      setExpandedAssets((prev) => ({ ...prev, [assetId]: true }));
    }
  };

  const handleDesktopLaptopSelection = (type, isChecked) => {
    setSelectedDesktopLaptop((prev) => ({ ...prev, [type]: isChecked }));

    if (!isChecked) {
      setDesktopLaptopDeactivation((prev) => ({
        ...prev,
        [type]: INITIAL_DESKTOP_LAPTOP_DEACTIVATION[type],
      }));
      setExpandedDesktopLaptop((prev) => ({ ...prev, [type]: false }));
    } else {
      setExpandedDesktopLaptop((prev) => ({ ...prev, [type]: true }));
    }
  };

  const handleDesktopLaptopChange = (type, field, value) => {
    setDesktopLaptopDeactivation((prev) => ({
      ...prev,
      [type]: { ...prev[type], [field]: value },
    }));
  };

  const handleAssetDetailsChange = (assetId, requestType, field, value) => {
    setAssetDetails((prev) => {
      if (requestType === "assetDeactivation" || requestType === "transfer") {
        return {
          ...prev,
          [assetId]: {
            ...prev[assetId],
            [requestType]: {
              ...prev[assetId][requestType],
              [field]: value
            }
          }
        };
      } else {
        return {
          ...prev,
          [assetId]: { ...prev[assetId], [field]: value }
        };
      }
    });
  };

  const handleEmailDeactivationChange = (field, value) => {
    setEmailDeactivation((prev) => ({ ...prev, [field]: value }));
  };

  const toggleAssetExpansion = (assetId) => {
    setExpandedAssets((prev) => ({ ...prev, [assetId]: !prev[assetId] }));
  };

  const toggleDesktopLaptopExpansion = (type) => {
    setExpandedDesktopLaptop((prev) => ({ ...prev, [type]: !prev[type] }));
  };

  // Validation
  const validateBeforeSubmit = () => {
    let isValid = true;
    let newErrors = {};

    // Employee ID validation
    if (!employeeId.trim()) {
      newErrors.employeeId = "Employee ID is required.";
      isValid = false;
    } else if (!/^AP\d{4}$/i.test(employeeId.trim())) {
      newErrors.employeeId = "Employee ID must follow format AP1234.";
      isValid = false;
    }

    // Name validation
    if (!firstName.trim()) {
      newErrors.firstName = "First name is required.";
      isValid = false;
    }
    if (!lastName.trim()) {
      newErrors.lastName = "Last name is required.";
      isValid = false;
    }

    // Department validation
    if (!department) {
      newErrors.department = "Department is required.";
      isValid = false;
    }

    // Designation validation
    if (!designation) {
      newErrors.designation = "Designation is required.";
      isValid = false;
    }

    // Check if any asset/desktop/laptop is selected
    const selectedAssetCount = Object.values(selectedAssets).filter(Boolean).length;
    const selectedDesktopLaptopCount = assetRequestType === "assetDeactivation" ? Object.values(selectedDesktopLaptop).filter(Boolean).length : 0;
    
    if (assetRequestType !== "emailDeactivation" && selectedAssetCount === 0 && selectedDesktopLaptopCount === 0) {
      newErrors.itAssets = "Please select at least one asset, desktop, or laptop.";
      isValid = false;
    }

    // Validate based on request type
    if (assetRequestType === "new" && selectedAssets.pendrive) {
      const pendriveDetails = assetDetails.pendrive;
      
      if (!pendriveDetails?.allocationType) {
        newErrors.pendrive_allocationType = "Please select allocation type for Pendrive.";
        isValid = false;
      }
      
      if (pendriveDetails?.allocationType === "temporary") {
        if (!pendriveDetails?.startDate) {
          newErrors.pendrive_startDate = "Start date is required for temporary allocation.";
          isValid = false;
        }
        if (!pendriveDetails?.endDate) {
          newErrors.pendrive_endDate = "End date is required for temporary allocation.";
          isValid = false;
        }
        
        if (pendriveDetails?.startDate && pendriveDetails?.endDate) {
          const start = new Date(pendriveDetails.startDate);
          const end = new Date(pendriveDetails.endDate);
          if (end <= start) {
            newErrors.pendrive_endDate = "End date must be after start date.";
            isValid = false;
          }
        }
      }
    } else if (assetRequestType === "assetDeactivation") {
      // Validate regular assets
      for (const asset of IT_ASSET_TYPES) {
        if (selectedAssets[asset.id]) {
          const deactivation = assetDetails[asset.id]?.assetDeactivation;
          if (!deactivation?.assetId?.trim()) {
            newErrors[`${asset.id}_assetDeactivation_assetId`] = `Asset ID is required for ${asset.label} deactivation.`;
            isValid = false;
          }
          if (!deactivation?.userName?.trim()) {
            newErrors[`${asset.id}_assetDeactivation_userName`] = `User name is required for ${asset.label} deactivation.`;
            isValid = false;
          }
          if (!deactivation?.employeeCode?.trim()) {
            newErrors[`${asset.id}_assetDeactivation_employeeCode`] = `Employee code is required for ${asset.label} deactivation.`;
            isValid = false;
          }
          if (!deactivation?.remark?.trim()) {
            newErrors[`${asset.id}_assetDeactivation_remark`] = `Remark is required for ${asset.label} deactivation.`;
            isValid = false;
          } else if (deactivation.remark.trim().length < 10) {
            newErrors[`${asset.id}_assetDeactivation_remark`] = `Please provide detailed remark for ${asset.label} deactivation (minimum 10 characters).`;
            isValid = false;
          }
        }
      }
      
      // Validate desktop and laptop
      if (selectedDesktopLaptop.desktop) {
        const desktop = desktopLaptopDeactivation.desktop;
        if (!desktop?.assetId?.trim()) {
          newErrors.desktop_assetId = "Asset ID is required for Desktop deactivation.";
          isValid = false;
        }
        if (!desktop?.userName?.trim()) {
          newErrors.desktop_userName = "User name is required for Desktop deactivation.";
          isValid = false;
        }
        if (!desktop?.employeeCode?.trim()) {
          newErrors.desktop_employeeCode = "Employee code is required for Desktop deactivation.";
          isValid = false;
        }
        if (!desktop?.remark?.trim()) {
          newErrors.desktop_remark = "Remark is required for Desktop deactivation.";
          isValid = false;
        } else if (desktop.remark.trim().length < 10) {
          newErrors.desktop_remark = "Please provide detailed remark for Desktop deactivation (minimum 10 characters).";
          isValid = false;
        }
      }
      
      if (selectedDesktopLaptop.laptop) {
        const laptop = desktopLaptopDeactivation.laptop;
        if (!laptop?.assetId?.trim()) {
          newErrors.laptop_assetId = "Asset ID is required for Laptop deactivation.";
          isValid = false;
        }
        if (!laptop?.userName?.trim()) {
          newErrors.laptop_userName = "User name is required for Laptop deactivation.";
          isValid = false;
        }
        if (!laptop?.employeeCode?.trim()) {
          newErrors.laptop_employeeCode = "Employee code is required for Laptop deactivation.";
          isValid = false;
        }
        if (!laptop?.remark?.trim()) {
          newErrors.laptop_remark = "Remark is required for Laptop deactivation.";
          isValid = false;
        } else if (laptop.remark.trim().length < 10) {
          newErrors.laptop_remark = "Please provide detailed remark for Laptop deactivation (minimum 10 characters).";
          isValid = false;
        }
      }
    } else if (assetRequestType === "emailDeactivation") {
      // Email Deactivation validation
      if (!emailDeactivation?.userName?.trim()) {
        newErrors.emailDeactivation_userName = "User name is required for email deactivation.";
        isValid = false;
      }
      if (!emailDeactivation?.employeeCode?.trim()) {
        newErrors.emailDeactivation_employeeCode = "Employee code is required for email deactivation.";
        isValid = false;
      }
      if (!emailDeactivation?.emailId?.trim()) {
        newErrors.emailDeactivation_emailId = "Email ID is required for email deactivation.";
        isValid = false;
      } else if (!emailDeactivation.emailId.includes('@')) {
        newErrors.emailDeactivation_emailId = "Please enter a valid email address.";
        isValid = false;
      }
      if (!emailDeactivation?.remark?.trim()) {
        newErrors.emailDeactivation_remark = "Remark is required for email deactivation.";
        isValid = false;
      } else if (emailDeactivation.remark.trim().length < 10) {
        newErrors.emailDeactivation_remark = "Please provide detailed remark for email deactivation (minimum 10 characters).";
        isValid = false;
      }
    } else if (assetRequestType === "transfer") {
      for (const asset of IT_ASSET_TYPES) {
        if (selectedAssets[asset.id]) {
          const transfer = assetDetails[asset.id]?.transfer;
          if (!transfer?.assetId?.trim()) {
            newErrors[`${asset.id}_transfer_assetId`] = `Asset ID is required for ${asset.label} transfer.`;
            isValid = false;
          }
          if (!transfer?.currentUserName?.trim()) {
            newErrors[`${asset.id}_transfer_currentUserName`] = `Current user name is required for ${asset.label} transfer.`;
            isValid = false;
          }
          if (!transfer?.currentEmployeeCode?.trim()) {
            newErrors[`${asset.id}_transfer_currentEmployeeCode`] = `Current employee code is required for ${asset.label} transfer.`;
            isValid = false;
          }
          if (!transfer?.newUserName?.trim()) {
            newErrors[`${asset.id}_transfer_newUserName`] = `New user name is required for ${asset.label} transfer.`;
            isValid = false;
          }
          if (!transfer?.newEmployeeCode?.trim()) {
            newErrors[`${asset.id}_transfer_newEmployeeCode`] = `New employee code is required for ${asset.label} transfer.`;
            isValid = false;
          }
          if (!transfer?.remark?.trim()) {
            newErrors[`${asset.id}_transfer_remark`] = `Remark is required for ${asset.label} transfer.`;
            isValid = false;
          } else if (transfer.remark.trim().length < 10) {
            newErrors[`${asset.id}_transfer_remark`] = `Please provide detailed remark for ${asset.label} transfer (minimum 10 characters).`;
            isValid = false;
          }
        }
      }
    }

    // Justification validation - not required for email deactivation
    if (assetRequestType !== "emailDeactivation") {
      if (!justification.trim()) {
        newErrors.justification = "Justification is required.";
        isValid = false;
      } else if (justification.trim().length < 20) {
        newErrors.justification = "Minimum 20 characters required.";
        isValid = false;
      }
    }

    // Requester email validation
    if (!requesterEmail.trim()) {
      newErrors.requesterEmail = "Requester email is required.";
      isValid = false;
    } else if (!requesterEmail.endsWith("@apotheconpharma.com")) {
      newErrors.requesterEmail = "Email must end with @apotheconpharma.com";
      isValid = false;
    }

    setErrors(newErrors);
    return isValid;
  };

  // Submit
  const handleSubmit = (e) => {
    e.preventDefault();
    if (validateBeforeSubmit()) {
      setShowHodModal(true);
    }
  };

  const handleHodSubmit = async () => {
    setSendingEmail(true);
    try {
      let payload = {};

      if (assetRequestType === "emailDeactivation") {
        // Email deactivation payload
        payload = {
          // Employee Details
          employeeId, firstName, lastName,
          middleName: secondName || "",
          department, designation,
          employeeEmail: `${employeeId.toLowerCase()}@apotheconpharma.com`,

          // Request Details
          assetRequestType: "emailDeactivation",
          justification: emailDeactivation.remark || "",

          // Email Deactivation Details
          emailDeactivationDetails: {
            userName: emailDeactivation.userName,
            employeeCode: emailDeactivation.employeeCode,
            emailId: emailDeactivation.emailId,
            remark: emailDeactivation.remark
          },

          // Requester Details
          requesterEmpId: requesterEmpId || employeeId,
          requesterName: requesterName || `${firstName} ${lastName}`,
          requesterEmail,
          requesterDepartment: department,
          requesterDesignation: designation,

          // Head of Department
          hodEmployeeId,
          hodEmail,
          hodName: hods.find((h) => h.employeeId === hodEmployeeId)?.name || "",
          hodDepartment: department,

          // System fields
          workLocation: "head_office",
          priority: "medium",
        };
      } else {
        // Prepare selected assets array for other request types
        const selectedAssetsArray = IT_ASSET_TYPES
          .filter((asset) => selectedAssets[asset.id])
          .map((asset) => {
            const details = assetDetails[asset.id];
            const assetObj = {
              assetType: asset.id,
              assetName: asset.label,
              requestType: assetRequestType,
              quantity: 1,
              status: "pending",
            };

            if (assetRequestType === "replacement") {
              const replacementText = details?.replacement?.trim();
              if (replacementText) {
                assetObj.description = replacementText;
              }
              if (asset.hasOldAssetId && details?.oldAssetId?.trim()) {
                assetObj.oldAssetId = details.oldAssetId.trim();
              }
            } else if (assetRequestType === "new") {
              assetObj.description = "New asset";
              assetObj.specifications = {
                brand: details?.brand || "",
                model: details?.model || "",
                configuration: "",
                additionalSpecs: "",
              };
              if (asset.id === "pendrive") {
                const allocationType = details?.allocationType || "permanent";
                const pendriveDetails = { allocationType };

                if (allocationType === "temporary") {
                  pendriveDetails.startDate = details?.startDate || "";
                  pendriveDetails.endDate = details?.endDate || "";
                  pendriveDetails.returnDate = details?.endDate || "";
                }

                assetObj.pendriveDetails = pendriveDetails;
              }
              if (asset.id === "other") {
                const qty = Number.parseInt(details?.model, 10);
                if (Number.isFinite(qty) && qty > 0) {
                  assetObj.quantity = qty;
                }
              }
            } else if (assetRequestType === "assetDeactivation") {
              assetObj.deactivationDetails = {
                assetId: details.assetDeactivation?.assetId || "",
                userName: details.assetDeactivation?.userName || "",
                employeeCode: details.assetDeactivation?.employeeCode || "",
                remark: details.assetDeactivation?.remark || ""
              };
            } else if (assetRequestType === "transfer") {
              assetObj.transferDetails = {
                assetId: details.transfer?.assetId || "",
                fromUser: {
                  name: details.transfer?.currentUserName || "",
                  employeeCode: details.transfer?.currentEmployeeCode || "",
                  emailId: details.transfer?.currentEmailId || "",
                  userId: details.transfer?.currentUserId || ""
                },
                toUser: {
                  name: details.transfer?.newUserName || "",
                  employeeCode: details.transfer?.newEmployeeCode || ""
                },
                remark: details.transfer?.remark || ""
              };
            }

            return assetObj;
          });

        // Prepare desktop/laptop deactivation array
        const desktopLaptopArray = [];
        if (assetRequestType === "assetDeactivation") {
          if (selectedDesktopLaptop.desktop) {
            desktopLaptopArray.push({
              assetType: "desktop",
              assetName: "Desktop",
              requestType: "assetDeactivation",
              deactivationDetails: {
                assetId: desktopLaptopDeactivation.desktop.assetId,
                userName: desktopLaptopDeactivation.desktop.userName,
                employeeCode: desktopLaptopDeactivation.desktop.employeeCode,
                remark: desktopLaptopDeactivation.desktop.remark
              }
            });
          }
          if (selectedDesktopLaptop.laptop) {
            desktopLaptopArray.push({
              assetType: "laptop",
              assetName: "Laptop",
              requestType: "assetDeactivation",
              deactivationDetails: {
                assetId: desktopLaptopDeactivation.laptop.assetId,
                userName: desktopLaptopDeactivation.laptop.userName,
                employeeCode: desktopLaptopDeactivation.laptop.employeeCode,
                remark: desktopLaptopDeactivation.laptop.remark
              }
            });
          }
        }

        // Combine regular assets with desktop/laptop
        const allSelectedAssets = [...selectedAssetsArray, ...desktopLaptopArray];

        // Construct payload for other request types
        payload = {
          // Employee Details
          employeeId, firstName, lastName,
          middleName: secondName || "",
          department, designation,
          employeeEmail: `${employeeId.toLowerCase()}@apotheconpharma.com`,

          // Request Details
          assetRequestType,
          justification,
          urgency: "medium",
          expectedDate: new Date().toISOString().split("T")[0],

          // Assets (combined)
          selectedAssets: allSelectedAssets,

          // Requester Details
          requesterEmpId: requesterEmpId || employeeId,
          requesterName: requesterName || `${firstName} ${lastName}`,
          requesterEmail,
          requesterDepartment: department,
          requesterDesignation: designation,

          // Head of Department
          hodEmployeeId,
          hodEmail,
          hodName: hods.find((h) => h.employeeId === hodEmployeeId)?.name || "",
          hodDepartment: department,

          // System fields
          workLocation: "head_office",
          priority: "medium",
          businessImpact: justification,
        };
      }

      console.log("Submitting payload:", JSON.stringify(payload, null, 2));

      const token = sessionStorage.getItem("token");
      const response = await axios.post(
        `${API_BASE}/api/simplified-it-request`,
        payload,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      setSubmitStatus("success");
      setCreatedRequestId(response.data?.requestId || "");
      setShowSuccess(true);
      setShowHodModal(false);

      setTimeout(() => window.location.reload(), 3000);
    } catch (error) {
      console.error("Error submitting request:", error);
      setSubmitStatus("error");
      setSubmitErrorMessage(
        error?.response?.data?.message ||
          error?.response?.statusText ||
          "Submission failed. Please try again."
      );
      setShowError(true);

      setTimeout(() => setShowError(false), 3000);
    }
    setSendingEmail(false);
  };

  // Render asset fields based on request type
  const renderAssetFields = (asset, selected, expanded) => {
    const assetId = asset.id;
    
    if (assetRequestType === "assetDeactivation") {
      return (
        <Collapse in={selected && expanded}>
          <AssetDeactivationFields 
            assetId={assetId} 
            details={assetDetails[assetId]?.assetDeactivation} 
            errors={errors} 
            onChange={handleAssetDetailsChange} 
          />
        </Collapse>
      );
    } else if (assetRequestType === "transfer") {
      return (
        <Collapse in={selected && expanded}>
          <TransferFields 
            assetId={assetId} 
            details={assetDetails[assetId]?.transfer} 
            errors={errors} 
            onChange={handleAssetDetailsChange} 
          />
        </Collapse>
      );
    } else if (assetRequestType === "new" && assetId === "pendrive") {
      return (
        <Collapse in={selected && expanded}>
          <PendriveNewFields 
            assetId={assetId} 
            details={assetDetails[assetId]} 
            errors={errors} 
            onChange={handleAssetDetailsChange} 
          />
        </Collapse>
      );
    } else if (assetRequestType === "new" && asset.id === "other") {
      return (
        <Collapse in={selected && expanded}>
          <OtherNewFields 
            assetId={assetId} 
            details={assetDetails[assetId]} 
            onChange={handleAssetDetailsChange} 
          />
        </Collapse>
      );
    }
    
    return null;
  };

  return (
    <Box maxWidth={900} mx="auto" mt={4} mb={6} sx={{ overflow: "visible" }}>
      <Paper elevation={3} sx={{ p: 3, overflow: "visible" }}>
        <FormHeader />
        <StatusDialogs
          showSuccess={showSuccess}
          showError={showError}
          onCloseSuccess={() => setShowSuccess(false)}
          onCloseError={() => setShowError(false)}
          submitStatus={submitStatus}
          submitErrorMessage={submitErrorMessage || autoFillError}
          createdRequestId={createdRequestId}
        />

        <form onSubmit={handleSubmit} noValidate>
          {/* Employee Details */}
          <EmployeeDetails 
            employeeId={employeeId} setEmployeeId={setEmployeeId}
            firstName={firstName} setFirstName={setFirstName}
            secondName={secondName} setSecondName={setSecondName}
            lastName={lastName} setLastName={setLastName}
            department={department} setDepartment={setDepartment}
            designation={designation} setDesignation={setDesignation}
            detailsLocked={detailsLocked} loading={loading}
            errors={errors} validateField={validateField}
          />

          {/* IT Assets Request Type and Selection */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 2, fontWeight: 600 }}>IT Assets Request</Typography>

              {/* Request Type */}
              <RequestTypeSelector 
                assetRequestType={assetRequestType} 
                setAssetRequestType={setAssetRequestType} 
              />

              {/* Asset Selection - Only show for request types that require assets */}
              {assetRequestType !== "emailDeactivation" && (
                <Box sx={{ mb: 2 }}>
                  <Typography variant="subtitle1" sx={{ mb: 2, fontWeight: 600 }}>Select Items</Typography>

                  <Grid container spacing={2}>
                    {/* Desktop - Only for Asset Deactivation */}
                    {assetRequestType === "assetDeactivation" && (
                      <AssetCard 
                        asset={{ label: "Desktop" }}
                        selected={selectedDesktopLaptop.desktop}
                        expanded={expandedDesktopLaptop.desktop}
                        onSelect={handleDesktopLaptopSelection}
                        onToggleDesktopLaptopExpand={toggleDesktopLaptopExpansion}
                        desktopLaptopType="desktop"
                        desktopLaptopData={desktopLaptopDeactivation.desktop}
                        onDesktopLaptopChange={handleDesktopLaptopChange}
                        errors={errors}
                      />
                    )}

                    {/* Laptop - Only for Asset Deactivation */}
                    {assetRequestType === "assetDeactivation" && (
                      <AssetCard 
                        asset={{ label: "Laptop" }}
                        selected={selectedDesktopLaptop.laptop}
                        expanded={expandedDesktopLaptop.laptop}
                        onSelect={handleDesktopLaptopSelection}
                        onToggleDesktopLaptopExpand={toggleDesktopLaptopExpansion}
                        desktopLaptopType="laptop"
                        desktopLaptopData={desktopLaptopDeactivation.laptop}
                        onDesktopLaptopChange={handleDesktopLaptopChange}
                        errors={errors}
                      />
                    )}

                    {/* Monitor - Only for Replacement, Asset Deactivation, Transfer */}
                    {(assetRequestType === "replacement" || assetRequestType === "assetDeactivation" || assetRequestType === "transfer") && (
                      <AssetCard 
                        asset={IT_ASSET_TYPES.find(a => a.id === "monitor")}
                        selected={selectedAssets.monitor}
                        expanded={expandedAssets.monitor}
                        onSelect={handleAssetSelection}
                        onToggleExpand={toggleAssetExpansion}
                        assetRequestType={assetRequestType}
                        renderAssetFields={renderAssetFields}
                        errors={errors}
                        assetDetails={assetDetails}
                      />
                    )}

                    {/* CPU - Only for Replacement, Asset Deactivation, Transfer */}
                    {(assetRequestType === "replacement" || assetRequestType === "assetDeactivation" || assetRequestType === "transfer") && (
                      <AssetCard 
                        asset={IT_ASSET_TYPES.find(a => a.id === "cpu")}
                        selected={selectedAssets.cpu}
                        expanded={expandedAssets.cpu}
                        onSelect={handleAssetSelection}
                        onToggleExpand={toggleAssetExpansion}
                        assetRequestType={assetRequestType}
                        renderAssetFields={renderAssetFields}
                        errors={errors}
                        assetDetails={assetDetails}
                      />
                    )}

                    {/* Keyboard - Available for all request types that require assets */}
                    <AssetCard 
                      asset={IT_ASSET_TYPES.find(a => a.id === "keyboard")}
                      selected={selectedAssets.keyboard}
                      expanded={expandedAssets.keyboard}
                      onSelect={handleAssetSelection}
                      onToggleExpand={toggleAssetExpansion}
                      assetRequestType={assetRequestType}
                      renderAssetFields={renderAssetFields}
                      errors={errors}
                      assetDetails={assetDetails}
                    />

                    {/* Mouse - Available for all request types that require assets */}
                    <AssetCard 
                      asset={IT_ASSET_TYPES.find(a => a.id === "mouse")}
                      selected={selectedAssets.mouse}
                      expanded={expandedAssets.mouse}
                      onSelect={handleAssetSelection}
                      onToggleExpand={toggleAssetExpansion}
                      assetRequestType={assetRequestType}
                      renderAssetFields={renderAssetFields}
                      errors={errors}
                      assetDetails={assetDetails}
                    />

                    {/* Telephone - Available for all request types that require assets */}
                    <AssetCard 
                      asset={IT_ASSET_TYPES.find(a => a.id === "telephone")}
                      selected={selectedAssets.telephone}
                      expanded={expandedAssets.telephone}
                      onSelect={handleAssetSelection}
                      onToggleExpand={toggleAssetExpansion}
                      assetRequestType={assetRequestType}
                      renderAssetFields={renderAssetFields}
                      errors={errors}
                      assetDetails={assetDetails}
                    />

                    {/* Pendrive - Available for all request types that require assets */}
                    <AssetCard 
                      asset={IT_ASSET_TYPES.find(a => a.id === "pendrive")}
                      selected={selectedAssets.pendrive}
                      expanded={expandedAssets.pendrive}
                      onSelect={handleAssetSelection}
                      onToggleExpand={toggleAssetExpansion}
                      assetRequestType={assetRequestType}
                      renderAssetFields={renderAssetFields}
                      errors={errors}
                      assetDetails={assetDetails}
                    />

                    {/* Other Assets - Available for all request types that require assets */}
                    <AssetCard 
                      asset={IT_ASSET_TYPES.find(a => a.id === "other")}
                      selected={selectedAssets.other}
                      expanded={expandedAssets.other}
                      onSelect={handleAssetSelection}
                      onToggleExpand={toggleAssetExpansion}
                      assetRequestType={assetRequestType}
                      renderAssetFields={renderAssetFields}
                      errors={errors}
                      assetDetails={assetDetails}
                    />
                  </Grid>

                  {errors.itAssets && (
                    <Typography variant="body2" color="error" sx={{ mt: 2 }}>
                      {errors.itAssets}
                    </Typography>
                  )}
                </Box>
              )}

              {/* Email Deactivation Form */}
              {assetRequestType === "emailDeactivation" && (
                <EmailDeactivationForm 
                  emailDeactivation={emailDeactivation}
                  errors={errors}
                  onChange={handleEmailDeactivationChange}
                />
              )}
            </CardContent>
          </Card>

          {/* Justification and Requester Details */}
          <JustificationAndRequester 
            assetRequestType={assetRequestType}
            justification={justification} setJustification={setJustification}
            errors={errors} setErrors={setErrors}
            requesterEmpId={requesterEmpId} setRequesterEmpId={setRequesterEmpId}
            requesterName={requesterName} setRequesterName={setRequesterName}
            requesterEmail={requesterEmail} setRequesterEmail={setRequesterEmail}
            emailError={emailError} setEmailError={setEmailError}
          />

          {/* Submit Button */}
          <Box sx={{ display: "flex", justifyContent: "center", mt: 3 }}>
            <Button type="submit" variant="contained" color="primary" size="large" sx={{ minWidth: 200 }}>
              Submit Request
            </Button>
          </Box>
        </form>
      </Paper>

      {/* Review & HOD Selection Modal */}
      <HODSelectionModal 
        open={showHodModal}
        onClose={() => setShowHodModal(false)}
        assetRequestType={assetRequestType}
        hodEmployeeId={hodEmployeeId}
        setHodEmployeeId={setHodEmployeeId}
        hodEmail={hodEmail}
        setHodEmail={setHodEmail}
        hods={hods}
        autoFillError={autoFillError}
        sendingEmail={sendingEmail}
        onSubmit={handleHodSubmit}
        firstName={firstName}
        secondName={secondName}
        lastName={lastName}
        employeeId={employeeId}
        department={department}
        designation={designation}
        selectedAssets={selectedAssets}
        selectedDesktopLaptop={selectedDesktopLaptop}
        assetDetails={assetDetails}
        desktopLaptopDeactivation={desktopLaptopDeactivation}
        emailDeactivation={emailDeactivation}
        justification={justification}
        requesterEmpId={requesterEmpId}
        requesterName={requesterName}
        requesterEmail={requesterEmail}
        requestDate={requestDate}
      />
    </Box>
  );
};

export default RequestForm;
