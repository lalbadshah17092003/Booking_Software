// src/helpers/pdfHelpers.js
import jsPDF from "jspdf";
import "jspdf-autotable";
import logo from "./../../../styles/110.jpg"; // adjust path if needed

const FONT = "helvetica";
const COLOR_PRIMARY = [89, 178, 198];
const COLOR_PRIMARY1 = [255, 255, 255];
const COLOR_ACCENT = [230, 240, 255];
const COLOR_TEXT = [20, 20, 20];
const MARGIN_LEFT = 20;
const MARGIN_RIGHT = 20;
const PAGE_WIDTH = 220;
const PAGE_HEIGHT = 297;
const COMPANY_LOGO = logo;

// Utility functions
const formatValue = (val) => {
  if (typeof val === "boolean") return val ? "✔ Yes" : "✖ No";
  if (val == null || val === "") return "—";
  return String(val);
};

const formatFolder = (f) =>
  `${f.name || "Unnamed"} (Read ${f.read ? "✔" : "✖"}, Write ${f.write ? "✔" : "✖"})`;

const labelMap = {
  windowId: "Windows Access",
  internetId: "Internet Access",
  emailId: "Email Access",
  internalAccess: "Internal Domain Access",
  otherDomainAccess: "Outside Mail Access",
  folders: "Folder Access",
  laptop: "Laptop",
  desktop: "Desktop",
  printer: "Printer",
  monitor: "Monitor",
  storage: "Storage",
  other: "Other Asset",
  remarks: "Remarks",
};

// HEADER
const drawHeader = (doc, title) => {
  doc.setFillColor(...COLOR_PRIMARY1);
  doc.rect(10, 0, PAGE_WIDTH, 35, "F");
  try {
    doc.addImage(COMPANY_LOGO, "PNG", 10, 5, 39, 20);
  } catch {}
  doc.setFont(FONT, "bold");
  doc.setFontSize(13);
  doc.setTextColor(0, 0, 0);
  doc.text("APOTHECON PHARMACEUTICALS PVT. LIMITED", PAGE_WIDTH / 2, 16, {
    align: "center",
  });
  doc.setFont(FONT, "normal");
  doc.setFontSize(9);
  doc.text(
    "Padra-Jambusar Highway, P.O. Dabhasa-391 440, Vadodara, Gujarat, India",
    PAGE_WIDTH / 2,
    22,
    { align: "center" }
  );

  doc.setFillColor(...COLOR_ACCENT);
  doc.roundedRect(40, 28, 130, 12, 3, 3, "F");
  doc.setTextColor(...COLOR_PRIMARY);
  doc.setFont(FONT, "bold");
  doc.setFontSize(11);
  doc.text(title, PAGE_WIDTH / 2, 36, { align: "center" });
  doc.setTextColor(...COLOR_TEXT);
};

// FOOTER
const drawFooter = (doc, pageNumber, totalPages) => {
  const footerY = PAGE_HEIGHT - 10;
  doc.setFontSize(8);
  doc.setTextColor(100);
  doc.text("REFERENCE POLICY: APO/IT/001", MARGIN_LEFT, footerY);
  doc.text(`Page ${pageNumber} of ${totalPages}`, PAGE_WIDTH / 2, footerY, {
    align: "center",
  });
  doc.text(
    `Generated on: ${new Date().toLocaleString()}`,
    PAGE_WIDTH - MARGIN_RIGHT,
    footerY,
    { align: "right" }
  );
};

// Employee Info Table
const drawEmployeeInfo = (doc, req, startY) => {
  const infoSets = [
    [
      ["First Name", "Middle Name", "Last Name"],
      [req.firstName, req.middleName || req.secondName, req.lastName],
    ],
    [
      ["Department", "Designation", "Employee ID"],
      [req.department, req.designation, req.employeeId],
    ],
  ];

  infoSets.forEach((set, i) => {
    doc.autoTable({
      startY: i === 0 ? startY : doc.lastAutoTable.finalY + 3,
      head: [set[0]],
      body: [set[1].map((v) => v || "-")],
      styles: { font: FONT, fontSize: 9, halign: "center" },
      theme: "grid",
      headStyles: { fillColor: COLOR_PRIMARY, textColor: 255 },
      margin: { left: MARGIN_LEFT, right: MARGIN_RIGHT },
    });
  });

  return doc.lastAutoTable.finalY + 10;
};

// Audit Trail Table
const drawAuditTrail = (doc, startY, logs = []) => {
  if (!logs?.length) return startY;
  doc.setFont(FONT, "bold");
  doc.setTextColor(...COLOR_PRIMARY);
  doc.text("Audit Trail", MARGIN_LEFT, startY);
  doc.setTextColor(0, 0, 0);

  const body = logs.map((l) => [
    l.approverName || "-",
    l.action || "-",
    l.createdAt ? new Date(l.createdAt).toLocaleString() : "-",
  ]);

  doc.autoTable({
    startY: startY + 4,
    head: [["Name", "Action", "Date"]],
    body,
    styles: { font: FONT, fontSize: 8, cellWidth: "wrap" },
    columnStyles: { 5: { cellWidth: 70 } },
    theme: "grid",
    margin: { left: MARGIN_LEFT, right: MARGIN_RIGHT },
  });

  return doc.lastAutoTable.finalY + 10;
};

// Generate PDF
export const generatePDF = (req, logs = [], type = "access") => {
  const doc = new jsPDF();

  if (type === "access") {
    // Annexure I
    drawHeader(doc, "Annexure - I (Windows ID, Email ID and Internet Access)");
    let y = 52;
    y = drawEmployeeInfo(doc, req, y);
    // TODO: Add request details like Windows ID / Email ID / Folders if needed
    doc.addPage();
    drawHeader(doc, "Annexure - Audit Trail");
    drawAuditTrail(doc, 60, logs);
  } else {
    // Annexure II
    drawHeader(doc, "Annexure - II (Asset Request)");
    let y = 50;
    y = drawEmployeeInfo(doc, req, y);
    doc.addPage();
    drawHeader(doc, "Annexure - Audit Trail");
    drawAuditTrail(doc, 60, logs);
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    drawFooter(doc, i, totalPages);
  }

  doc.save(`${type === "asset" ? "AssetRequest" : "AccessRequest"}_${
    req.employeeId || req._id
  }.pdf`);
};
