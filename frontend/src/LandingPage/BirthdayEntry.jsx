import React, { useState } from "react";
import axios from "axios";

const API_URL = "https://apodashboard:5050/api/birthdays";

export default function BirthdayManager() {
  const [form, setForm] = useState({
    name: "",
    employeeId: "",
    department: "",
    birthday: "",
  });
  const [file, setFile] = useState(null);
  const [message, setMessage] = useState("");

  // Handle text form changes
  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // Manual form submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post(API_URL, form);
      setMessage("✅ Birthday added!");
      setForm({ name: "", employeeId: "", department: "", birthday: "" });
    } catch {
      setMessage("❌ Failed to add birthday.");
    }
  };

  // Excel upload changes
  const handleFileChange = (e) => setFile(e.target.files[0]);

  // Upload Excel submit
  const handleUpload = async (e) => {
    e.preventDefault();
    if (!file) {
      setMessage("⚠️ Please select an Excel file first.");
      return;
    }

    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await axios.post(`${API_URL}/upload`, formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setMessage(`✅ ${res.data.message} (${res.data.count} records added)`);
      setFile(null);
    } catch {
      setMessage("❌ Excel upload failed.");
    }
  };

  return (
    <div style={{ maxWidth: 500, margin: "40px auto", padding: 24, background: "#f8f9fb", borderRadius: 10 }}>
      <h2 style={{ marginBottom: 20 }}>Birthday Manager</h2>

      {/* Manual Entry */}
      <div style={{ marginBottom: 30 }}>
        <h3>➕ Add Single Birthday</h3>
        <form onSubmit={handleSubmit}>
          <input name="name" placeholder="Name" value={form.name} onChange={handleChange} required /><br />
          <input name="employeeId" placeholder="Employee ID" value={form.employeeId} onChange={handleChange} required /><br />
          <input name="department" placeholder="Department" value={form.department} onChange={handleChange} required /><br />
          <input name="birthday" type="date" value={form.birthday} onChange={handleChange} required /><br />
          <button type="submit" style={{ marginTop: 10 }}>Add Birthday</button>
        </form>
      </div>

      {/* Excel Upload */}
      <div>
        <h3>📂 Upload Excel (Bulk)</h3>
        <form onSubmit={handleUpload}>
          <input type="file" accept=".xlsx, .xls" onChange={handleFileChange} />
          <br />
          <button type="submit" style={{ marginTop: 10 }}>Upload</button>
        </form>
      </div>

      {/* Status Message */}
      {message && (
        <div style={{ marginTop: 20, fontWeight: "bold" }}>
          {message}
        </div>
      )}
    </div>
  );
}
