import React from "react";
import "./ModifyAssetRequestModal.css"; // new CSS file

const ModifyAssetModal = ({
  show,
  editData,
  setEditData,
  saveModification,
  closeModal,
  editId,
}) => {
  if (!show) return null;

  const toggleField = (field) => {
    setEditData({ ...editData, [field]: !editData[field] });
  };

  return (
    <div className="arm-overlay" onClick={closeModal}>
      <div className="arm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="arm-title"><h3>🛠 Modify Asset Request</h3></div>

        <div className="arm-grid">
          <label>
            <input
              type="checkbox"
              checked={editData.laptop || false}
              onChange={() => toggleField("laptop")}
            />
            💻 Laptop
          </label>
          <label>
            <input
              type="checkbox"
              checked={editData.desktop || false}
              onChange={() => toggleField("desktop")}
            />
            🖥 Desktop
          </label>
          <label>
            <input
              type="checkbox"
              checked={editData.printer || false}
              onChange={() => toggleField("printer")}
            />
            🖨 Printer
          </label>
          <label>
            <input
              type="checkbox"
              checked={editData.monitor || false}
              onChange={() => toggleField("monitor")}
            />
            🖥 Monitor
          </label>
          <label>
            <input
              type="checkbox"
              checked={editData.storage || false}
              onChange={() => toggleField("storage")}
            />
            💾 Storage
          </label>
          <label>
            <input
              type="checkbox"
              checked={editData.other || false}
              onChange={() => toggleField("other")}
            />
            🔧 Other
          </label>
          {editData.other && (
            <input
              type="text"
              className="arm-input"
              placeholder="Specify other asset"
              value={editData.otherText || ""}
              onChange={(e) =>
                setEditData({ ...editData, otherText: e.target.value })
              }
            />
          )}
        </div>

        <textarea
          placeholder="Remarks"
          className="arm-input arm-remarks"
          value={editData.remark || ""}
          onChange={(e) =>
            setEditData({ ...editData, remark: e.target.value })
          }
        />

        <div className="arm-actions">
          
          <button
            className="arm-btn arm-save"
            onClick={() => saveModification(editId)}
          >
            💾 Save
          </button>
          <button
            className="arm-btn arm-cancel"
            onClick={closeModal}
          >
            ✖ Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default ModifyAssetModal;
