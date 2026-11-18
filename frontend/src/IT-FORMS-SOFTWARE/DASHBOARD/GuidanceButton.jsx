import React, { useState } from "react";
import { FiHelpCircle, FiX, FiFileText } from "react-icons/fi";
import iconimage from "../../styles/image.webp";
import demoVideo from "../../styles/How to Raise a request.mp4";
import "./GuidanceButton.css";

const files = [
  {
    name: "How to Raise a request ?",
    url: "/assets/guides/User Manual for Request .pdf",
    type: "pdf",
  },
   {
    name: "How to Track a request ?",
    url: "/assets/guides/How to track Request.pdf",
    type: "pdf",
  },

  {
    name: "How to Approve a request ?",
    url: "/assets/guides/HOD Manual for HEad.pdf",
    type: "pdf",
  },
  {
    name: "How to Raise a request Video Tutorial",
    url: demoVideo,
    type: "video",
  },
];

export default function GuidanceButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button className="floating-help-btn" onClick={() => setOpen(true)}>
        <img
          src={iconimage}
          alt="help"
          style={{
            width: "50px",
            height: "50px",
            objectFit: "contain",
          }}
        />
      </button>

      {open && (
        <div className="help-modal-overlay">
          <div className="help-modal">
            <div className="modal-header">
              <h3>📘 Software Guidance</h3>
              <button className="audit-close" onClick={() => setOpen(false)}>
                <FiX size={22} />
              </button>
            </div>

            <div className="file-list">
              {files.map((file, index) => (
                <a
                  key={index}
                  className="file-item"
                  href={file.url}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {file.type === "video" ? (
                    <FiHelpCircle size={20} />
                  ) : (
                    <FiFileText size={20} />
                  )}

                  {file.name}
                </a>
              ))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
