// Filename: src/pages/ITRequests/ITRequestsList.jsx
// ManageEngine Style - Clean Enterprise Design
import React, { useState, useEffect } from 'react';
import {
  Box,
  IconButton,
  Button,
  Typography,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Tooltip,
  Menu,
  useTheme,
  Divider,
  Dialog,
  DialogTitle,
  DialogContent,
  useMediaQuery,
} from '@mui/material';
import StatusDialog from "../components/StatusDialog";
import {
  Search as SearchIcon,
  FilterList as FilterIcon,
  GetApp as ExportIcon,
  Clear as ClearIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
  Schedule as ScheduleIcon,
  ThumbUp as ThumbUpIcon,
  ThumbDown as ThumbDownIcon,
  History as HistoryIcon,
  Assignment as AssignmentIcon,
  Visibility,
} from '@mui/icons-material';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { format } from 'date-fns';
import { useNavigate } from 'react-router-dom';
import { jwtDecode } from "jwt-decode";
import ITRequestDetails from './ITRequestDetails';
import './ITRequestsList.css';

// ==================== Constants ====================
const STATUS_DISPLAY = {
  pending_hod: { label: 'Pending HOD', color: 'warning', className: 'me-status-pending' },
  hod_approved: { label: 'HOD Approved', color: 'info', className: 'me-status-approved' },
  hod_rejected: { label: 'HOD Rejected', color: 'error', className: 'me-status-rejected' },
  hod_modified: { label: 'HOD Modified', color: 'warning', className: 'me-status-pending' },
  it_pending: { label: 'HOD Approved', color: 'info', className: 'me-status-approved' },
  it_processing: { label: 'IT Processing', color: 'primary', className: 'me-status-processing' },
  it_completed: { label: 'IT Completed', color: 'success', className: 'me-status-completed' },
  completed: { label: 'Completed', color: 'success', className: 'me-status-completed' },
  it_rejected: { label: 'IT Rejected', color: 'error', className: 'me-status-rejected' },
  it_modified: { label: 'IT Modified', color: 'warning', className: 'me-status-pending' },
  cancelled: { label: 'Cancelled', color: 'error', className: 'me-status-cancelled' },
  declined: { label: 'Declined', color: 'error', className: 'me-status-rejected' },
  on_hold: { label: 'On Hold', color: 'warning', className: 'me-status-pending' },
};

const REQUEST_TYPE_CONFIG = {
  new: { className: 'me-type-new', label: 'New Asset' },
  replacement: { className: 'me-type-replacement', label: 'Replacement' },
  assetDeactivation: { className: 'me-type-deactivation', label: 'Asset Deactivation' },
  emailDeactivation: { className: 'me-type-email', label: 'Email Deactivation' },
  transfer: { className: 'me-type-transfer', label: 'Transfer' },
};

const QUICK_FILTERS = [
  { label: 'All', value: 'all' },
  { label: 'Pending', value: 'pending_hod' },
  { label: 'Approved', value: 'hod_approved' },
  { label: 'Processing', value: 'it_processing' },
  { label: 'Completed', value: 'it_completed' },
  { label: 'Rejected', value: 'declined' },
];

// ==================== Main Component ====================
const ITRequestsList = () => {
  const theme = useTheme();
  const navigate = useNavigate();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  
  // ==================== State ====================
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [statusDialog, setStatusDialog] = useState({ open: false, title: "", message: "", severity: "success" });
  const [roles, setRoles] = useState([]);
  const [employees, setEmployees] = useState(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [filters, setFilters] = useState({ status: 'all', requestType: 'all', startDate: null, endDate: null });
  const [filterAnchorEl, setFilterAnchorEl] = useState(null);
  const [stats, setStats] = useState(null);
  const [selectedRequestId, setSelectedRequestId] = useState(null);
  const [activeQuickFilter, setActiveQuickFilter] = useState('all');

  // ==================== User Info ====================
  const getStoredValue = (key) => sessionStorage.getItem(key) || localStorage.getItem(key);



  // ==================== Effects ====================
  useEffect(() => {
    const token = sessionStorage.getItem("token");
    const storedRoles = sessionStorage.getItem("roles");
    if (storedRoles) {
      try { setRoles(Array.isArray(JSON.parse(storedRoles)) ? JSON.parse(storedRoles) : [storedRoles]); } 
      catch { setRoles([storedRoles]); }
    }
    if (token) {
      try { setEmployees(jwtDecode(token)); } 
      catch (err) { console.error("Invalid token:", err); }
    }
    const timer = setTimeout(() => setLoading(false), 1000);
    return () => clearTimeout(timer);
  }, []);

  // ==================== API Calls ====================
  const fetchRequests = async () => {
    setLoading(true);
    setError(null);
    try {
      const queryParams = new URLSearchParams({
        page: page + 1,
        limit: rowsPerPage,
        ...(filters.status !== 'all' && { status: filters.status }),
        ...(filters.requestType !== 'all' && { requestType: filters.requestType }),
        ...(searchTerm && { search: searchTerm }),
        ...(filters.startDate && { fromDate: format(filters.startDate, 'yyyy-MM-dd') }),
        ...(filters.endDate && { toDate: format(filters.endDate, 'yyyy-MM-dd') }),
      });

      const response = await fetch(`https://01-30225:1010/api/simplified-it-requests?${queryParams}`, {
        headers: { 'Authorization': `Bearer ${getStoredValue('token')}` },
      });

      if (!response.ok) throw new Error('Failed to fetch requests');
      const data = await response.json();
      setRequests(data.data || []);
      setTotalCount(data.pagination?.total || 0);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRequests(); }, [page, rowsPerPage, filters]);

  useEffect(() => {
    const timer = setTimeout(() => { page === 0 ? fetchRequests() : setPage(0); }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  // ==================== Handlers ====================
  const handleQuickFilter = (value) => {
    setActiveQuickFilter(value);
    setFilters(prev => ({ ...prev, status: value }));
    setPage(0);
  };

  const handleRowClick = (requestId) => {
    setSelectedRequestId(prev => prev === requestId ? null : requestId);
  };

  const handleViewDetails = (e, requestId) => {
    e.stopPropagation();
    setSelectedRequestId(requestId);
  };

  const getRowClass = (request) => {
    const classes = ['me-table-row'];
    if (selectedRequestId === request.requestId) classes.push('me-row-selected');
    if (request.priority === 'high') classes.push('me-row-high-priority');
    return classes.join(' ');
  };

  const getInitials = (firstName, lastName) => {
    return `${firstName?.[0] || ''}${lastName?.[0] || ''}`.toUpperCase();
  };

  // ==================== Render ====================
  return (
    <div className="me-it-requests">
      <div className="me-it-requests-container">
        {/* Page Header */}
        <div className="me-page-header">
          <div className="me-page-title-section">
            <div>
              <h1 className="me-page-title">IT Requests</h1>
              <p className="me-page-subtitle">Manage and track all IT service requests</p>
            </div>
          </div>
          <div className="me-page-actions">
            <button className="me-btn me-btn-outline me-btn-sm" onClick={() => navigate('/itassetsform')}>
              <span className="me-btn-icon">+</span>
              New Request
            </button>
            <button className="me-btn me-btn-outline me-btn-sm">
              <ExportIcon style={{ fontSize: 16 }} />
              Export
            </button>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="me-stats-row">
          <div className="me-stat-card">
            <div className="me-stat-card-content">
              <div className="me-stat-card-info">
                <div className="me-stat-card-label">Total Requests</div>
                <div className="me-stat-card-value">{totalCount}</div>
              </div>
              <div className="me-stat-card-icon me-icon-primary">
                <AssignmentIcon style={{ fontSize: 20 }} />
              </div>
            </div>
          </div>
          <div className="me-stat-card me-stat-warning">
            <div className="me-stat-card-content">
              <div className="me-stat-card-info">
                <div className="me-stat-card-label">Pending</div>
                <div className="me-stat-card-value">{stats?.pending || 0}</div>
              </div>
              <div className="me-stat-card-icon me-icon-warning">
                <ScheduleIcon style={{ fontSize: 20 }} />
              </div>
            </div>
          </div>
          <div className="me-stat-card me-stat-success">
            <div className="me-stat-card-content">
              <div className="me-stat-card-info">
                <div className="me-stat-card-label">Completed</div>
                <div className="me-stat-card-value">{stats?.completed || 0}</div>
              </div>
              <div className="me-stat-card-icon me-icon-success">
                <CheckCircleIcon style={{ fontSize: 20 }} />
              </div>
            </div>
          </div>
          <div className="me-stat-card me-stat-danger">
            <div className="me-stat-card-content">
              <div className="me-stat-card-info">
                <div className="me-stat-card-label">Rejected</div>
                <div className="me-stat-card-value">{stats?.rejected || 0}</div>
              </div>
              <div className="me-stat-card-icon me-icon-danger">
                <CancelIcon style={{ fontSize: 20 }} />
              </div>
            </div>
          </div>
        </div>

        {/* Search & Filter Bar */}
        <div className="me-search-filter-bar">
          <div className="me-search-wrapper">
            <SearchIcon className="me-search-icon" />
            <input
              type="text"
              className="me-search-input"
              placeholder="Search by Request ID, Employee, Department..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            {searchTerm && (
              <button 
                className="me-icon-btn"
                style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }}
                onClick={() => setSearchTerm('')}
              >
                <ClearIcon style={{ fontSize: 16 }} />
              </button>
            )}
          </div>
          
          <div className="me-filter-chips">
            {QUICK_FILTERS.map(filter => (
              <button
                key={filter.value}
                className={`me-filter-chip ${activeQuickFilter === filter.value ? 'me-filter-chip-active' : ''}`}
                onClick={() => handleQuickFilter(filter.value)}
              >
                {filter.label}
              </button>
            ))}
          </div>
          
          <div className="me-filter-actions">
            <button 
              className="me-btn me-btn-outline me-btn-sm"
              onClick={(e) => setFilterAnchorEl(e.currentTarget)}
            >
              <FilterIcon style={{ fontSize: 16 }} />
              More Filters
            </button>
          </div>
        </div>

        {/* Filter Menu */}
        <Menu
          anchorEl={filterAnchorEl}
          open={Boolean(filterAnchorEl)}
          onClose={() => setFilterAnchorEl(null)}
          PaperProps={{ sx: { mt: 1, borderRadius: 2, boxShadow: 3, minWidth: 280, p: 2 } }}
        >
          <Typography variant="subtitle2" sx={{ mb: 2, fontWeight: 600, color: '#202124' }}>
            Advanced Filters
          </Typography>
          
          <FormControl fullWidth size="small" sx={{ mb: 2 }}>
            <InputLabel>Request Type</InputLabel>
            <Select
              value={filters.requestType}
              onChange={(e) => setFilters({ ...filters, requestType: e.target.value })}
              label="Request Type"
            >
              <MenuItem value="all">All Types</MenuItem>
              {Object.entries(REQUEST_TYPE_CONFIG).map(([value, { label }]) => (
                <MenuItem key={value} value={value}>{label}</MenuItem>
              ))}
            </Select>
          </FormControl>

          <LocalizationProvider dateAdapter={AdapterDateFns}>
            <DatePicker
              label="Start Date"
              value={filters.startDate}
              onChange={(date) => setFilters({ ...filters, startDate: date })}
              slotProps={{ textField: { fullWidth: true, size: 'small', sx: { mb: 2 } } }}
            />
            <DatePicker
              label="End Date"
              value={filters.endDate}
              onChange={(date) => setFilters({ ...filters, endDate: date })}
              slotProps={{ textField: { fullWidth: true, size: 'small', sx: { mb: 2 } } }}
            />
          </LocalizationProvider>

          <Divider sx={{ my: 1.5 }} />
          
          <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
            <Button
              size="small"
              onClick={() => {
                setFilters({ status: 'all', requestType: 'all', startDate: null, endDate: null });
                setActiveQuickFilter('all');
                setFilterAnchorEl(null);
              }}
              startIcon={<ClearIcon />}
            >
              Clear All
            </Button>
            <Button
              size="small"
              variant="contained"
              onClick={() => { setPage(0); setFilterAnchorEl(null); }}
            >
              Apply
            </Button>
          </Box>
        </Menu>

        {/* Status Dialogs */}
        <StatusDialog
          open={!!error}
          onClose={() => setError(null)}
          title="Error"
          severity="error"
          message={error || "Something went wrong."}
        />
        <StatusDialog
          open={statusDialog.open}
          onClose={() => setStatusDialog({ open: false, title: "", message: "", severity: "success" })}
          title={statusDialog.title}
          message={statusDialog.message}
          severity={statusDialog.severity}
        />

        {/* Table */}
        <div className="me-table-container">
          {loading && <div className="me-loading-bar" />}
          
          <div className="me-table-wrapper">
            <table className="me-table">
              <thead>
                <tr>
                  <th>Request ID</th>
                  <th>Employee</th>
                  <th>Department</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  
                </tr>
              </thead>
              <tbody>
                {requests.length === 0 && !loading ? (
                  <tr>
                    <td colSpan={7}>
                      <div className="me-empty-state">
                        <div className="me-empty-state-icon">
                          <AssignmentIcon style={{ fontSize: 28 }} />
                        </div>
                        <h3 className="me-empty-state-title">No requests found</h3>
                        <p className="me-empty-state-description">
                          Try adjusting your filters or create a new IT request
                        </p>
                        <button className="me-btn me-btn-primary" onClick={() => navigate('/itassetsform')}>
                          Create New Request
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  requests.map((request) => (
                    <tr
                      key={request.requestId || request._id}
                      className={getRowClass(request)}
                      onClick={() => handleRowClick(request.requestId)}
                    >
                      <td className="me-cell-request-id">
                        <div className="me-request-id-wrapper">
                          <span className="me-request-id-text">{request.requestId}</span>
                          {request.priority === 'high' && (
                            <span className="me-priority-badge me-priority-high">High Priority</span>
                          )}
                        </div>
                      </td>
                      
                      <td className="me-cell-employee">
                        <div className="me-employee-wrapper">
                          <div className="me-employee-avatar">
                            {getInitials(request.firstName, request.lastName)}
                          </div>
                          <div className="me-employee-info">
                            <span className="me-employee-name">
                              {request.firstName} {request.lastName}
                            </span>
                            <span className="me-employee-id">{request.employeeId}</span>
                          </div>
                        </div>
                      </td>
                      
                      <td className="me-cell-department">
                        <span className="me-department-text">{request.department}</span>
                      </td>
                      
                      <td className="me-cell-type">
                        <span className={`me-type-badge ${REQUEST_TYPE_CONFIG[request.assetRequestType]?.className || 'me-type-new'}`}>
                          {REQUEST_TYPE_CONFIG[request.assetRequestType]?.label || request.assetRequestType}
                        </span>
                      </td>
                      
                      <td className="me-cell-status">
                        <span className={`me-status-badge ${STATUS_DISPLAY[request.currentStatus || request.status]?.className || 'me-status-pending'}`}>
                          <span className="me-status-dot" />
                          {STATUS_DISPLAY[request.currentStatus || request.status]?.label || request.currentStatus || request.status}
                        </span>
                      </td>
                      
                      <td className="me-cell-date">
                        <div className="me-date-wrapper">
                          <span className="me-date-text">
                            {request.submittedAt ? format(new Date(request.submittedAt), 'dd MMM yyyy') : '-'}
                          </span>
                          <span className="me-date-time">
                            {request.submittedAt ? format(new Date(request.submittedAt), 'hh:mm a') : ''}
                          </span>
                        </div>
                      </td>
                      
                      
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          <div className="me-pagination">
            <div className="me-pagination-info">
              Showing {requests.length > 0 ? page * rowsPerPage + 1 : 0}-{Math.min((page + 1) * rowsPerPage, totalCount)} of {totalCount}
            </div>
            <div className="me-pagination-controls">
              <select 
                className="me-pagination-select"
                value={rowsPerPage}
                onChange={(e) => { setRowsPerPage(parseInt(e.target.value)); setPage(0); }}
              >
                <option value={10}>10 / page</option>
                <option value={25}>25 / page</option>
                <option value={50}>50 / page</option>
                <option value={100}>100 / page</option>
              </select>
              <button 
                className="me-pagination-btn"
                disabled={page === 0}
                onClick={() => setPage(0)}
              >
                «
              </button>
              <button 
                className="me-pagination-btn"
                disabled={page === 0}
                onClick={() => setPage(p => Math.max(0, p - 1))}
              >
                ‹
              </button>
              <span style={{ fontSize: '13px', color: '#5f6368', padding: '0 8px' }}>
                Page {page + 1} of {Math.ceil(totalCount / rowsPerPage)}
              </span>
              <button 
                className="me-pagination-btn"
                disabled={(page + 1) * rowsPerPage >= totalCount}
                onClick={() => setPage(p => p + 1)}
              >
                ›
              </button>
              <button 
                className="me-pagination-btn"
                disabled={(page + 1) * rowsPerPage >= totalCount}
                onClick={() => setPage(Math.ceil(totalCount / rowsPerPage) - 1)}
              >
                »
              </button>
            </div>
          </div>
        </div>

        {/* Details Modal */}
        <Dialog
          open={Boolean(selectedRequestId)}
          onClose={() => setSelectedRequestId(null)}
          fullWidth
          maxWidth="lg"
          fullScreen={isMobile}
        >
          <DialogTitle sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', pr: 1 }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 500 }}>Request Details</Typography>
            <IconButton onClick={() => setSelectedRequestId(null)} size="small">
              <ClearIcon fontSize="small" />
            </IconButton>
          </DialogTitle>
          <DialogContent dividers sx={{ p: 0 }}>
            {selectedRequestId && (
              <ITRequestDetails requestId={selectedRequestId} embedded onClose={() => setSelectedRequestId(null)} />
            )}
          </DialogContent>
        </Dialog>
        

        {/* Loading Overlay */}
        {loading && requests.length === 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
            <div className="me-loading-spinner" />
          </div>    
        )}
      </div>
    </div>
  );
};

export default ITRequestsList;