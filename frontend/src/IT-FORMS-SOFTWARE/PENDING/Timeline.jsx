// Timeline.jsx
import React, { useState, useEffect } from "react";
import "./Timeline.css";

const Timeline = ({ requestId, requestType, token }) => {
  const [timelineData, setTimelineData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (requestId) {
      loadTimeline();
    }
  }, [requestId]);

  const loadTimeline = async () => {
    try {
      setLoading(true);
      setError("");
      
      // Choose proper endpoint by request type (Annexure-3 support)
      const timelineEndpoint =
        requestType === "Annexure-3"
          ? `https://01-30225:1010/api/annexure3/${requestId}/timeline`
          : `https://01-30225:1010/api/requests/${requestId}/timeline`;

      const res = await fetch(timelineEndpoint, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (!res.ok) throw new Error("Failed to load timeline");
      
      const data = await res.json();
      setTimelineData(data);
    } catch (err) {
      console.error("Error loading timeline:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // Helper function to get timeline icon
  const getTimelineIcon = (action, status) => {
    const iconMap = {
      'Submitted': '📤',
      'Approved': '✅',
      'Declined': '❌',
      'Completed': '🏁',
      'Edited': '✏️',
      'Resubmitted': '🔄',
      'Modification': '🔧',
      'Stage Changed': '🔄',
      'Forwarded': '➡️',
      'Returned': '⬅️',
      'Reverted': '↩️',
      'Hold': '⏸️',
      'Resumed': '▶️',
    };
    
    if (status === 'pending') return '⏳';
    if (status === 'reverted') return '↩️';
    return iconMap[action] || '📝';
  };

  // Helper function to get timeline color
  const getTimelineColor = (action, status) => {
    if (status === 'pending') return '#d69e2e';
    if (status === 'reverted') return '#dd6b20';
    
    const colorMap = {
      'Submitted': '#667eea',
      'Approved': '#38a169',
      'Declined': '#e53e3e',
      'Completed': '#3182ce',
      'Edited': '#d69e2e',
      'Resubmitted': '#ed8936',
      'Modification': '#805ad5',
      'Stage Changed': '#4299e1',
      'Reverted': '#dd6b20',
      'Hold': '#f59e0b',
      'Resumed': '#38a169',
    };
    return colorMap[action] || '#a0aec0';
  };

  // Format time
  const formatTime = (timestamp) => {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Format duration
  const formatDuration = (minutes) => {
    if (!minutes) return '';
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    return `${hours}h ${mins}m`;
  };

  if (loading) return <div className="timeline-loading">Loading timeline...</div>;
  if (error) return <div className="timeline-error">Error: {error}</div>;
  if (!timelineData) return <div className="timeline-empty">No timeline data available</div>;

  return (
    <div className="timeline-container">
      {/* Workflow progress */}
      {timelineData.workflow && timelineData.workflow.length > 0 && (
        <div className="workflow-progress">
          <h4>Approval Workflow</h4>
          <div className="workflow-stages">
            {timelineData.workflow.map((stage, index) => (
              <div 
                key={stage.stage} 
                className={`workflow-stage ${
                  stage.isCompleted ? 'completed' : 
                  stage.isCurrent ? 'current' : 
                  stage.isPending ? 'pending' : 'upcoming'
                }`}
              >
                <div className="stage-indicator">
                  <div className="stage-number">{index + 1}</div>
                  {stage.isCompleted && <div className="stage-check">✓</div>}
                </div>
                <div className="stage-info">
                  <div className="stage-name">{stage.displayName}</div>
                  {stage.completedAt && (
                    <div className="stage-time">{formatTime(stage.completedAt)}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Current stage info */}
      {timelineData.currentStage && (
        <div className="current-stage-card">
          <div className="current-stage-header">
            <div className="current-stage-icon">
              {getTimelineIcon('', timelineData.currentStage.status)}
            </div>
            <div className="current-stage-text">
              <h4>Current Status</h4>
              <div className="current-stage-name">{timelineData.currentStage.displayName}</div>
              <div className={`current-stage-status ${timelineData.currentStage.status}`}>
                {timelineData.currentStage.status.toUpperCase()}
              </div>
            </div>
          </div>
          
          {timelineData.nextStage && (
            <div className="next-stage-info">
              <div className="next-stage-label">Next Stage:</div>
              <div className="next-stage-details">
                <span className="next-stage-name">{timelineData.nextStage.name}</span>
                {timelineData.nextStage.approver && (
                  <div className="next-stage-approver">
                    <span className="approver-label">Approver:</span>
                    <span className="approver-name">{timelineData.nextStage.approver.name}</span>
                    <span className="approver-role">({timelineData.nextStage.approver.role})</span>
                  </div>
                )}
                {timelineData.nextStage.estimatedTime && (
                  <div className="next-stage-time">
                    Estimated: {timelineData.nextStage.estimatedTime}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Timeline;