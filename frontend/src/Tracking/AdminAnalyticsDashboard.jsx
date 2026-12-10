import React, { useEffect, useState, useCallback } from "react";
import axios from "axios";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  LineChart, Line, PieChart, Pie, Cell, Legend, AreaChart, Area
} from "recharts";
import {
  Users, Eye, TrendingUp, Clock,
  Smartphone, Monitor, Globe, Calendar,
  Download, RefreshCw, Filter,
  Search, User, Server,
  List, BarChart2, Shield
} from "lucide-react";
import "./AdminAnalyticsDashboard.css";

const API_BASE_URL = "https://apodashboard:5050";

const AdminAnalyticsDashboard = () => {
  const [dashboardData, setDashboardData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState({
    startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
    endDate: new Date()
  });
  const [realtimeStats, setRealtimeStats] = useState({ visitsLast5Min: 0 });
  const [activeTab, setActiveTab] = useState("overview");
  const [uniqueIPs, setUniqueIPs] = useState({ data: [], pagination: null });
  const [uniqueIPsError, setUniqueIPsError] = useState(null);
  const [ipActivity, setIpActivity] = useState(null);
  const [selectedIP, setSelectedIP] = useState(null);
  const [showUniqueVisitors, setShowUniqueVisitors] = useState(false);
  const [uniqueVisitorsList, setUniqueVisitorsList] = useState([]);
  const [uvLoading, setUvLoading] = useState(false);
  const [accessStats, setAccessStats] = useState(null);
  const [dashboardStats, setDashboardStats] = useState(null);
  const [activeView, setActiveView] = useState("analytics"); // analytics, access, dashboard

  // Fetch all main analytics data
  const fetchDashboardData = useCallback(async () => {
    try {
      setLoading(true);
      const response = await axios.get(
        `${API_BASE_URL}/api/admin/analytics/dashboard`
      );
      setDashboardData(response.data);
    } catch (error) {
      console.error("Failed to fetch analytics:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch realtime analytics
  const fetchRealtimeData = useCallback(async () => {
    try {
      const response = await axios.get(
        `${API_BASE_URL}/api/admin/analytics/realtime`
      );
      setRealtimeStats(response.data);
    } catch (error) {
      console.error("Failed to fetch realtime data:", error);
    }
  }, []);

  // Fetch filtered analytics by date range
  const fetchFilteredData = async (start, end) => {
    try {
      setLoading(true);
      const response = await axios.get(
        `${API_BASE_URL}/api/admin/analytics/time-range`,
        {
          params: {
            startDate: start.toISOString(),
            endDate: end.toISOString()
          }
        }
      );
      setDashboardData(prev => ({
        ...prev,
        ...response.data,
        dailyVisits: response.data.pages
      }));
    } catch (error) {
      console.error("Failed to fetch filtered data:", error);
    } finally {
      setLoading(false);
    }
  };

  // Fetch unique IPs list
  const fetchUniqueIPs = useCallback(async (page = 1, search = "") => {
    try {
      setUniqueIPsError(null);
      const response = await axios.get(
        `${API_BASE_URL}/api/admin/analytics/unique-ips`,
        {
          params: {
            page,
            limit: 20,
            search,
            sortBy: "lastVisit",
            sortOrder: "desc"
          }
        }
      );
      const list = Array.isArray(response.data?.data)
        ? response.data.data
        : Array.isArray(response.data)
          ? response.data
          : [];
      const pagination = response.data?.pagination ?? null;
      setUniqueIPs({ data: list, pagination });
    } catch (error) {
      console.error("Failed to fetch unique IPs:", error);
      setUniqueIPs({ data: [], pagination: null });
      setUniqueIPsError("Failed to load IPs");
    }
  }, []);

  // Fetch unique visitors list (click handler for StatCard)
  const fetchUniqueVisitors = useCallback(async () => {
    try {
      setUvLoading(true);
      const response = await axios.get(`${API_BASE_URL}/api/admin/analytics/unique-visitors`);
      // response could be { data: [...] } or array
      const list = response.data?.data || response.data || [];
      setUniqueVisitorsList(list);
      setShowUniqueVisitors(true);
    } catch (error) {
      console.error("Failed to fetch unique visitors:", error);
      setUniqueVisitorsList([]);
      setShowUniqueVisitors(true);
    } finally {
      setUvLoading(false);
    }
  }, []);

  // Fetch activity for specific IP
  const fetchIPActivity = useCallback(async (ip) => {
    try {
      setSelectedIP(ip);
      const response = await axios.get(
        `${API_BASE_URL}/api/admin/analytics/ip/${ip}/activity`
      );
      setIpActivity(response.data);
    } catch (error) {
      console.error("Failed to fetch IP activity:", error);
    }
  }, []);

  // Export all unique IPs
  const exportIPs = async () => {
    try {
      const response = await axios.get(
        `${API_BASE_URL}/api/admin/analytics/export-ips`
      );

      // Create download link
      const dataStr = JSON.stringify(response.data, null, 2);
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(dataBlob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `unique-ips-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      alert(`Exported ${response.data.totalUniqueIPs} unique IP addresses`);
    } catch (error) {
      console.error("Failed to export IPs:", error);
      alert("Failed to export IP addresses");
    }
  };

  // ========== ACCESS REQUEST ENDPOINTS ==========

  // ========== DASHBOARD STATS ENDPOINT ==========

  // Fetch comprehensive dashboard stats
  const fetchDashboardStats = useCallback(async () => {
    try {
      const response = await axios.get(
        `${API_BASE_URL}/api/dashboard/stats`
      );
      setDashboardStats(response.data);
    } catch (error) {
      console.error("Failed to fetch dashboard stats:", error);
    }
  }, []);

  // Initialize all data
  useEffect(() => {
    if (activeView === "analytics") {
      fetchDashboardData();
      fetchUniqueIPs();
    } else if (activeView === "dashboard") {
      fetchDashboardStats();
    }

    // Common real-time updates
    const realtimeInterval = setInterval(fetchRealtimeData, 30000);
    const refreshInterval = setInterval(() => {
      if (activeView === "analytics") {
        fetchDashboardData();
      } else if (activeView === "dashboard") {
        fetchDashboardStats();
      }
    }, 60000);

    return () => {
      clearInterval(realtimeInterval);
      clearInterval(refreshInterval);
    };
  }, [activeView, fetchDashboardData, fetchUniqueIPs, fetchDashboardStats, fetchRealtimeData]);

  const handleDateRangeChange = (type, date) => {
    const newRange = { ...dateRange, [type]: date };
    setDateRange(newRange);
    fetchFilteredData(newRange.startDate, newRange.endDate);
  };

  const handleRefresh = () => {
    if (activeView === "analytics") {
      fetchDashboardData();
      fetchUniqueIPs();
    } else if (activeView === "dashboard") {
      fetchDashboardStats();
    }
    fetchRealtimeData();
  };



  const exportData = () => {
    let dataToExport;
    let filename;

    if (activeView === "analytics") {
      dataToExport = dashboardData;
      filename = `analytics-${new Date().toISOString().split('T')[0]}.json`;
    } else if (activeView === "access") {
      dataToExport = { accessStats };
      filename = `access-requests-${new Date().toISOString().split('T')[0]}.json`;
    } else if (activeView === "dashboard") {
      dataToExport = dashboardStats;
      filename = `dashboard-stats-${new Date().toISOString().split('T')[0]}.json`;
    }

    const dataStr = JSON.stringify(dataToExport, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884D8'];
  const DEVICE_COLORS = ['#0088FE', '#00C49F', '#FFBB28'];
  const ACCESS_COLORS = ['#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

  if (loading && !dashboardData && activeView === "analytics") {
    return <DashboardSkeleton />;
  }

  return (
    <div className="aad-container">
      <div className="aad-wrapper">
        {/* Header with View Toggle */}
        <div className="aad-header">
          <div>
            <h1 className="aad-title">
              {activeView === "analytics" && "Analytics Dashboard"}

            </h1>
            <p className="aad-subtitle">
              {activeView === "analytics" && "Monitor your website traffic and user behavior"}

            </p>
          </div>

          {/* View Toggle */}
          <div className="aad-view-toggle">
            <button
              onClick={() => setActiveView("analytics")}
              className={`aad-view-button ${activeView === "analytics" ? "aad-view-button-active" : ""}`}
            >
              <BarChart2 className="aad-icon-size" />
              Analytics
            </button>

          </div>

          <div className="aad-header-actions">
            {activeView === "analytics" && (
              <div className="aad-realtime-badge">
                <Clock className="aad-icon-blue aad-icon-size" />
                <span className="aad-font-semibold">{realtimeStats.visitsLast5Min}</span>
                <span className="aad-text-sm aad-icon-gray">visits last 5 min</span>
              </div>
            )}
            <button
              onClick={handleRefresh}
              className="aad-button"
            >
              <RefreshCw className="aad-icon-gray aad-icon-size" />
              Refresh
            </button>
            <button
              onClick={exportData}
              className="aad-button"
            >
              <Download className="aad-icon-gray aad-icon-size" />
              Export
            </button>
          </div>
        </div>

        {/* ANALYTICS VIEW */}
        {activeView === "analytics" && (
          <>
            {/* Stats Cards */}
            <div className="aad-stats-grid">
              <StatCard
                title="Total Visits"
                value={dashboardData?.totalVisits}
                icon={<Eye className="aad-icon-size" />}
                color="blue"
                loading={loading}
              />
              <StatCard
                title="Unique Visitors"
                value={dashboardData?.uniqueVisitors}
                icon={<Users className="aad-icon-size" />}
                color="green"
                loading={loading}
                onClick={fetchUniqueVisitors}
              />
              <StatCard
                title="Unique IPs"
                value={uniqueIPs?.pagination?.total || 0}
                icon={<Server className="aad-icon-size" />}
                color="purple"
                loading={loading}
              />
              <StatCard
                title="Pages Tracked"
                value={dashboardData?.pageWise?.length || 0}
                icon={<Globe className="aad-icon-size" />}
                color="orange"
                loading={loading}
              />
            </div>

            {/* Date Filter */}
            <div className="aad-filter-section">
              <div className="aad-filter-header">
                <Filter className="aad-icon-gray aad-icon-size" />
                <h3 className="aad-filter-title">Date Range Filter</h3>
              </div>
              <div className="aad-filter-controls">
                <div className="aad-date-group">
                  <label className="aad-date-label">From</label>
                  <input
                    type="date"
                    value={dateRange.startDate.toISOString().split('T')[0]}
                    onChange={(e) => handleDateRangeChange('startDate', new Date(e.target.value))}
                    className="aad-date-input"
                  />
                </div>
                <div className="aad-date-group">
                  <label className="aad-date-label">To</label>
                  <input
                    type="date"
                    value={dateRange.endDate.toISOString().split('T')[0]}
                    onChange={(e) => handleDateRangeChange('endDate', new Date(e.target.value))}
                    className="aad-date-input"
                  />
                </div>
                <button
                  onClick={() => {
                    const newRange = {
                      startDate: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
                      endDate: new Date()
                    };
                    setDateRange(newRange);
                    fetchFilteredData(newRange.startDate, newRange.endDate);
                  }}
                  className="aad-reset-button"
                >
                  Reset
                </button>
              </div>
            </div>

            {/* Tabs Navigation */}
            <div className="aad-tabs-container">
              <div className="aad-tabs-list">
                {['overview', 'pages', 'devices', 'ips'].map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setActiveTab(tab)}
                    className={`aad-tab-button ${activeTab === tab
                        ? 'aad-tab-button-active'
                        : 'aad-tab-button-inactive'
                      }`}
                  >
                    {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            {/* Charts Content */}
            {activeTab === "overview" && (
              <div className="aad-chart-grid">
                {/* Daily Visits Chart */}
                <div className="aad-chart-card">
                  <div className="aad-chart-header">
                    <Calendar className="aad-icon-blue aad-icon-size" />
                    <h3 className="aad-chart-title">Daily Visits Trend</h3>
                  </div>
                  <div className="aad-chart-container">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dashboardData?.dailyVisits}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="_id" />
                        <YAxis />
                        <Tooltip />
                        <Area
                          type="monotone"
                          dataKey="count"
                          stroke="#8884d8"
                          fill="#8884d8"
                          fillOpacity={0.3}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Device Distribution */}
                <div className="aad-chart-card">
                  <div className="aad-chart-header">
                    <Smartphone className="aad-icon-green aad-icon-size" />
                    <h3 className="aad-chart-title">Device Distribution</h3>
                  </div>
                  <div className="aad-chart-container">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={dashboardData?.deviceStats}
                          cx="50%"
                          cy="50%"
                          labelLine={false}
                          label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                          outerRadius={80}
                          fill="#8884d8"
                          dataKey="count"
                        >
                          {dashboardData?.deviceStats?.map((entry, index) => (
                            <Cell key={`cell-${index}`} fill={DEVICE_COLORS[index % DEVICE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip />
                        <Legend />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "pages" && (
              <div className="aad-full-chart-card">
                <h3 className="aad-chart-title aad-mb-6">Top Pages by Visits</h3>
                <div className="aad-full-chart-container">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dashboardData?.pageWise}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="page" angle={-45} textAnchor="end" height={80} />
                      <YAxis />
                      <Tooltip />
                      <Bar dataKey="count" fill="#0088FE" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {activeTab === "devices" && (
              <div className="aad-chart-grid">
                {/* Hourly Traffic */}
                <div className="aad-chart-card">
                  <h3 className="aad-chart-title aad-mb-6">Last 24 Hours Traffic</h3>
                  <div className="aad-chart-container">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={dashboardData?.hourlyVisits}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="_id" />
                        <YAxis />
                        <Tooltip />
                        <Line type="monotone" dataKey="count" stroke="#FF8042" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Browser Usage */}
                <div className="aad-chart-card">
                  <h3 className="aad-chart-title aad-mb-6">Browser Usage</h3>
                  <div className="aad-chart-container aad-flex aad-items-center aad-justify-between">
                    <div className="aad-empty-state">
                      <Globe className="aad-icon-gray aad-icon-size" />
                      <p>Browser analytics coming soon</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "ips" && (
              <div className="aad-full-chart-card">
                <div className="aad-ip-section">
                  {/* Unique IPs List */}
                  <div className="aad-ip-list-section">
                    <div className="aad-ip-list-header">
                      <h3 className="aad-chart-title">Unique IP Addresses</h3>
                      <div className="aad-ip-search">
                        <Search className="aad-icon-gray aad-icon-size" />
                        <input
                          type="text"
                          placeholder="Search IP..."
                          onChange={(e) => fetchUniqueIPs(1, e.target.value)}
                          className="aad-ip-search-input"
                        />
                        <button
                          onClick={exportIPs}
                          className="aad-ip-export-button"
                        >
                          <Download className="aad-icon-size" />
                          Export All
                        </button>
                      </div>
                    </div>

                    <div className="aad-ip-table-container">
                      <table className="aad-ip-table">
                        <thead>
                          <tr>
                            <th>IP Address</th>
                            <th>Total Visits</th>
                            <th>First Visit</th>
                            <th>Last Visit</th>
                            <th>Unique Pages</th>
                            <th>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {uniqueIPs.data.map((ipData, index) => (
                            <tr key={index}>
                              <td className="aad-ip-cell">{ipData.ipAddress}</td>
                              <td>{ipData.totalVisits}</td>
                              <td>{new Date(ipData.firstVisit).toLocaleDateString()}</td>
                              <td>{new Date(ipData.lastVisit).toLocaleString()}</td>
                              <td>{ipData.uniquePagesVisited}</td>
                              <td>
                                <button
                                  onClick={() => fetchIPActivity(ipData.ipAddress)}
                                  className="aad-view-ip-button"
                                >
                                  View Activity
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {uniqueIPsError && (
                      <div className="aad-empty-state">{uniqueIPsError}</div>
                    )}
                    {!uniqueIPsError && uniqueIPs.data.length === 0 && (
                      <div className="aad-empty-state">No IPs found</div>
                    )}

                    {/* Pagination */}
                    {uniqueIPs.pagination && uniqueIPs.pagination.pages > 1 && (
                      <div className="aad-pagination">
                        <button
                          disabled={uniqueIPs.pagination.page === 1}
                          onClick={() => fetchUniqueIPs(uniqueIPs.pagination.page - 1)}
                        >
                          Previous
                        </button>
                        <span>Page {uniqueIPs.pagination.page} of {uniqueIPs.pagination.pages}</span>
                        <button
                          disabled={uniqueIPs.pagination.page === uniqueIPs.pagination.pages}
                          onClick={() => fetchUniqueIPs(uniqueIPs.pagination.page + 1)}
                        >
                          Next
                        </button>
                      </div>
                    )}
                  </div>

                  {/* IP Activity Details */}
                  {selectedIP && ipActivity && (
                    <div className="aad-ip-detail-section">
                      <div className="aad-ip-detail-header">
                        <h3 className="aad-chart-title">Activity for {selectedIP}</h3>
                        <button
                          onClick={() => setSelectedIP(null)}
                          className="aad-close-button"
                        >
                          Close
                        </button>
                      </div>

                      <div className="aad-ip-summary">
                        <div className="aad-ip-summary-item">
                          <span>Total Visits:</span>
                          <strong>{ipActivity.summary?.totalVisits}</strong>
                        </div>
                        <div className="aad-ip-summary-item">
                          <span>First Visit:</span>
                          <strong>{new Date(ipActivity.summary?.firstVisit).toLocaleString()}</strong>
                        </div>
                        <div className="aad-ip-summary-item">
                          <span>Last Visit:</span>
                          <strong>{new Date(ipActivity.summary?.lastVisit).toLocaleString()}</strong>
                        </div>
                        <div className="aad-ip-summary-item">
                          <span>Unique Pages:</span>
                          <strong>{ipActivity.summary?.uniquePagesCount}</strong>
                        </div>
                      </div>

                      <h4 className="aad-ip-subtitle">Most Visited Pages</h4>
                      <div className="aad-top-pages">
                        {ipActivity.topPages?.map((page, index) => (
                          <div key={index} className="aad-top-page-item">
                            <span>{page._id}</span>
                            <span>{page.count} visits</span>
                          </div>
                        ))}
                      </div>

                      <h4 className="aad-ip-subtitle">Recent Activity</h4>
                      <div className="aad-ip-activity-list">
                        {ipActivity.visits?.map((visit, index) => (
                          <div key={index} className="aad-ip-activity-item">
                            <div className="aad-ip-activity-page">{visit.page}</div>
                            <div className="aad-ip-activity-device">{visit.deviceType}</div>
                            <div className="aad-ip-activity-time">
                              {new Date(visit.visitedAt).toLocaleString()}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Pagination for activity */}
                      {ipActivity.pagination && ipActivity.pagination.pages > 1 && (
                        <div className="aad-pagination">
                          <button
                            disabled={ipActivity.pagination.page === 1}
                            onClick={() => fetchIPActivity(selectedIP, ipActivity.pagination.page - 1)}
                          >
                            Previous
                          </button>
                          <span>Page {ipActivity.pagination.page} of {ipActivity.pagination.pages}</span>
                          <button
                            disabled={ipActivity.pagination.page === ipActivity.pagination.pages}
                            onClick={() => fetchIPActivity(selectedIP, ipActivity.pagination.page + 1)}
                          >
                            Next
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Recent Visitors Table */}
            <div className="aad-table-container">
              <div className="aad-table-header">
                <h3 className="aad-table-title">Recent Visitors</h3>
              </div>
              <div className="aad-table-wrapper">
                <table className="aad-table">
                  <thead className="aad-table-head">
                    <tr>
                      <th className="aad-table-th">IP Address</th>
                      <th className="aad-table-th">Page</th>
                      <th className="aad-table-th">Device</th>
                      <th className="aad-table-th">Browser</th>
                      <th className="aad-table-th">Time</th>
                    </tr>
                  </thead>
                  <tbody className="aad-table-body">
                    {dashboardData?.recentVisits?.map((visit, index) => (
                      <tr key={index} className="aad-table-row">
                        <td className="aad-table-td aad-ip-cell">
                          {visit.ipAddress}
                        </td>
                        <td className="aad-table-td">
                          {visit.page}
                        </td>
                        <td className="aad-table-td">
                          <span className={`aad-device-badge ${visit.deviceType === 'Mobile'
                              ? 'aad-device-badge-mobile'
                              : 'aad-device-badge-desktop'
                            }`}>
                            {visit.deviceType === 'Mobile' ?
                              <Smartphone className="aad-icon-size" /> :
                              <Monitor className="aad-icon-size" />
                            }
                            {visit.deviceType || 'Desktop'}
                          </span>
                        </td>
                        <td className="aad-table-td">
                          {visit.browser || 'Unknown'}
                        </td>
                        <td className="aad-table-td">
                          {new Date(visit.visitedAt).toLocaleString([], {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {(!dashboardData?.recentVisits || dashboardData.recentVisits.length === 0) && (
                <div className="aad-empty-state">
                  No recent visits to display
                </div>
              )}
            </div>
          </>
        )}

        {/* ACCESS REQUESTS VIEW */}
        {activeView === "access" && (
          <>
            {/* Access Request Stats */}
            <div className="aad-stats-grid">
              <StatCard
                title="Total Requests"
                value={accessStats?.summary?.total}
                icon={<List className="aad-icon-size" />}
                color="blue"
                loading={loading}
              />
              <StatCard
                title="Windows Access"
                value={accessStats?.counts?.windows}
                icon={<Monitor className="aad-icon-size" />}
                color="green"
                loading={loading}
              />
              <StatCard
                title="Email Access"
                value={accessStats?.counts?.email}
                icon={<User className="aad-icon-size" />}
                color="purple"
                loading={loading}
              />
              <StatCard
                title="Internet Access"
                value={accessStats?.counts?.internet}
                icon={<Globe className="aad-icon-size" />}
                color="orange"
                loading={loading}
              />
            </div>

            {/* Access Type Breakdown */}
            <div className="aad-full-chart-card">
              <h3 className="aad-chart-title aad-mb-6">Access Type Distribution</h3>
              <div className="aad-full-chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={[
                        { name: 'Windows', value: accessStats?.counts?.windows || 0 },
                        { name: 'Email', value: accessStats?.counts?.email || 0 },
                        { name: 'Internet', value: accessStats?.counts?.internet || 0 },
                        { name: 'Internal', value: accessStats?.counts?.internal || 0 },
                        { name: 'Other Domain', value: accessStats?.counts?.otherdomain || 0 },
                      ]}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {[0, 1, 2, 3, 4].map((index) => (
                        <Cell key={`cell-${index}`} fill={ACCESS_COLORS[index % ACCESS_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>


          </>
        )}

        {/* DASHBOARD VIEW */}
        {activeView === "dashboard" && (
          <>
            {/* System Stats Cards */}
            <div className="aad-stats-grid">
              <StatCard
                title="Total Access Requests"
                value={dashboardStats?.access?.total}
                icon={<Shield className="aad-icon-size" />}
                color="blue"
                loading={loading}
              />
              <StatCard
                title="Total Asset Requests"
                value={dashboardStats?.assets?.total}
                icon={<Server className="aad-icon-size" />}
                color="green"
                loading={loading}
              />
              <StatCard
                title="Pending Requests"
                value={dashboardStats?.access?.statusCounts?.[0]?.count || 0}
                icon={<Clock className="aad-icon-size" />}
                color="orange"
                loading={loading}
              />
              <StatCard
                title="Avg Completion Days"
                value={dashboardStats?.access?.averageCompletionTime?.[0]?.avgDays?.toFixed(1) || 0}
                icon={<TrendingUp className="aad-icon-size" />}
                color="purple"
                loading={loading}
              />
            </div>

            {/* Recent Activity */}
            <div className="aad-chart-grid">
              <div className="aad-chart-card">
                <h3 className="aad-chart-title">Recent Access Requests</h3>
                <div className="aad-activity-list">
                  {dashboardStats?.recentActivity?.access?.map((item, index) => (
                    <div key={index} className="aad-activity-item">
                      <div className="aad-activity-info">
                        <strong>{item.firstName} {item.lastName}</strong>
                        <span>{item.department}</span>
                      </div>
                      <span className={`aad-status-badge aad-status-${item.status}`}>
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="aad-chart-card">
                <h3 className="aad-chart-title">Recent Asset Requests</h3>
                <div className="aad-activity-list">
                  {dashboardStats?.recentActivity?.assets?.map((item, index) => (
                    <div key={index} className="aad-activity-item">
                      <div className="aad-activity-info">
                        <strong>{item.firstName} {item.lastName}</strong>
                        <span>{item.department}</span>
                      </div>
                      <span className={`aad-status-badge aad-status-${item.status}`}>
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Department Stats */}
            <div className="aad-full-chart-card">
              <h3 className="aad-chart-title">Top Departments by Requests</h3>
              <div className="aad-full-chart-container">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dashboardStats?.access?.departmentStats || []}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="_id" />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="count" fill="#10B981" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
        {/* Unique Visitors Modal */}
        {showUniqueVisitors && (
          <div className="aad-modal-overlay">
            <div className="aad-modal">
              <div className="aad-modal-header">
                <h3 className="aad-chart-title">Unique Visitors</h3>
                <button
                  onClick={() => setShowUniqueVisitors(false)}
                  className="aad-close-button"
                >
                  Close
                </button>
              </div>
              <div className="aad-modal-body">
                {uvLoading ? (
                  <div className="aad-empty-state">Loading...</div>
                ) : uniqueVisitorsList.length === 0 ? (
                  <div className="aad-empty-state">No unique visitors found</div>
                ) : (
                  <div className="aad-table-wrapper">
                    <table className="aad-table">
                      <thead>
                        <tr>
                          <th>Identifier</th>
                          <th>Visits</th>
                          <th>First Visit</th>
                          <th>Last Visit</th>
                          <th>Details</th>
                        </tr>
                      </thead>
                      <tbody>
                        {uniqueVisitorsList.map((v, i) => {
                          const id = v.ipAddress || v.visitorId || v._id || v.identifier || 'N/A';
                          const visits = v.totalVisits || v.visits || v.count || 0;
                          const first = v.firstVisit ? new Date(v.firstVisit).toLocaleString() : (v.firstVisit || '');
                          const last = v.lastVisit ? new Date(v.lastVisit).toLocaleString() : (v.lastVisit || '');
                          const details = v.userAgent || v.metadata || v.info || null;
                          return (
                            <tr key={i}>
                              <td className="aad-table-td aad-ip-cell">{id}</td>
                              <td className="aad-table-td">{visits}</td>
                              <td className="aad-table-td">{first}</td>
                              <td className="aad-table-td">{last}</td>
                              <td className="aad-table-td">{details ? (typeof details === 'string' ? details : JSON.stringify(details)) : '-'}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const StatCard = ({ title, value, icon, color, loading = false, onClick }) => {
  const colorMap = {
    blue: 'aad-stat-card-blue',
    green: 'aad-stat-card-green',
    purple: 'aad-stat-card-purple',
    orange: 'aad-stat-card-orange'
  };

  const iconColorMap = {
    blue: 'aad-stat-icon-blue',
    green: 'aad-stat-icon-green',
    purple: 'aad-stat-icon-purple',
    orange: 'aad-stat-icon-orange'
  };

  const iconColorClassMap = {
    blue: 'aad-icon-blue',
    green: 'aad-icon-green',
    purple: 'aad-icon-purple',
    orange: 'aad-icon-orange'
  };

  if (loading) {
    return (
      <div className="aad-skeleton-card">
        <div className="aad-skeleton-line aad-skeleton-line-small"></div>
        <div className="aad-skeleton-line aad-skeleton-line-medium"></div>
      </div>
    );
  }
  const content = (
    <div className={`aad-stat-card ${colorMap[color]}`} style={onClick ? { cursor: 'pointer' } : {}}>
      <div className="aad-stat-card-content">
        <div>
          <p className="aad-stat-title">{title}</p>
          <p className="aad-stat-value">{value?.toLocaleString?.() ?? value}</p>
        </div>
        <div className={`aad-stat-icon-wrapper ${iconColorMap[color]}`}>
          {React.cloneElement(icon, { className: `${iconColorClassMap[color]} aad-icon-size` })}
        </div>
      </div>
    </div>
  );

  if (onClick) {
    return (
      <button onClick={onClick} className="aad-stat-button" style={{ background: 'none', border: 'none', padding: 0 }}>
        {content}
      </button>
    );
  }

  return content;
};

const DashboardSkeleton = () => (
  <div className="aad-skeleton-container">
    <div className="aad-skeleton-grid">
      {[1, 2, 3, 4].map(i => (
        <div key={i} className="aad-skeleton-card">
          <div className="aad-skeleton-line aad-skeleton-line-small"></div>
          <div className="aad-skeleton-line aad-skeleton-line-medium"></div>
        </div>
      ))}
    </div>
    <div className="aad-skeleton-chart-grid">
      <div className="aad-skeleton-chart"></div>
      <div className="aad-skeleton-chart"></div>
    </div>
    <div className="aad-skeleton-large-chart"></div>
  </div>
);

export default AdminAnalyticsDashboard;

// Unique Visitors Modal (renders when fetched)
/* Modal markup inserted below export so it's available in the file scope but will
  be conditionally rendered from the component via state. The component uses
  `showUniqueVisitors` and `uniqueVisitorsList` state variables that were
  added earlier. */
