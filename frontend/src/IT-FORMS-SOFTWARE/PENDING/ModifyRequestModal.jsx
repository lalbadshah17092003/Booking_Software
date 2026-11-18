import React, { useState } from "react";
import "./ModifyRequestModal.css";

const ModifyRequestModal = ({
  show,
  editData,
  setEditData,
  saveModification,
  closeModal,
  handleFolderNameChange,
  editId,
}) => {
  const [errorMessage, setErrorMessage] = useState("");
  const [invalidIndexes, setInvalidIndexes] = useState([]);

  if (!show) return null;

  // ---------------------------------------
  // ✅ Add Folder (default: read = true, write = false)
  // ---------------------------------------
  const addFolder = () => {
    setEditData({
      ...editData,
      folders: [...editData.folders, { name: "", read: true, write: false }],
    });
  };

  // 🧠 Access logic handling
  const handleAccessChange = (type, checked) => {
    let updated = { ...editData };

    switch (type) {
      // 🟢 If "Other Domain" is checked → tick all three
      case "otherDomainAccess":
        if (checked) {
          updated = {
            ...updated,
            emailId: true,
            internalAccess: true,
            otherDomainAccess: true,
          };
        } else {
          updated.otherDomainAccess = false;
          // If both subdomains are now false → untick email too
          if (!updated.internalAccess && !updated.otherDomainAccess) {
            updated.emailId = false;
          }
        }
        break;

      // 🟢 If "Internal Domain" is checked → tick Email + Internal
      case "internalAccess":
        if (checked) {
          updated = {
            ...updated,
            emailId: true,
            internalAccess: true,
          };
        } else {
          updated.internalAccess = false;
          // If both subdomains now false → untick email too
          if (!updated.internalAccess && !updated.otherDomainAccess) {
            updated.emailId = false;
          }
        }
        break;

      // 🟢 If "Email Access" is checked → tick Internal Domain by default
      case "emailId":
        if (checked) {
          updated.emailId = true;
          updated.internalAccess = true; // Default internal domain
        } else {
          // Uncheck all sub-options when Email Access is unchecked
          updated = {
            ...updated,
            emailId: false,
            internalAccess: false,
            otherDomainAccess: false,
            mobileEmailAccess: false,
          };
        }
        break;

      // 🟢 If "Mobile Email Access" is checked → tick Email too
      case "mobileEmailAccess":
        if (checked) {
          updated = {
            ...updated,
            emailId: true,
            mobileEmailAccess: true,
          };
        } else {
          updated.mobileEmailAccess = false;
          // If all sub-domains are now false → untick email too
          if (!updated.internalAccess && !updated.otherDomainAccess && !updated.mobileEmailAccess) {
            updated.emailId = false;
          }
        }
        break;

      default:
        updated[type] = checked;
    }

    setEditData(updated);
  };

  // ---------------------------------------
  // ✅ Secure Read/Write logic
  // ---------------------------------------
  const handleFolderChange = (index, type) => {
    const updatedFolders = [...editData.folders];

    if (type === "read") {
      const newReadValue = !updatedFolders[index].read;
      updatedFolders[index].read = newReadValue;

      // ❗ If read is unchecked → write must also turn off
      if (!newReadValue) {
        updatedFolders[index].write = false;
      }
    }

    if (type === "write") {
      const newWriteValue = !updatedFolders[index].write;
      updatedFolders[index].write = newWriteValue;

      // ❗ If write is enabled → read MUST stay enabled
      if (newWriteValue) {
        updatedFolders[index].read = true;
      }
    }

    setEditData({ ...editData, folders: updatedFolders });
  };

  // -----------------------------
  // Save validation
  // -----------------------------
  const handleSave = () => {
    // ❗ Check empty folder names
    const invalid = editData.folders
      .map((f, i) => (!f.name?.trim() ? i : null))
      .filter((i) => i !== null);

    if (invalid.length > 0) {
      setInvalidIndexes(invalid);
      setErrorMessage("Please fill all folder names before saving.");
      return;
    }

    // ❗ NEW CHECK: Read must be true for every folder
    const invalidPermissions = editData.folders
      .map((f, i) => (!f.read ? i : null))
      .filter((i) => i !== null);

    if (invalidPermissions.length > 0) {
      setInvalidIndexes(invalidPermissions);
      setErrorMessage("Read access is mandatory for all folders.");
      return;
    }

    // Everything OK → Save
    setInvalidIndexes([]);
    setErrorMessage("");
    saveModification(editId);
  };

  return (
    <div
      className="hrm-overlay"
      onClick={() => {
        setErrorMessage("");
        setInvalidIndexes([]);
        closeModal();
      }}
    >
      <div className="hrm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="hrm-title">
          <h3>✏️ Modify Request</h3>
        </div>

        <div className="hrm-grid">
          <div className="hrm-col">
            <h4>Access Requests</h4>
            <table className="hrm-table">
              <tbody>
                <tr>
                  <td>
                    <input
                      type="checkbox"
                      checked={!!editData.windowId}
                      onChange={(e) =>
                        setEditData({ ...editData, windowId: e.target.checked })
                      }
                    />
                  </td>
                  <td>Windows Access</td>
                </tr>

                <tr>
                  <td>
                    <input
                      type="checkbox"
                      checked={!!editData.internetId}
                      onChange={(e) =>
                        setEditData({
                          ...editData,
                          internetId: e.target.checked,
                        })
                      }
                    />
                  </td>
                  <td>Internet Access</td>
                </tr>

                {/* EMAIL ACCESS */}
                <tr>
                  <td>
                    <input
                      type="checkbox"
                      checked={!!editData.emailId}
                      onChange={(e) =>
                        handleAccessChange("emailId", e.target.checked)
                      }
                    />
                  </td>
                  <td>Email Access</td>
                </tr>

                {/* SUB ACCESS (VISIBLE ONLY IF EMAIL ACCESS SELECTED) */}
                {editData.emailId && (
                  <>
                    <tr className="hrm-sub-row">
                      <td>
                        <input
                          type="checkbox"
                          checked={!!editData.internalAccess}
                          onChange={(e) =>
                            handleAccessChange(
                              "internalAccess",
                              e.target.checked
                            )
                          }
                        />
                      </td>
                      <td>— Internal Domain</td>
                    </tr>
                    <tr className="hrm-sub-row">
                      <td>
                        <input
                          type="checkbox"
                          checked={!!editData.otherDomainAccess}
                          onChange={(e) =>
                            handleAccessChange(
                              "otherDomainAccess",
                              e.target.checked
                            )
                          }
                        />
                      </td>
                      <td>— Other Domain</td>
                    </tr>
                    <tr className="hrm-sub-row">
                      <td>
                        <input
                          type="checkbox"
                          checked={!!editData.mobileEmailAccess}
                          onChange={(e) =>
                            handleAccessChange(
                              "mobileEmailAccess",
                              e.target.checked
                            )
                          }
                        />
                      </td>
                      <td>— Email access on Mobile phone</td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
          </div>
          {/* RIGHT: Folder Section */}
          <div className="hrm-col">
            <h4>Folder Access</h4>
            <table className="hrm-table">
              <thead>
                <tr>
                  <th>Folder</th>
                  <th>Read</th>
                  <th>Write</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {editData.folders.map((folder, i) => (
                  <tr key={i}>
                    <td>
                      <input
                        type="text"
                        placeholder="Folder Name"
                        value={folder.name}
                        onChange={(e) => {
                          handleFolderNameChange(i, e.target.value);
                          setInvalidIndexes(
                            invalidIndexes.filter((x) => x !== i)
                          );
                        }}
                        className={`hrm-input ${
                          invalidIndexes.includes(i) ? "hrm-invalid" : ""
                        }`}
                      />
                    </td>

                    {/* READ CHECKBOX */}
                    <td>
                      <input
                        type="checkbox"
                        checked={folder.read}
                        onChange={() => handleFolderChange(i, "read")}
                        disabled={folder.write} // ❗ Read cannot be unchecked while Write is ON
                      />
                    </td>

                    {/* WRITE CHECKBOX */}
                    <td>
                      <input
                        type="checkbox"
                        checked={folder.write}
                        onChange={() => handleFolderChange(i, "write")}
                      />
                    </td>

                    <td>
                      <button
                        className="hrm-btn hrm-remove"
                        onClick={() => {
                          const updated = editData.folders.filter(
                            (_, idx) => idx !== i
                          );
                          setEditData({ ...editData, folders: updated });
                        }}
                      >
                        🗑
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <button className="hrm-btn hrm-add" onClick={addFolder}>
              ➕ Add Folder
            </button>

            {errorMessage && <p className="hrm-error-msg">⚠️ {errorMessage}</p>}
          </div>
        </div>

        {/* Remarks */}
        <textarea
          placeholder="Remarks"
          className="hrm-input hrm-remarks"
          value={editData.remark || ""}
          onChange={(e) =>
            setEditData({ ...editData, remark: e.target.value })
          }
        />

        <div className="hrm-actions">
          <button className="hrm-btn hrm-save" onClick={handleSave}>
            💾 Save
          </button>
          <button
            className="hrm-btn hrm-cancel"
            onClick={() => {
              setErrorMessage("");
              setInvalidIndexes([]);
              closeModal();
            }}
          >
            ✖ Cancel
          </button>
        </div>
      </div>
    </div>
  );
};

export default ModifyRequestModal;
