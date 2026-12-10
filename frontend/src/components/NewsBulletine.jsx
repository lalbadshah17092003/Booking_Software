import React, { useState, useEffect } from "react";
import axios from "axios";
import "./NewsBulletine.css";

const API_URL = "https://apodashboard:5050/api/news";

export default function NewsBulletin() {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [message, setMessage] = useState("");
  const [newsList, setNewsList] = useState([]);
  const [modalImage, setModalImage] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);

  const fetchNews = async () => {
    try {
      const response = await axios.get(API_URL);
      setNewsList(response.data);
    } catch {
      setMessage("Failed to fetch news.");
    }
  };

  useEffect(() => {
    fetchNews();
  }, []);

  const handleFileChange = (e) => {
    const selectedFiles = Array.from(e.target.files);
    setFiles(selectedFiles);

    // Create previews for images only
    const imagePreviews = selectedFiles
      .filter((file) => file.type.startsWith("image/"))
      .map((file) => ({
        type: "image",
        url: URL.createObjectURL(file),
        name: file.name,
      }));

    // Create preview objects for other files
    const otherFiles = selectedFiles
      .filter((file) => !file.type.startsWith("image/"))
      .map((file) => ({
        type: "file",
        name: file.name,
        size: (file.size / 1024).toFixed(2) + " KB",
        icon: getFileIcon(file.type),
      }));

    setPreviews([...imagePreviews, ...otherFiles]);
  };

  const getFileIcon = (mimeType) => {
    if (mimeType === "application/pdf") return "📄";
    if (mimeType.includes("word") || mimeType.includes("document")) return "📝";
    if (mimeType.includes("excel") || mimeType.includes("spreadsheet")) return "📊";
    return "📎";
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const formData = new FormData();
      formData.append("title", title);
      formData.append("content", content);
      files.forEach((file) => formData.append("files", file));

      await axios.post(API_URL, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setMessage("✅ News added successfully!");
      setTitle("");
      setContent("");
      setFiles([]);
      setPreviews([]);
      fetchNews();
    } catch (error) {
      console.error(error);
      setMessage("❌ Failed to add news.");
    }
  };

  const handleFileDownload = (filePath, originalName) => {
    // Create a temporary link to download the file
    const link = document.createElement("a");
    link.href = `https://apodashboard:5050${filePath}`;
    link.download = originalName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleFileView = (file) => {
    if (file.fileType === "image") {
      setModalImage(`https://apodashboard:5050${file.path}`);
    } else if (file.fileType === "pdf") {
      // Open PDF in new tab
      window.open(`https://apodashboard:5050${file.path}`, "_blank");
    } else {
      // For Word/Excel files, trigger download
      handleFileDownload(file.path, file.originalName);
    }
  };

  return (
    <div className="news-container">
      <h2 className="news-title">📰 News Bulletin</h2>

      {/* Add News Form */}
      <form
        onSubmit={handleSubmit}
        encType="multipart/form-data"
        className="news-form"
      >
        <input
          type="text"
          placeholder="News Title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
        />
        <textarea
          placeholder="Write news content..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
          required
          rows={4}
        />
        <div className="file-upload-section">
          <label className="file-upload-label">
            📎 Upload Files (Images, PDF, Word, Excel)
            <input
              type="file"
              accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
              multiple
              onChange={handleFileChange}
              style={{ display: "none" }}
            />
          </label>
          <p className="file-hint">Max 10MB per file. Multiple files allowed.</p>
        </div>

        {previews.length > 0 && (
          <div className="preview-section">
            <h4>Selected Files:</h4>
            <div className="preview-grid">
              {previews.map((preview, idx) => (
                <div key={idx} className="preview-item">
                  {preview.type === "image" ? (
                    <div className="image-preview">
                      <img src={preview.url} alt="Preview" className="preview-img" />
                      <span className="file-name">{preview.name}</span>
                    </div>
                  ) : (
                    <div className="file-preview">
                      <div className="file-icon">{preview.icon}</div>
                      <div className="file-info">
                        <div className="file-name">{preview.name}</div>
                        <div className="file-size">{preview.size}</div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
        <button type="submit" className="btn-primary">
          Publish News
        </button>
      </form>

      {message && <p className="status-msg">{message}</p>}

      <h2 className="section-header">🗞️ Latest Updates</h2>

      <ul className="news-list">
        {newsList.map((news) => (
          <li key={news._id} className="news-card">
            <div className="news-header">
              <h3>{news.title}</h3>
              <span>{new Date(news.createdAt).toLocaleString()}</span>
            </div>
            <p className="news-content">{news.content}</p>

            {news.files?.length > 0 && (
              <div className="news-files-section">
                <h4>Attachments:</h4>
                <div className="files-grid">
                  {news.files.map((file, idx) => (
                    <div
                      key={idx}
                      className={`file-item ${file.fileType}`}
                      onClick={() => handleFileView(file)}
                    >
                      {file.fileType === "image" ? (
                        <>
                          <img
                            src={`https://apodashboard:5050${file.path}`}
                            alt={`News ${idx + 1}`}
                            className="file-thumbnail"
                          />
                          <div className="file-overlay">
                            <span className="file-name">{file.originalName}</span>
                          </div>
                        </>
                      ) : (
                        <div className="document-file">
                          <div className="file-icon-large">
                            {getFileIconByType(file.fileType)}
                          </div>
                          <div className="file-details">
                            <span className="file-name">{file.originalName}</span>
                            <span className="file-size">
                              {(file.size / 1024).toFixed(2)} KB
                            </span>
                            <span className="download-hint">Click to {file.fileType === "pdf" ? "view" : "download"}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>


      {modalImage && (
        <div className="modal-overlay" onClick={() => setModalImage(null)}>
          <img src={modalImage} alt="Full view" className="modal-image" />
        </div>
      )}
    </div>
  );
}

// Helper function to get file icon by type
const getFileIconByType = (fileType) => {
  switch (fileType) {
    case "pdf":
      return "📄";
    case "doc":
      return "📝";
    case "xls":
      return "📊";
    default:
      return "📎";
  }
};