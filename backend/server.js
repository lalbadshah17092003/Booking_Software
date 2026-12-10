require("dotenv").config();

// Validate required environment variables
const requiredEnvVars = [
  "JWT_SECRET",
  "TENANT_ID",
  "CLIENT_ID",
  "CLIENT_SECRET",
];
const missingEnvVars = requiredEnvVars.filter(
  (varName) => !process.env[varName]
);

if (missingEnvVars.length > 0) {
  console.error(
    "❌ Missing required environment variables:",
    missingEnvVars.join(", ")
  );
  console.error("Please create a .env file with the following variables:");
  process.exit(1);
}

const express = require("express");
const mongoose = require("mongoose");
const nodemailer = require("nodemailer");
const cors = require("cors");
const bodyParser = require("body-parser");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { check, validationResult } = require("express-validator");
const jwt = require("jsonwebtoken");
const axios = require("axios");
const app = express();
const path = require("path");
const cron = require("node-cron");
const https = require("https");
const fs = require("fs");
const { ConfidentialClientApplication } = require("@azure/msal-node");
const multer = require("multer");
const xlsx = require("xlsx");


app.use(express.json());
app.use(cors());
app.use(bodyParser.json());

// === SSL CERT ===
const sslDir = path.join(__dirname, "ssl");
const keyFile = path.join(sslDir, "server.key");
const certFile = path.join(sslDir, "server.cert");

// Create SSL directory if it doesn't exist
if (!fs.existsSync(sslDir)) {
  fs.mkdirSync(sslDir, { recursive: true });
  console.log("✅ Created ssl directory");
}

// Function to generate SSL certificates
const generateSSLCertificates = () => {
  const { execSync } = require("child_process");

  try {
    console.log("🔐 Generating SSL certificates for development...");

    // Get local IP address for certificate
    const os = require("os");
    const networkInterfaces = os.networkInterfaces();
    let localIP = "localhost";

    // Find the first non-internal IPv4 address
    for (const name of Object.keys(networkInterfaces)) {
      for (const interface of networkInterfaces[name]) {
        if (interface.family === "IPv4" && !interface.internal) {
          localIP = interface.address;
          break;
        }
      }
      if (localIP !== "localhost") break;
    }

    console.log(`📍 Detected IP address: ${localIP}`);

    // Generate self-signed certificate with multiple CNs
    const command = `openssl req -x509 -newkey rsa:4096 -keyout "${keyFile}" -out "${certFile}" -days 365 -nodes -subj "/C=US/ST=State/L=City/O=Organization/CN=${localIP}" -addext "subjectAltName=DNS:localhost,DNS:${localIP},IP:127.0.0.1,IP:${localIP}"`;

    console.log("🔧 Running openssl command...");
    execSync(command, { stdio: "inherit" });

    console.log("✅ SSL certificates generated successfully!");
    return true;
  } catch (error) {
    console.error("❌ Failed to generate SSL certificates:", error.message);
    return false;
  }
};

// Check if certificates exist, generate if they don't
if (!fs.existsSync(keyFile) || !fs.existsSync(certFile)) {
  console.log(
    "SSL key or cert not found. Attempting to generate certificates..."
  );
  const success = generateSSLCertificates();
  if (!success) {
    console.error(
      "Failed to generate SSL certificates. Please generate them manually."
    );
    process.exit(1);
  }
}


const legacyNewsStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, "uploads/news/");
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    let ext = path.extname(file.originalname);

    // If extension missing or invalid → force JPG
    if (!ext || ext.trim() === "") {
      ext = ".jpg";
    }

    cb(null, uniqueSuffix + ext.toLowerCase());
  },
});

const legacyNewsUpload = multer({ storage: legacyNewsStorage });
// ==========================================
// MULTER CONFIGURATION
// ==========================================
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    let uploadPath = path.join(__dirname, 'uploads');

    // Determine upload directory based on route
    if (req.path.includes('announcements')) {
      uploadPath = path.join(uploadPath, 'announcements');
    } else if (req.path.includes('new-joiners')) {
      uploadPath = path.join(uploadPath, 'joiners');
    } else if (req.path.includes('events')) {
      uploadPath = path.join(uploadPath, 'events');
    } else if (req.path.includes('news')) {
      uploadPath = path.join(uploadPath, 'news');
    } else {
      uploadPath = path.join(uploadPath, 'general');
    }

    // Create directory if not exists
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }

    cb(null, uploadPath);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, file.fieldname + '-' + uniqueSuffix + ext);
  }
});


const upload = multer({ storage });

const DB_PATH = path.join(__dirname, 'data');

// Create data directory if not exists
if (!fs.existsSync(DB_PATH)) {
  fs.mkdirSync(DB_PATH, { recursive: true });
}

// Initialize JSON database files if they don't exist
const initializeDB = (filename) => {
  const filePath = path.join(DB_PATH, filename);
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, '[]', 'utf8');
    console.log(`Created ${filename}`);
  }
};
// Database helper functions
const readDB = (filename) => {
  try {
    const filePath = path.join(DB_PATH, filename);
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error(`Error reading ${filename}:`, error);
    return [];
  }
};

const writeDB = (filename, data) => {
  try {
    const filePath = path.join(DB_PATH, filename);
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (error) {
    console.error(`Error writing ${filename}:`, error);
    return false;
  }
};

// Generate unique ID
const generateId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substr(2);
};

// === MSAL CONFIG ===
const msalConfig = {
  auth: {
    clientId: process.env.CLIENT_ID,
    authority: `https://login.microsoftonline.com/${process.env.TENANT_ID}`,
    clientSecret: process.env.CLIENT_SECRET,
  },
};
const cca = new ConfidentialClientApplication(msalConfig);

// === MODELS ===
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(403).json({ message: "Token missing or invalid format" });
  }

  const token = authHeader.slice(7); // Remove "Bearer "

  jwt.verify(token, process.env.JWT_SECRET, async (err, decoded) => {
    if (err) {
      console.error("JWT verification failed:", err.message);
      return res.status(403).json({ message: "Invalid or expired token" });
    }

    if (!decoded.employeeId) {
      return res
        .status(403)
        .json({ message: "Invalid token payload: missing employeeId" });
    }

    const tokenRoles =
      decoded.userRoles ?? decoded.roles ?? decoded.userRole ?? decoded.role;

    if (tokenRoles !== undefined) {
      decoded.userRoles = tokenRoles; // normalize for all routes
      decoded.roles = decoded.roles ?? tokenRoles; // optional alias
    }

    try {
      const staffUser = await Staff.findOne({
        employeeId: decoded.employeeId,
      }).select("isActive");
      if (staffUser && staffUser.isActive !== true) {
        return res.status(403).json({ message: "Account is deactivated" });
      }

      req.user = decoded;
      next();
    } catch (lookupError) {
      console.error("Failed to verify staff account status:", lookupError);
      return res.status(500).json({ message: "Failed to verify account status" });
    }
  });
};

// === DB CONNECT ===
mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB connected"))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });

/////////////////////////////////////////////////////////////////////////////////////////////// Define Employee schema
const employeeSchema = new mongoose.Schema({
  name: { type: String, required: true },
  employeeId: { type: String, required: true, unique: true, trim: true },
  password: { type: String, required: true },
  userRole: {
    type: String,
    required: true,
    enum: ["Admin", "Hr", "User"],
    default: "User",
  }, // Enum for user roles
  createdBy: { type: String, required: true },
  requiresPasswordReset: { type: Boolean, default: true },
  activeToken: { type: String, default: null }, // ✅ add this
});

// Create Employee model
const Employee = mongoose.model("Employee", employeeSchema);

// Register employee (POST)
app.post("/api/register", async (req, res) => {
  const { name, employeeId, password, confirmPassword, userRole, createdBy } =
    req.body;

  if (
    !name ||
    !employeeId ||
    !password ||
    !confirmPassword ||
    !userRole ||
    !createdBy
  ) {
    return res.status(400).json({ error: "All fields are required" });
  }

  if (password !== confirmPassword) {
    return res.status(400).json({ error: "Passwords do not match" });
  }

  // Check if employeeId exists
  const existingEmployee = await Employee.findOne({ employeeId });
  if (existingEmployee) {
    return res.status(400).json({ error: "Employee ID already exists" });
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const newEmployee = new Employee({
    name,
    employeeId,
    password: hashedPassword,
    userRole,
    createdBy,
    requiresPasswordReset: true,
  });
  await newEmployee.save();

  res.status(201).json({ message: "Employee registered successfully" });
});

// Login route (POST)
app.post("/api/login", async (req, res) => {
  const { employeeId, password } = req.body;

  if (!employeeId || !password) {
    return res
      .status(400)
      .json({ error: "Employee ID and password are required" });
  }

  const employee = await Employee.findOne({ employeeId });
  if (!employee) {
    return res.status(400).json({ error: "Invalid Employee ID or password" });
  }

  const isMatch = await bcrypt.compare(password, employee.password);
  if (!isMatch) {
    return res.status(400).json({ error: "Invalid Employee ID or password" });
  }

  // Check for existing active session
  if (employee.activeToken) {
    try {
      jwt.verify(employee.activeToken, process.env.JWT_SECRET);
      // If token is still valid, deny login
      return res
        .status(409)
        .json({ error: "This account is already logged in elsewhere." });
    } catch (err) {
      // Token is invalid or expired, allow login
    }
  }

  const token = jwt.sign(
    {
      id: employee._id,
      employeeId: employee.employeeId,
      role: employee.userRole,
    },
    process.env.JWT_SECRET,
    { expiresIn: "2h" }
  );

  // Store token in DB
  employee.activeToken = token;
  await employee.save();

  res.json({
    message: "Login successful",
    token,
    role: employee.userRole,
    requiresPasswordReset: employee.requiresPasswordReset,
    employeeId: employee.employeeId,
  });

  console.log(`Login successful by ${employee.name} - ${employee.employeeId}`);
});

//logout  API
app.post("/logout", async (req, res) => {
  const { employeeId } = req.body;
  try {
    const employee = await Employee.findOne({ employeeId });
    if (!employee) {
      return res.status(404).json({ error: "Employee not found" });
    }

    employee.activeToken = null;
    await employee.save();

    res.status(200).json({ message: "Logout successful" });
    console.log(
      `Logout successful by ${employee.name} - ${employee.employeeId}`
    );
  } catch (err) {
    console.error("Logout error:", err);
    res.status(500).json({ error: "Logout failed" });
  }
});

//automatically clean up token after 10 min
cron.schedule("*/3 * * * *", async () => {
  const employees = await Employee.find({ activeToken: { $ne: null } });
  for (const emp of employees) {
    try {
      jwt.verify(emp.activeToken, process.env.JWT_SECRET);
      // Token is valid, no action needed
    } catch (err) {
      // Token expired — clear from DB
      emp.activeToken = null;
      await emp.save();
      console.log(`Expired token cleared for: ${emp.employeeId}`);
    }
  }
});

cron.schedule("*/3 * * * *", async () => {
  try {
    // Find all employees who have an active token
    const employees = await Employee.find({ activeToken: { $ne: null } });

    if (employees.length === 0) {
      console.log("No active tokens to clear");
      return;
    }

    // Loop through each employee and clear the activeToken
    for (const employee of employees) {
      employee.activeToken = null;
      await employee.save();
      console.log(`Cleared active token for employee: ${employee.employeeId}`);
    }

    console.log("All active tokens cleared");
  } catch (err) {
    console.error("Error clearing tokens:", err);
  }
});

app.put("/api/employees/:employeeId/update-password", async (req, res) => {
  const { employeeId } = req.params;
  const { newPassword } = req.body;

  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({
      error: "Password must be at least 6 characters long.",
    });
  }

  try {
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // 🔥 Update password, disable reset requirement, and clear any active token
    const updatedEmployee = await Employee.findOneAndUpdate(
      { employeeId },
      {
        $set: {
          password: hashedPassword,
          requiresPasswordReset: false,
          activeToken: null, // ✅ Clears token immediately on password change
        },
      },
      { new: true }
    );

    if (!updatedEmployee) {
      return res.status(404).json({ error: "Employee not found." });
    }

    console.log(`✅ Password changed and token cleared for ${employeeId}`);

    res.status(200).json({
      message: "Password updated successfully. Please log in again.",
      employee: updatedEmployee,
    });
  } catch (err) {
    console.error("Password update error:", err);
    res.status(500).json({ error: "Internal server error." });
  }
});

// Update employee details (PUT)
app.put("/api/employees/:id", async (req, res) => {
  const { name, employeeId, userRole } = req.body;

  if (!name || !employeeId || !userRole) {
    return res
      .status(400)
      .json({ error: "Name, Employee ID, and User Role are required." });
  }

  try {
    const updatedEmployee = await Employee.findByIdAndUpdate(
      req.params.id,
      { name, employeeId, userRole },
      { new: true }
    );

    if (!updatedEmployee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    res.status(200).json(updatedEmployee);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to update employee details." });
  }
});

// Delete employee (DELETE)
app.delete("/api/employees/:id", async (req, res) => {
  try {
    const deletedEmployee = await Employee.findByIdAndDelete(req.params.id);

    if (!deletedEmployee) {
      return res.status(404).json({ message: "Employee not found." });
    }

    res.status(200).json({ message: "Employee deleted successfully" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to delete employee." });
  }
});

// Get all employees (GET)
app.get("/api/employees", async (req, res) => {
  try {
    const employees = await Employee.find();
    res.status(200).json(employees);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch employees" });
  }
});

// Change Password - Admin can change any employee's password
app.put(
  "/api/employees/:id/change-password",
  authenticateToken,
  async (req, res) => {
    const { id } = req.params;
    const { newPassword, confirmPassword } = req.body;

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match." });
    }

    try {
      if (req.user.role !== "Admin") {
        return res.status(403).json({ message: "Unauthorized. Admins only." });
      }

      const employee = await Employee.findById(id);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found." });
      }

      const hashedPassword = await bcrypt.hash(newPassword, 6);
      employee.password = hashedPassword;
      await employee.save();

      res.status(200).json({ message: "Password updated successfully." });
    } catch (err) {
      res.status(500).json({ message: "Failed to change password." });
    }
  }
);
///////////////////////////////////////////////////////////////////////////////////////////// Booking schema and model
const bookingSchema = new mongoose.Schema({
  empName: { type: String, required: true },
  employeeId: { type: String, required: true },
  email: { type: String, required: true, match: /^\S+@\S+\.\S+$/ }, // Email format validation
  date: { type: String, required: true },
  startTime: { type: String, required: true },
  endTime: { type: String, required: true },
  room: { type: String, required: true },
  cc: { type: [String], default: [] },
  status: {
    type: String,
    default: "pending",
    enum: [
      "pending",
      "approved",
      "declined",
      "closed",
      "ongoing",
      "cancelled",
      "completed",
    ],
  },
  ma: { type: String, required: true },
  subject: { type: String, default: null }, // For Teams meeting subject
  bookedBy: { type: String, required: true },
  approvedBy: { type: String, default: null },
  declinedBy: { type: String, default: null },
  remark: { type: String, required: false },
  submittedAt: {
    type: Date,
    default: Date.now, // Automatically set if not provided
  },
  approvedAt: Date,
  declinedAt: Date,
  editedAt: Date,
  closedAt: Date,
  completedAt: Date,
  cancelledAt: Date,
  createdAt: { type: Date, default: Date.now },
  recurrenceType: {
    type: String,
    enum: ["none", "daily", "weekly", "monthly"],
    default: "none",
  },
  recurrenceDayOfWeek: {
    type: String, // e.g., "monday", "friday"
    default: null,
  },
  recurrenceEndDate: {
    type: Date, // until when to repeat
    default: null,
  },
  parentBookingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Booking",
    default: null,
  },
  outlookEventId: { type: String, default: null },

  meetingType: {
    type: String,
    enum: ["In-Person", "Microsoft Teams"],
  },
  meetingLink: { type: String, default: null }, // For storing Teams meeting links
});

const Booking = mongoose.model("Booking", bookingSchema);
// ======================================================
// 📅 Create Booking (with Recurrence + Reception Email)
// ======================================================
app.post(
  "/api/booking",
  [
    check("empName").notEmpty().withMessage("Employee Name is required."),
    check("employeeId").notEmpty().withMessage("Employee Id is required."),
    check("date").isDate().withMessage("Valid date is required."),
    check("startTime").notEmpty().withMessage("Start Time is required."),
    check("endTime").notEmpty().withMessage("End Time is required."),
    check("email").isEmail().withMessage("Valid email is required."),
    check("room").notEmpty().withMessage("Room is required."),
    check("ma").notEmpty().withMessage("Agenda is required."),
    check("meetingType").notEmpty().withMessage("Meeting Type is required."),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty())
      return res.status(400).json({ errors: errors.array() });

    try {
      const {
        empName,
        employeeId,
        date,
        startTime,
        endTime,
        email,
        cc,
        room,
        ma,
        bookedBy,
        remark,
        meetingType,
        recurrenceType = "none", // none | daily | weekly | monthly
        recurrenceEndDate, // optional end date
      } = req.body;

      const ccList = cc ? cc.split(",").map((x) => x.trim()) : [];
      const receptionEmail = "reception@apotheconpharma.com"; // <-- Add your reception email address here

      // ======================================================
      // 🌀 Recurring Booking Creation
      // ======================================================
      if (recurrenceType !== "none" && recurrenceEndDate) {
        const startDate = new Date(date);
        const endDate = new Date(recurrenceEndDate);
        const createdBookings = [];
        let currentDate = new Date(startDate);
        let parentBookingId = null;

        while (currentDate <= endDate) {
          const currentDateStr = currentDate.toISOString().split("T")[0];

          // Conflict check
          const conflict = await Booking.findOne({
            room,
            date: currentDateStr,
            status: { $in: ["approved", "ongoing"] },
            $or: [{ startTime: { $lt: endTime }, endTime: { $gt: startTime } }],
          });
          if (conflict) {
            return res.status(400).json({
              error: `Room ${room} is already booked on ${currentDateStr} (${startTime}–${endTime})`,
            });
          }

          const newBooking = new Booking({
            empName,
            employeeId,
            date: currentDateStr,
            startTime,
            endTime,
            email,
            cc: ccList,
            room,
            ma,
            bookedBy,
            remark: remark || "",
            meetingType,
            recurrenceType,
            recurrenceEndDate,
            parentBookingId,
            submittedAt: new Date(),
            status: "pending",
          });

          await newBooking.save();

          if (!parentBookingId) {
            parentBookingId = newBooking._id;
            await Booking.findByIdAndUpdate(parentBookingId, {
              parentBookingId,
            });
          }

          createdBookings.push(newBooking);

          // Increment based on recurrence
          if (recurrenceType === "daily")
            currentDate.setDate(currentDate.getDate() + 1);
          else if (recurrenceType === "weekly")
            currentDate.setDate(currentDate.getDate() + 7);
          else if (recurrenceType === "monthly")
            currentDate.setMonth(currentDate.getMonth() + 1);
          else break;
        }

        // ======================================================
        // ✉️ Send Reception Email for the FIRST Booking Only
        // ======================================================
        const firstBooking = createdBookings[0];
        const mailOptions = {
          from: process.env.EMAIL_USER,
          to: receptionEmail,
          subject: `📢 New Recurring Booking Request (${recurrenceType}) for ${firstBooking.room} starting ${firstBooking.date}`,
          html: `
          <html>
            <body style="background: #f4f7fa; font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0;">
              <div style="max-width: 520px; margin: 32px auto; background: #fff; border-radius: 18px; box-shadow: 0 8px 32px rgba(102,126,234,0.13); overflow: hidden;">
                <div style="background: linear-gradient(135deg, #667eea 0%, #7f53ac 100%); color: #000000ff; padding: 28px 0 18px 0; text-align: center;">
                  <h2 style="margin: 0; font-size: 1.5rem; font-weight: 700; letter-spacing: 1px;">
                    Recurring Meeting Room Booking Notification
                  </h2>
                </div>
                <div style="padding: 28px 24px 18px 24px;">
                  <p style="font-size: 1.08rem; color: #000000ff; margin-bottom: 18px;"><strong>Dear Reception,</strong></p>
                  <p style="font-size: 1.05rem; color: #000000ff; margin-bottom: 18px;">A new recurring meeting room booking has been requested. Details of the first occurrence are below:</p>
                  <table style="width: 100%; border-collapse: collapse; font-size: 1.01rem; margin-bottom: 18px;">
                    <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Employee Name</td><td style="padding: 10px 8px;">${firstBooking.empName}</td></tr>
                    <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Employee ID</td><td style="padding: 10px 8px;">${firstBooking.employeeId}</td></tr>
                    <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Start Date</td><td style="padding: 10px 8px;">${firstBooking.date}</td></tr>
                    <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">End Recurrence</td><td style="padding: 10px 8px;">${recurrenceEndDate}</td></tr>
                    <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Time</td><td style="padding: 10px 8px;">${firstBooking.startTime} – ${firstBooking.endTime}</td></tr>
                    <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Room</td><td style="padding: 10px 8px;">${firstBooking.room}</td></tr>
                    <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Agenda</td><td style="padding: 10px 8px;">${firstBooking.ma}</td></tr>
                    <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Meeting Type</td><td style="padding: 10px 8px;">${firstBooking.meetingType}</td></tr>
                  </table>
                </div>
                <div style="background: #f8fafd; color: #888; font-size: 0.98rem; padding: 18px 24px; border-top: 1px solid #e0e7ff;">
                  <p style="margin: 0;">Best regards,<br>HR || ADMIN<br>Ext No. :- 9/447</p>
                </div>
              </div>
            </body>
          </html>`,
        };

        transporter.sendMail(mailOptions, (error, info) => {
          if (error) {
            console.error(`Error sending reception email:`, error);
          } else {
            console.log(`Reception notification sent:`, info.response);
          }
        });

        return res.status(201).json({
          message: `Recurring booking (${recurrenceType}) created successfully`,
          bookings: createdBookings,
        });
      }

      // ======================================================
      // 🗓️ Single Booking (Default)
      // ======================================================
      const conflictingBookings = await Booking.find({
        room,
        date,
        status: { $in: ["approved", "ongoing"] },
        $or: [{ startTime: { $lt: endTime }, endTime: { $gt: startTime } }],
      });

      if (conflictingBookings.length > 0) {
        return res
          .status(400)
          .json({ error: "The selected time slot is already booked." });
      }

      const newBooking = new Booking({
        empName,
        employeeId,
        date,
        startTime,
        endTime,
        email,
        cc: ccList,
        room,
        ma,
        bookedBy,
        meetingType,
        submittedAt: new Date(),
        remark: remark || "",
      });

      await newBooking.save();

      // ======================================================
      // ✉️ Send Reception Email (Original)
      // ======================================================
      const mailOptions = {
        from: process.env.EMAIL_USER,
        to: receptionEmail,
        subject: `📢 New Booking Request for ${newBooking.room} on ${newBooking.date}`,
        html: `<html>
    <body style="background: #f4f7fa; font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0;">
      <div style="max-width: 520px; margin: 32px auto; background: #fff; border-radius: 18px; box-shadow: 0 8px 32px rgba(102,126,234,0.13); overflow: hidden;">
        <div style="background: linear-gradient(135deg, #667eea 0%, #7f53ac 100%); color: #000000ff; padding: 28px 0 18px 0; text-align: center;">
          
          <h2 style="margin: 0; font-size: 1.5rem; font-weight: 700; letter-spacing: 1px;">Meeting Room Booking Notification</h2>
        </div>
        <div style="padding: 28px 24px 18px 24px;">
          <p style="font-size: 1.08rem; color: #000000ff; margin-bottom: 18px;"><strong>Dear Reception,</strong></p>
          <p style="font-size: 1.05rem; color: #000000ff; margin-bottom: 18px;">A new meeting room booking has been requested. Please find the details below:</p>
          <table style="width: 100%; border-collapse: collapse; font-size: 1.01rem; margin-bottom: 18px;">
            <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Employee Name</td><td style="padding: 10px 8px;">${newBooking.empName}</td></tr>
            <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Employee ID</td><td style="padding: 10px 8px;">${newBooking.employeeId}</td></tr>
            <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Date</td><td style="padding: 10px 8px;">${newBooking.date}</td></tr>
            <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Time</td><td style="padding: 10px 8px;">${newBooking.startTime} – ${newBooking.endTime}</td></tr>
            <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Room</td><td style="padding: 10px 8px;">${newBooking.room}</td></tr>
            <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Agenda</td><td style="padding: 10px 8px;">${newBooking.ma}</td></tr>
            <tr><td style="padding: 10px 8px; font-weight: bold; color: #667eea;">Meeting Type</td><td style="padding: 10px 8px;">${newBooking.meetingType}</td></tr>
          </table>
        </div>
        <div style="background: #f8fafd; color: #888; font-size: 0.98rem; padding: 18px 24px; border-top: 1px solid #e0e7ff;">
          <p style="margin: 0;">Best regards,<br>HR || ADMIN<br>Ext No. :- 9/447</p>
        </div>
      </div>
    </body>
  </html>
`,
      };

      transporter.sendMail(mailOptions, (error, info) => {
        if (error) {
          console.error(`Error sending reception email:`, error);
        } else {
          console.log(`Reception notification sent:`, info.response);
        }
      });

      res.status(201).json({
        message: "Booking request submitted successfully",
        status: "pending",
      });
    } catch (err) {
      console.error("Booking Error:", err);
      res.status(500).json({ error: "Failed to submit booking request" });
    }
  }
);

// ================================
// ✅ UPDATED APPROVAL ROUTE (Service Account Based)
// ================================
app.put("/api/booking/:id", authenticateToken, async (req, res) => {
  try {
    const {
      status,
      remark,
      approvedBy: clientApprovedBy,
      declinedBy: clientDeclinedBy,
    } = req.body;

    const approvedBy = req.user?.employeeId || clientApprovedBy;
    const declinedBy = req.user?.employeeId || clientDeclinedBy;

    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    // ────────────────────────────────────────────────
    // 🧩 APPROVAL LOGIC
    // ────────────────────────────────────────────────
    if (status === "approved") {
      // 1️⃣ Check time conflicts
      const conflicts = await Booking.find({
        _id: { $ne: booking._id },
        room: booking.room,
        date: booking.date,
        status: { $in: ["approved", "ongoing"] },
        $or: [
          {
            startTime: { $lt: booking.endTime },
            endTime: { $gt: booking.startTime },
          },
        ],
      });

      if (conflicts.length > 0)
        return res
          .status(400)
          .json({ message: "Conflicting bookings detected" });

      booking.approvedBy = approvedBy;
      booking.approvedAt = new Date();
      booking.status = "approved";

      // 2️⃣ Prepare times
      const startDateTime = new Date(`${booking.date}T${booking.startTime}:00`);
      const endDateTime = new Date(`${booking.date}T${booking.endTime}:00`);
      const start = startDateTime.toISOString().split(".")[0] + "Z";
      const end = endDateTime.toISOString().split(".")[0] + "Z";

      // 3️⃣ Build attendees (Requester + CCs)
      const attendees = [
        {
          emailAddress: { address: booking.email, name: booking.empName },
          type: "required",
        },
        ...(booking.cc || []).map((email) => ({
          emailAddress: { address: email, name: email.split("@")[0] },
          type: "optional",
        })),
      ];

      // 4️⃣ Prepare event payload
      const payload = {
        subject: booking.subject || booking.ma || `Meeting - ${booking.room}`,
        start: { dateTime: start, timeZone: "UTC" },
        end: { dateTime: end, timeZone: "UTC" },
        attendees,
      };

      if (booking.meetingType === "Microsoft Teams") {
        payload.isOnlineMeeting = true;
        payload.onlineMeetingProvider = "teamsForBusiness";
      } else {
        payload.body = {
          contentType: "HTML",
          content: booking.ma || `Offline meeting in ${booking.room}`,
        };
        payload.location = { displayName: booking.room };
      }

      // ────────────────────────────────────────────────
      // 🧠 Create meeting using Service Account
      // ────────────────────────────────────────────────
      try {
        const result = await cca.acquireTokenByClientCredential({
          scopes: ["https://graph.microsoft.com/.default"],
        });
        const serviceToken = result.accessToken;
        const calendarUser = process.env.TEAMS_SERVICE_ACCOUNT_EMAIL;

        const msResponse = await axios.post(
          `https://graph.microsoft.com/v1.0/users/${calendarUser}/events`,
          payload,
          {
            headers: {
              Authorization: `Bearer ${serviceToken}`,
              "Content-Type": "application/json",
            },
            timeout: 15000,
          }
        );

        if (booking.meetingType === "Microsoft Teams") {
          booking.meetingLink =
            msResponse.data.onlineMeeting?.joinUrl || msResponse.data.webLink;
          logIST(`✅ Teams meeting created: ${booking.meetingLink}`);
        } else {
          booking.outlookEventId = msResponse.data.id;
          logIST(`✅ Outlook event created (ID: ${booking.outlookEventId})`);
        }
      } catch (graphErr) {
        console.error(
          "❌ Graph API error:",
          graphErr.response?.data || graphErr
        );
        logIST(`❌ Microsoft Graph API error: ${graphErr.message}`);
      }

      // ────────────────────────────────────────────────
      // 📧 Send notification email
      // ────────────────────────────────────────────────
      sendApprovalEmail(booking.email, booking);
      logIST(`✅ Booking ${booking._id} approved by ${approvedBy}`);
    }

    // ────────────────────────────────────────────────
    // ❌ DECLINE LOGIC
    // ────────────────────────────────────────────────
    if (status === "declined") {
      booking.status = "declined";
      booking.declinedBy = declinedBy;
      booking.declinedAt = new Date();
      sendDeclineEmail(booking.email, booking);
      logIST(`❌ Booking ${booking._id} declined by ${declinedBy}`);
    }

    // ────────────────────────────────────────────────
    // OTHER STATUS HANDLERS
    // ────────────────────────────────────────────────
    if (status === "closed") {
      booking.status = "closed";
      booking.closedAt = new Date();
    }
    if (status === "completed") {
      booking.status = "completed";
      booking.completedAt = new Date();
    }
    if (status === "cancelled") {
      booking.status = "cancelled";
      booking.cancelledAt = new Date();
    }

    if (remark !== undefined) booking.remark = remark;

    await booking.save();
    res.status(200).json({
      message: "Booking updated successfully",
      booking,
      teamsLinkCreated: !!booking.meetingLink,
    });
  } catch (err) {
    logIST(`💥 Error updating booking ${req.params.id}: ${err.message}`);
    console.error(err);
    res.status(500).json({
      message: "Failed to update booking",
      error: err.message,
    });
  }
});

// ================================
// PUT /api/booking/update/:id - Edit Booking (with Outlook event update + conflict check)
// ================================
app.put("/api/booking/update/:id", authenticateToken, async (req, res) => {
  const { date, startTime, endTime, room, status, remark, meetingType } =
    req.body;

  if (!date || !startTime || !endTime || !room) {
    logIST(`❌ Missing required fields for editing booking ${req.params.id}`);
    return res.status(400).json({
      error: "Date, Start Time, End Time, and Room are required.",
    });
  }

  try {
    // ───────────────────────────────
    // 🔍 Check for conflicting bookings
    // ───────────────────────────────
    const conflicts = await Booking.find({
      room,
      date,
      status: { $in: ["approved", "ongoing"] },
      _id: { $ne: req.params.id },
      $or: [{ startTime: { $lt: endTime }, endTime: { $gt: startTime } }],
    });

    if (conflicts.length > 0) {
      logIST(`❌ Edit conflict detected for booking ${req.params.id}`);
      return res.status(400).json({
        error: "The selected time slot for this room is already booked.",
      });
    }

    // ───────────────────────────────
    // ✏️ Update booking data
    // ───────────────────────────────
    const updatedBooking = await Booking.findByIdAndUpdate(
      req.params.id,
      {
        date,
        startTime,
        endTime,
        room,
        remark,
        status: status || "approved",
        editedAt: new Date(),
      },
      { new: true }
    );

    if (!updatedBooking) {
      logIST(`⚠️ Booking not found (ID: ${req.params.id})`);
      return res.status(404).json({ message: "Booking not found." });
    }

    // ───────────────────────────────
    // 🧩 Create or Update Outlook Event
    // ───────────────────────────────
    if (status === "approved" || updatedBooking.status === "approved") {
      logIST(`🔹 Syncing Outlook event for edited booking ${req.params.id}`);

      const startDateTime = new Date(`${date}T${startTime}:00`);
      const endDateTime = new Date(`${date}T${endTime}:00`);
      const start = startDateTime.toISOString().split(".")[0] + "Z";
      const end = endDateTime.toISOString().split(".")[0] + "Z";

      // Build attendees list
      const attendees = [];
      if (updatedBooking.email) {
        attendees.push({
          emailAddress: {
            address: updatedBooking.email,
            name: updatedBooking.empName || updatedBooking.email.split("@")[0],
          },
          type: "required",
        });
      }
      if (updatedBooking.cc && Array.isArray(updatedBooking.cc)) {
        updatedBooking.cc.forEach((email) => {
          if (email) {
            attendees.push({
              emailAddress: { address: email, name: email.split("@")[0] },
              type: "optional",
            });
          }
        });
      }

      // Prepare payload for Outlook
      const payload = {
        subject:
          updatedBooking.subject ||
          updatedBooking.ma ||
          `Meeting - ${updatedBooking.room}`,
        start: { dateTime: start, timeZone: "UTC" },
        end: { dateTime: end, timeZone: "UTC" },
        attendees,
      };

      if (meetingType === "Microsoft Teams") {
        payload.isOnlineMeeting = true;
        payload.onlineMeetingProvider = "teamsForBusiness";
      } else {
        payload.body = {
          contentType: "HTML",
          content: updatedBooking.ma || `Offline meeting in ${room}`,
        };
        payload.location = { displayName: room };
      }

      // ───────────────────────────────
      // 🔐 Use Service Account Token
      // ───────────────────────────────
      try {
        const result = await cca.acquireTokenByClientCredential({
          scopes: ["https://graph.microsoft.com/.default"],
        });
        const serviceToken = result.accessToken;
        const calendarUser = process.env.TEAMS_SERVICE_ACCOUNT_EMAIL;

        let msResponse;
        if (updatedBooking.outlookEventId) {
          // 🔄 Update existing Outlook event
          logIST(
            `🔄 Updating existing Outlook event (${updatedBooking.outlookEventId})`
          );
          msResponse = await axios.patch(
            `https://graph.microsoft.com/v1.0/users/${calendarUser}/events/${updatedBooking.outlookEventId}`,
            payload,
            {
              headers: {
                Authorization: `Bearer ${serviceToken}`,
                "Content-Type": "application/json",
              },
              timeout: 15000,
            }
          );
        } else {
          // 🆕 Create new Outlook event
          logIST(`🆕 Creating new Outlook event for booking ${req.params.id}`);
          msResponse = await axios.post(
            `https://graph.microsoft.com/v1.0/users/${calendarUser}/events`,
            payload,
            {
              headers: {
                Authorization: `Bearer ${serviceToken}`,
                "Content-Type": "application/json",
              },
              timeout: 15000,
            }
          );

          updatedBooking.outlookEventId = msResponse.data.id;
        }

        // Handle Teams or Outlook link
        if (meetingType === "Microsoft Teams") {
          updatedBooking.meetingLink =
            msResponse.data.onlineMeeting?.joinUrl || msResponse.data.webLink;
          logIST(`✅ Teams meeting updated: ${updatedBooking.meetingLink}`);
        } else {
          logIST(
            `✅ Outlook event synced (ID: ${updatedBooking.outlookEventId})`
          );
        }

        await updatedBooking.save();
      } catch (graphErr) {
        logIST(`❌ Microsoft Graph API error: ${graphErr.message}`);
        console.error(graphErr.response?.data || graphErr);
      }
    }

    // ───────────────────────────────
    // 📧 Optional email notification
    // ───────────────────────────────
    sendUpdatedBookingEmail(updatedBooking);

    logIST(
      `✏️ Booking ${req.params.id} edited → Room: ${room}, Date: ${date}, Time: ${startTime}-${endTime}`
    );
    if (remark) logIST(`→ Remark: "${remark}"`);
    if (updatedBooking.meetingLink)
      logIST(`→ Teams Link: ${updatedBooking.meetingLink}`);

    res.status(200).json(updatedBooking);
  } catch (err) {
    logIST(`💥 Error editing booking ${req.params.id}: ${err.message}`);
    console.error(err);
    res.status(500).json({ error: "Failed to update booking details." });
  }
});

// Get the logged-in employee's bookings (GET)
app.get("/api/booking/my-booking", authenticateToken, async (req, res) => {
  try {
    const bookings = await Booking.find({ employeeId: req.user.employeeId });

    // Always return 200 with a consistent format
    return res.status(200).json(bookings);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch your bookings." });
  }
});
// this is for auto update the status ongoing , closed , and completed

// Get employee name by employeeId (for BookingForm auto-fill)
app.get("/api/employees/:id", async (req, res) => {
  try {
    const employee = await Employee.findOne({ employeeId: req.params.id });
    if (!employee) return res.status(404).json({ error: "Employee not found" });
    res.json({ name: employee.name });
  } catch (err) {
    res.status(500).json({ error: "Server error" });
  }
});

cron.schedule("* * * * *", async () => {
  console.log("Server is Running Continue...");

  try {
    const currentTime = new Date();

    // Find all bookings where the status is 'approved' or 'pending'
    const bookings = await Booking.find({
      status: { $in: ["approved", "pending", "ongoing"] },
    });

    bookings.forEach(async (booking) => {
      const bookingStartTime = new Date(`${booking.date}T${booking.startTime}`);
      const bookingEndTime = new Date(`${booking.date}T${booking.endTime}`);

      // If current time is between the start and end time, set status to 'ongoing'
      if (
        currentTime >= bookingStartTime &&
        currentTime <= bookingEndTime &&
        booking.status === "approved"
      ) {
        booking.status = "ongoing";
        await booking.save();
        console.log(`Booking ${booking._id} status updated to 'ongoing' `);
      }

      // If the booking time has passed, set status to 'completed'
      if (currentTime >= bookingEndTime && booking.status === "ongoing") {
        booking.status = "completed";
        await booking.save();
        console.log(`Booking ${booking._id} status updated to 'completed'`);
      }

      // If the booking is still pending and the current time has passed the start time, set it to 'closed'
      if (booking.status === "pending" && currentTime >= bookingStartTime) {
        booking.status = "closed";
        await booking.save();
        console.log(`Booking ${booking._id} status updated to 'closed'`);
      }
    });
  } catch (err) {
    console.error("Error during status update task:", err);
  }
});

//////////////////////////////////////// Nodemailer transporter for sending emails
let transporter = nodemailer.createTransport({
  host: "smtp.office365.com",
  port: 587,
  secure: false, // STARTTLS
  auth: {
    user: process.env.EMAIL_USER, // Replace with your Outlook email
    pass: process.env.EMAIL_PASS, // App password if 2FA is enabled
    user1: process.env.EMAIL_USER1, // Replace with your email
    pass1: process.env.EMAIL_PASS1, // Use an App Password if you have 2FA
  },
  tls: {
    rejectUnauthorized: false,
  },
});

// Function to send approval email
const sendApprovalEmail = (email, bookingDetails) => {
  const cc =
    bookingDetails.cc && Array.isArray(bookingDetails.cc)
      ? bookingDetails.cc.join(", ")
      : "";

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    cc: cc,
    subject: "📅 Meeting Room Booking Confirmed",
    html: `
    <html>
      <body style="background: #f5f7fb; font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0;">
        <div style="margin: 40px auto; background: #fff; border-radius: 18px; box-shadow: 0 6px 28px rgba(0,0,0,0.08); overflow: hidden; border: 1px solid #e4e9f2;">
          
          <!-- Header -->
          <!-- Body -->
          <div style="padding: 32px 34px 20px 34px;">
            <p style="font-size: 1.1rem; color: #2f3b52; margin-bottom: 16px; line-height: 1.6;">
              <strong>Dear ${bookingDetails.empName},</strong>
            </p>

            <p style="font-size: 1.05rem; color: #3b4354; margin-bottom: 26px; line-height: 1.65;">
              We’re pleased to inform you that your meeting room has been 
              <span style="color: #2a7dfc; font-weight: 600;">Confirmed</span>.  
              Below are your booking details:
            </p>

            <!-- Booking Details Table -->
<div style="margin: 22px 0 30px;">
  <table style="width: 100%; border-collapse: collapse; font-size: 1rem; border-radius: 12px; border: 1px solid #dee3f0;">
    <thead>
      <tr style="background: #f0f4fb; color: #2a7dfc; font-weight: 600;">
        <th style="padding: 12px 10px; border-bottom: 1px solid #dee3f0; text-align:left; white-space: nowrap;">Room</th>
        <th style="padding: 12px 10px; border-bottom: 1px solid #dee3f0; text-align:left; white-space: nowrap;">Date</th>
        <th style="padding: 12px 10px; border-bottom: 1px solid #dee3f0; text-align:left; white-space: nowrap;">Time</th>
        <th style="padding: 12px 10px; border-bottom: 1px solid #dee3f0; text-align:left; white-space: nowrap;">Meeting Agenda</th>
      </tr>
    </thead>

    <tbody>
      <tr style="background: #fcfdff; color: #333;">
        <td style="padding: 12px 10px; border-bottom: 1px solid #f0f2f8; white-space: nowrap;">${bookingDetails.room
      }</td>

        <!-- DATE: dd-mm-yyyy (non-breaking hyphens) -->
        <td style="padding: 12px 10px; border-bottom: 1px solid #f0f2f8; white-space: nowrap;">
          ${bookingDetails.date.split("-").reverse().join("&#8209;")}
        </td>

        <!-- TIME: non-breaking spaces & en-dash -->
        <td style="padding: 12px 10px; border-bottom: 1px solid #f0f2f8; white-space: nowrap;">
          ${bookingDetails.startTime}&nbsp;&#8211;&nbsp;${bookingDetails.endTime
      }
        </td>
        <td style="padding: 12px 10px; border-bottom: 1px solid #f0f2f8; white-space: nowrap;">${bookingDetails.ma || "N/A"
      }</td>
      </tr>
    </tbody>
  </table>
</div>
            <!-- Meeting Link Button -->
            ${bookingDetails.meetingLink &&
        bookingDetails.meetingType === "Microsoft Teams"
        ? `<div style="margin: 28px 0 16px; text-align: center;">
                    <a href="${bookingDetails.meetingLink}" target="_blank"
                      style="display: inline-block; background: linear-gradient(135deg, #0078d4 0%, #2a7dfc 100%);
                      color: #131313ff; font-weight: 600; padding: 14px 36px; border-radius: 8px;
                      text-decoration: none; font-size: 1.05rem; box-shadow: 0 3px 10px rgba(42,125,252,0.25); transition: background 0.3s;">
                      🎥 Click here to Join Teams Meeting
                    </a>
                  </div>`
        : ""
      }

            <p style="font-size: 1.02rem; color: #555; line-height: 1.65; margin-top: 30px;">
              If you need to make any changes or request additional setup support,  
              please reach out to <strong>HRA</strong>.  
              We’ll be happy to assist you.
            </p>
          </div>

          <!-- Footer -->
          <div style="background: #f6f8fc; color: #7a8599; font-size: 0.95rem; padding: 22px 30px; border-top: 1px solid #e3e8f2;">
            <p style="margin: 0;">Warm regards,<br><strong>HR | ADMIN</strong><br>Ext No.: 9/447</p>
          </div>
        </div>
      </body>
    </html>
    `,
  };

  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error sending email:", error);
    } else {
      console.log("Email sent: " + info.response);
    }
  });
};

// Function to send decline email
const sendDeclineEmail = (email, bookingDetails) => {
  const cc =
    bookingDetails.cc && Array.isArray(bookingDetails.cc)
      ? bookingDetails.cc.join(", ")
      : "";
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    cc: cc,
    subject: "❌Declined :- Your Meeting Room Request.",
    html: `
    <html>
      <body style="background: #f4f7fa; font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0;">
        <div style="margin: 32px auto; background: #fff; border-radius: 18px; box-shadow: 0 8px 32px rgba(102,126,234,0.13); overflow: hidden;">
        
          <div style="padding: 28px 24px 18px 24px;">
            <p style="font-size: 1.08rem; color: #333; margin-bottom: 18px;"><strong>Dear ${bookingDetails.empName
      },</strong></p>
            <p style="font-size: 1.05rem; color: #444; margin-bottom: 18px;">Thank you for your recent request to book a meeting room. <span style="color: #e74c3c; font-weight: 700;">Unfortunately, we are unable to accommodate your request</span> for the following details:</p>
            
<!-- Booking Details Table -->
<div style="margin: 22px 0 30px;">
  <table style="width: 100%; border-collapse: collapse; font-size: 1rem; border-radius: 12px; border: 1px solid #dee3f0;">
    <thead>
      <tr style="background: #f0f4fb; color: #2a7dfc; font-weight: 600;">
        <th style="padding: 12px 10px; border-bottom: 1px solid #dee3f0; text-align:left; white-space: nowrap;">Room</th>
        <th style="padding: 12px 10px; border-bottom: 1px solid #dee3f0; text-align:left; white-space: nowrap;">Date</th>
        <th style="padding: 12px 10px; border-bottom: 1px solid #dee3f0; text-align:left; white-space: nowrap;">Time</th>
        <th style="padding: 12px 10px; border-bottom: 1px solid #dee3f0; text-align:left; white-space: nowrap;">Meeting Agenda</th>
      </tr>
    </thead>

    <tbody>
      <tr style="background: #fcfdff; color: #333;">
        <td style="padding: 12px 10px; border-bottom: 1px solid #f0f2f8; white-space: nowrap;">${bookingDetails.room
      }</td>

        <!-- DATE: dd-mm-yyyy (non-breaking hyphens) -->
        <td style="padding: 12px 10px; border-bottom: 1px solid #f0f2f8; white-space: nowrap;">
          ${bookingDetails.date.split("-").reverse().join("&#8209;")}
        </td>

        <!-- TIME: non-breaking spaces & en-dash -->
        <td style="padding: 12px 10px; border-bottom: 1px solid #f0f2f8; white-space: nowrap;">
          ${bookingDetails.startTime}&nbsp;&#8211;&nbsp;${bookingDetails.endTime
      }
        </td>
        <td style="padding: 12px 10px; border-bottom: 1px solid #f0f2f8; white-space: nowrap;">${bookingDetails.ma || "N/A"
      }</td>
      </tr>
    </tbody>
  </table>
</div>


            
            <p style="font-size: 1.01rem; color: #555;">If you have any questions or would like to explore alternative arrangements, please feel free to reach out to us. We'd be happy to assist in finding another suitable time or room for your meeting.</p>
          </div>
          <div style="background: #f8fafd; color: #888; font-size: 0.98rem; padding: 18px 24px; border-top: 1px solid #e0e7ff;">
            <p style="margin: 0;">Best regards,<br>HR || ADMIN<br>Ext No. :- 9/447</p>
          </div>
        </div>
      </body>
    </html>
  `,
  };

  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error sending email:", error);
    } else {
      console.log("Email sent: " + info.response);
    }
  });
};

// Function to send updated booking email
const sendUpdatedBookingEmail = (updatedBooking) => {
  const cc =
    updatedBooking.cc && Array.isArray(updatedBooking.cc)
      ? updatedBooking.cc.join(", ")
      : "";

  const hasTeamsLink =
    updatedBooking.meetingLink && updatedBooking.meetingLink.startsWith("http");

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: updatedBooking.email,
    cc: cc,
    subject: "✏️Meeting Details Updated",
    html: `
    <html>
      <body style="background: #f4f7fa; font-family: 'Segoe UI', Arial, sans-serif; margin: 0; padding: 0;">
        <div style="margin: 32px auto; background: #fff; border-radius: 20px; box-shadow: 0 8px 32px rgba(67,233,123,0.13); overflow: hidden;">
          <div style="padding: 32px 28px 20px 28px;">
            <p style="font-size: 1.13rem; color: #333; margin-bottom: 18px;"><strong>Dear ${updatedBooking.empName
      },</strong></p>
            <p style="font-size: 1.08rem; color: #0c0c0cff; margin-bottom: 18px;">Your meeting room booking has been <span style="color: #f5cc14ff; font-weight: 700;">updated</span>. Here are your revised details:</p>
            <div style="margin: 22px 0 30px;">
             <table style="width: 100%; border-collapse: separate; border-spacing: 0; font-size: 1rem; border-radius: 12px; overflow: hidden; border: 1px solid #dee3f0;">
              <thead >
                <tr style="background: #f0f4fb; color: #2a7dfc; font-weight: 600;">
                    <th style="padding: 14px 10px; border-bottom: 1px solid #dee3f0;">Room</th>
                    <th style="padding: 14px 10px; border-bottom: 1px solid #dee3f0;">Date</th>
                    <th style="padding: 14px 10px; border-bottom: 1px solid #dee3f0;">Time</th>
                    <th style="padding: 14px 10px; border-bottom: 1px solid #dee3f0;">Meeting Agenda</th>
                    <th style="padding: 14px 10px; border-bottom: 1px solid #dee3f0;">Remark</th>
                </tr>
              </thead>
              <tbody> 
                <tr style="background: #fcfdff; color: #333;">
                    <td style="padding: 14px 12px; border-bottom: 1px solid #f0f2f8;">${updatedBooking.room
      }</td>
                    <td style="padding: 14px 12px; border-bottom: 1px solid #f0f2f8;">${updatedBooking.date
      }</td>
                    <td style="padding: 14px 12px; border-bottom: 1px solid #f0f2f8;">${updatedBooking.startTime
      } – ${updatedBooking.endTime}</td>
                    <td style="padding: 14px 12px; border-bottom: 1px solid #f0f2f8;">${updatedBooking.ma || "N/A"
      }</td>
                    <td style="padding: 14px 12px; border-bottom: 1px solid #f0f2f8;">${updatedBooking.remark || "N/A"
      }</td>
                  </tr>
                </tbody>
              </table>
            </div>
            ${hasTeamsLink
        ? `<div style='text-align:center; margin: 24px 0 0 0;'><a href='${updatedBooking.meetingLink}' style='display:inline-block; background:linear-gradient(90deg,#4399e9ff 0%,#38f9d7 100%); color:rgba(0, 0, 0, 0.86); font-weight:700; padding:14px 32px; border-radius:8px; font-size:1.08rem; text-decoration:none; box-shadow:0 2px 8px rgba(67,233,123,0.13);'>Click here to Join Teams Meeting</a></div>`
        : ""
      }
            <p style="font-size: 1.03rem; color: #555; margin-top: 24px;">If you have any questions, please contact us.</p>
          </div>
          <div style="background: #f8fafd; color: #000000ff; font-size: 1rem; padding: 20px 28px; border-top: 1px solid #e0e7ff;">
            <p style="margin: 0;">Best regards,<br>HR &amp; Admin Team<br>Ext No. :- 9/447</p>
          </div>
        </div>
      </body>
    </html>
    `,
  };

  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error sending update email:", error);
    } else {
      console.log("Update email sent: " + info.response);
    }
  });
};

// Update booking status (approve/decline/close/ongoing/cancelled) (PUT)
function getISTTime() {
  return new Date().toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    hour12: true, // optional: formats as 11:30 AM/PM
  });
}

function logIST(message) {
  console.log(`[${getISTTime()}] ${message}`);
}

// ================================
// PUT /api/booking/update/:id - Edit Booking
// ================================
app.put("/api/booking/update/:id", authenticateToken, async (req, res) => {
  const {
    date,
    startTime,
    endTime,
    room,
    status,
    remark,
    meetingType,
    msGraphToken,
  } = req.body;

  if (!date || !startTime || !endTime || !room) {
    logIST(`❌ Missing required fields for editing booking ${req.params.id}`);
    return res.status(400).json({
      error: "Date, Start Time, End Time, and Room are required.",
    });
  }

  try {
    const conflicts = await Booking.find({
      room,
      date,
      status: { $in: ["approved", "ongoing"] },
      _id: { $ne: req.params.id },
      $or: [{ startTime: { $lt: endTime }, endTime: { $gt: startTime } }],
    });
    if (conflicts.length > 0) {
      logIST(`❌ Edit conflict for booking ${req.params.id}`);
      return res.status(400).json({
        error: "The selected time slot for this room is already booked.",
      });
    }

    const updatedBooking = await Booking.findByIdAndUpdate(
      req.params.id,
      {
        date,
        startTime,
        endTime,
        room,
        remark,
        status: status || "approved",
        editedAt: new Date(),
      },
      { new: true }
    );

    if (!updatedBooking) {
      logIST(`⚠️ Booking not found for editing (ID: ${req.params.id})`);
      return res.status(404).json({ message: "Booking not found." });
    }

    // === CREATE/UPDATE OUTLOOK EVENT ===
    if (
      (status === "approved" || updatedBooking.status === "approved") &&
      msGraphToken
    ) {
      logIST(
        `🔹 Creating/updating Outlook event for edited booking ${req.params.id}`
      );

      const startDateTime = new Date(`${date}T${startTime}:00`);
      const endDateTime = new Date(`${date}T${endTime}:00`);
      const start = startDateTime.toISOString().split(".")[0] + "Z";
      const end = endDateTime.toISOString().split(".")[0] + "Z";

      const attendees = [];
      if (updatedBooking.email)
        attendees.push({
          emailAddress: {
            address: updatedBooking.email,
            name: updatedBooking.empName || updatedBooking.email.split("@")[0],
          },
          type: "required",
        });
      if (updatedBooking.cc && Array.isArray(updatedBooking.cc))
        updatedBooking.cc.forEach((email) => {
          if (email)
            attendees.push({
              emailAddress: { address: email, name: email.split("@")[0] },
              type: "optional",
            });
        });

      let payload = {
        subject:
          updatedBooking.subject ||
          updatedBooking.ma ||
          `Booking ${updatedBooking._id}`,
        start: { dateTime: start, timeZone: "UTC" },
        end: { dateTime: end, timeZone: "UTC" },
        attendees: attendees.length ? attendees : undefined,
      };

      if (meetingType === "Microsoft Teams") {
        payload.isOnlineMeeting = true;
        payload.onlineMeetingProvider = "teamsForBusiness";
      } else {
        payload.body = {
          contentType: "HTML",
          content: updatedBooking.ma || `Offline meeting in ${room}`,
        };
        payload.location = { displayName: room };
      }

      try {
        const msResponse = await axios.post(
          "https://graph.microsoft.com/v1.0/me/events",
          payload,
          {
            headers: {
              Authorization: `Bearer ${msGraphToken}`,
              "Content-Type": "application/json",
            },
            timeout: 15000,
          }
        );

        if (meetingType === "Microsoft Teams") {
          updatedBooking.meetingLink =
            msResponse.data.onlineMeeting?.joinUrl || msResponse.data.webLink;
          logIST(
            `✅ Teams meeting created for edited booking: ${updatedBooking.meetingLink}`
          );
        } else {
          updatedBooking.outlookEventId = msResponse.data.id;
          logIST(
            `✅ Offline Outlook event created for edited booking (ID: ${updatedBooking.outlookEventId})`
          );
        }

        await updatedBooking.save();
      } catch (graphErr) {
        logIST(
          `❌ Microsoft Graph API error for edited booking: ${graphErr.message}`
        );
        console.error(graphErr.response?.data || graphErr);
      }
    }

    sendUpdatedBookingEmail(updatedBooking);

    logIST(
      `✏️ Booking ${req.params.id} edited → Room: ${room}, Date: ${date}, Time: ${startTime}-${endTime}`
    );
    if (remark) logIST(`→ Remark: "${remark}"`);
    if (updatedBooking.meetingLink)
      logIST(`→ Teams Link: ${updatedBooking.meetingLink}`);

    res.status(200).json(updatedBooking);
  } catch (err) {
    logIST(`💥 Error editing booking ${req.params.id}: ${err.message}`);
    console.error(err);
    res.status(500).json({ error: "Failed to update booking details." });
  }
});

// Test endpoint for debugging
app.get("/api/debug/booking/:id", async (req, res) => {
  try {
    const { id } = req.params;
    console.log(`🔍 Debug request for booking ID: ${id}`);

    const booking = await BookingTeams.findById(id);
    if (!booking) {
      return res.status(404).json({ message: "Booking not found" });
    }

    res.json({
      booking,
      isValid: {
        hasSubject: !!booking.subject,
        hasDate: !!booking.date,
        hasStartTime: !!booking.startTime,
        hasEndTime: !!booking.endTime,
        hasMeetingType: !!booking.meetingType,
        isPending: booking.status === "Pending",
      },
    });
  } catch (err) {
    console.error("Debug error:", err);
    res.status(500).json({ message: "Debug failed", error: err.message });
  }
});

// Diagnostic endpoint for Microsoft Graph token
app.post("/api/debug/token", async (req, res) => {
  try {
    const { msGraphToken } = req.body;

    if (!msGraphToken) {
      return res.status(400).json({ message: "Token required" });
    }

    console.log(`🔍 Testing Microsoft Graph token...`);

    // Test basic user info
    const userResponse = await axios.get(
      `https://graph.microsoft.com/v1.0/me`,
      {
        headers: {
          Authorization: `Bearer ${msGraphToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    // Test calendar permissions
    const calendarResponse = await axios.get(
      `https://graph.microsoft.com/v1.0/me/calendar`,
      {
        headers: {
          Authorization: `Bearer ${msGraphToken}`,
          "Content-Type": "application/json",
        },
      }
    );

    res.json({
      tokenValid: true,
      user: userResponse.data,
      calendar: calendarResponse.data,
      permissions: {
        userRead: true,
        calendarAccess: true,
      },
    });
  } catch (error) {
    console.error(
      "Token diagnostic error:",
      error.response?.data || error.message
    );
    res.status(400).json({
      tokenValid: false,
      error: error.response?.data || error.message,
      status: error.response?.status,
    });
  }
});

///////////////////////////////////////////// API Route to update booking details by user (date, time, room)

app.put("/update-byuser/:id", authenticateToken, async (req, res) => {
  const { room, date, startTime, endTime } = req.body;
  const bookingId = req.params.id;

  try {
    const conflictingBooking = await Booking.findOne({
      _id: { $ne: bookingId },
      room,
      date,
      status: { $ne: "cancelled" },
      $or: [
        {
          startTime: { $lt: endTime },
          endTime: { $gt: startTime },
        },
        {
          startTime: { $eq: startTime },
          endTime: { $eq: endTime },
        },
      ],
    });

    if (conflictingBooking) {
      return res.status(409).json({ message: "Booking conflict detected." });
    }

    // Only update the fields, do NOT change status, do NOT send email
    const updated = await Booking.findByIdAndUpdate(
      bookingId,
      { room, date, startTime, endTime, editedAt: new Date() },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ message: "Booking not found." });
    }

    // Do NOT send any email here

    res.json(updated);
  } catch (error) {
    console.error("Update error:", error);
    res.status(500).json({ message: "Internal server error." });
  }
});
//////////////////////////////////////////////////////////////////////  Edit booking by admin
app.post("/api/booking/edit", authenticateToken, async (req, res) => {
  const { bookingId, room, date, startTime, endTime, remark } = req.body;

  // Validate start time and end time
  if (startTime === endTime) {
    return res.status(400).send("Start time cannot be equal to end time");
  }

  if (new Date(date) < new Date()) {
    return res.status(400).send("Cannot edit booking to a past date");
  }

  if (new Date(endTime) <= new Date(startTime)) {
    return res
      .status(400)
      .send("End time cannot be earlier or equal to start time");
  }

  //Check for booking conflicts
  const conflictingBookings = await Booking.find({
    date,
    room,
    status: { $in: ["approved", "ongoing"] },
    $or: [
      { startTime: { $lt: endTime }, endTime: { $gt: startTime } },
      { startTime: { $gte: startTime, $lt: endTime } },
    ],
  });

  if (conflictingBookings.length > 0) {
    return res
      .status(400)
      .send("This room is already booked during the specified time");
  }

  try {
    const updatedBooking = await Booking.findByIdAndUpdate(
      bookingId,
      {
        room,
        date,
        startTime,
        endTime,
        remark,
      },
      { new: true }
    );

    res.json(updatedBooking);
  } catch (err) {
    res.status(500).send("Error updating booking");
  }
});

/////////////////////////////////////////////////////////////// Close booking
app.post("/api/booking/close", authenticateToken, async (req, res) => {
  const { bookingId } = req.body;

  try {
    const booking = await Booking.findById(bookingId);
    if (!booking || booking.status !== "ongoing") {
      return res.status(400).send("Only ongoing bookings can be closed");
    }

    booking.status = "completed";
    await booking.save();

    res.json({ message: "Booking closed successfully" });
  } catch (err) {
    res.status(500).send("Error closing booking");
  }
});

// Get only successful bookings (approved)
app.get("/api/booking/successful", async (req, res) => {
  try {
    const successfulBookings = await Booking.find({ status: "approved" });
    res.status(200).json(successfulBookings);
  } catch (err) {
    res.status(500).send({ error: "Failed to fetch successful bookings" });
  }
});

// Get all bookings (GET)
// In your backend (Express.js route handler)
app.get("/api/booking", async (req, res) => {
  try {
    const bookings = await Booking.find().sort({ date: -1, startTime: -1 }); // Sort by date and time in descending order
    res.json(bookings);
  } catch (error) {
    res.status(500).json({ message: "Error fetching bookings" });
  }
});

// === ANALYTICS ENDPOINTS ===

// Get dashboard analytics
app.get("/api/analytics/dashboard", authenticateToken, async (req, res) => {
  try {
    const { timeRange = 30, room, status } = req.query;

    // Calculate date range
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(timeRange));

    // Build filter
    const filter = {
      date: { $gte: cutoffDate.toISOString().split("T")[0] },
    };

    if (room && room !== "all") {
      filter.room = room;
    }

    if (status && status !== "all") {
      filter.status = status;
    }

    const bookings = await Booking.find(filter).sort({
      date: -1,
      startTime: -1,
    });

    // Calculate analytics
    const analytics = {
      totalBookings: bookings.length,
      statusCounts: {},
      roomCounts: {},
      dailyBookings: {},
      userCounts: {},
      meetingTypeCounts: {},
      approvalTimeData: [],
      topUsers: [],
      roomUtilization: [],
      trends: {
        daily: {},
        weekly: {},
        monthly: {},
      },
    };

    bookings.forEach((booking) => {
      // Status counts
      analytics.statusCounts[booking.status] =
        (analytics.statusCounts[booking.status] || 0) + 1;

      // Room counts
      analytics.roomCounts[booking.room] =
        (analytics.roomCounts[booking.room] || 0) + 1;

      // Daily bookings
      analytics.dailyBookings[booking.date] =
        (analytics.dailyBookings[booking.date] || 0) + 1;

      // User counts
      analytics.userCounts[booking.empName] =
        (analytics.userCounts[booking.empName] || 0) + 1;

      // Meeting type counts
      analytics.meetingTypeCounts[booking.meetingType] =
        (analytics.meetingTypeCounts[booking.meetingType] || 0) + 1;

      // Approval time analysis
      if (booking.approvedAt && booking.submittedAt) {
        const approvalTime =
          new Date(booking.approvedAt) - new Date(booking.submittedAt);
        analytics.approvalTimeData.push(approvalTime / (1000 * 60 * 60)); // Convert to hours
      }

      // Trends
      const date = new Date(booking.date);
      const weekKey = `${date.getFullYear()}-W${Math.ceil(
        (date.getDate() + date.getDay()) / 7
      )}`;
      const monthKey = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

      analytics.trends.daily[booking.date] =
        (analytics.trends.daily[booking.date] || 0) + 1;
      analytics.trends.weekly[weekKey] =
        (analytics.trends.weekly[weekKey] || 0) + 1;
      analytics.trends.monthly[monthKey] =
        (analytics.trends.monthly[monthKey] || 0) + 1;
    });

    // Calculate top users
    analytics.topUsers = Object.entries(analytics.userCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10)
      .map(([user, count]) => ({ user, count }));

    // Calculate room utilization
    analytics.roomUtilization = Object.entries(analytics.roomCounts)
      .sort(([, a], [, b]) => b - a)
      .map(([room, count]) => ({ room, count }));

    // Calculate KPIs
    const approvedBookings = analytics.statusCounts.approved || 0;
    const pendingBookings = analytics.statusCounts.pending || 0;
    const declinedBookings = analytics.statusCounts.declined || 0;
    const completedBookings = analytics.statusCounts.completed || 0;

    analytics.kpis = {
      approvalRate:
        analytics.totalBookings > 0
          ? ((approvedBookings / analytics.totalBookings) * 100).toFixed(1)
          : 0,
      declineRate:
        analytics.totalBookings > 0
          ? ((declinedBookings / analytics.totalBookings) * 100).toFixed(1)
          : 0,
      completionRate:
        analytics.totalBookings > 0
          ? ((completedBookings / analytics.totalBookings) * 100).toFixed(1)
          : 0,
      avgApprovalTime:
        analytics.approvalTimeData.length > 0
          ? (
            analytics.approvalTimeData.reduce((a, b) => a + b, 0) /
            analytics.approvalTimeData.length
          ).toFixed(1)
          : 0,
      pendingBookings,
      approvedBookings,
      declinedBookings,
      completedBookings,
    };

    res.json(analytics);
  } catch (error) {
    console.error("Analytics error:", error);
    res.status(500).json({ message: "Error fetching analytics data" });
  }
});

// Get user analytics
app.get("/api/analytics/users", authenticateToken, async (req, res) => {
  try {
    const { timeRange = 30 } = req.query;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(timeRange));

    const bookings = await Booking.find({
      date: { $gte: cutoffDate.toISOString().split("T")[0] },
    });

    const userStats = {};

    bookings.forEach((booking) => {
      if (!userStats[booking.empName]) {
        userStats[booking.empName] = {
          totalBookings: 0,
          approvedBookings: 0,
          pendingBookings: 0,
          declinedBookings: 0,
          completedBookings: 0,
          totalHours: 0,
          roomsUsed: new Set(),
          meetingTypes: new Set(),
          averageDuration: 0,
        };
      }

      const stats = userStats[booking.empName];
      stats.totalBookings++;
      stats[`${booking.status}Bookings`]++;
      stats.roomsUsed.add(booking.room);
      stats.meetingTypes.add(booking.meetingType);

      // Calculate duration
      const startTime = new Date(`2000-01-01T${booking.startTime}`);
      const endTime = new Date(`2000-01-01T${booking.endTime}`);
      const duration = (endTime - startTime) / (1000 * 60 * 60); // hours
      stats.totalHours += duration;
    });

    // Calculate averages and convert sets to arrays
    const userAnalytics = Object.entries(userStats).map(([user, stats]) => ({
      user,
      totalBookings: stats.totalBookings,
      approvedBookings: stats.approvedBookings,
      pendingBookings: stats.pendingBookings,
      declinedBookings: stats.declinedBookings,
      completedBookings: stats.completedBookings,
      approvalRate: (
        (stats.approvedBookings / stats.totalBookings) *
        100
      ).toFixed(1),
      totalHours: stats.totalHours.toFixed(1),
      averageDuration: (stats.totalHours / stats.totalBookings).toFixed(1),
      roomsUsed: Array.from(stats.roomsUsed),
      meetingTypes: Array.from(stats.meetingTypes),
      uniqueRooms: stats.roomsUsed.size,
      uniqueMeetingTypes: stats.meetingTypes.size,
    }));

    res.json(userAnalytics);
  } catch (error) {
    console.error("User analytics error:", error);
    res.status(500).json({ message: "Error fetching user analytics" });
  }
});

// Get room analytics
app.get("/api/analytics/rooms", authenticateToken, async (req, res) => {
  try {
    const { timeRange = 30 } = req.query;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(timeRange));

    const bookings = await Booking.find({
      date: { $gte: cutoffDate.toISOString().split("T")[0] },
    });

    const roomStats = {};

    bookings.forEach((booking) => {
      if (!roomStats[booking.room]) {
        roomStats[booking.room] = {
          totalBookings: 0,
          totalHours: 0,
          users: new Set(),
          statuses: {},
          meetingTypes: {},
          averageDuration: 0,
          utilizationRate: 0,
        };
      }

      const stats = roomStats[booking.room];
      stats.totalBookings++;
      stats.users.add(booking.empName);
      stats.statuses[booking.status] =
        (stats.statuses[booking.status] || 0) + 1;
      stats.meetingTypes[booking.meetingType] =
        (stats.meetingTypes[booking.meetingType] || 0) + 1;

      // Calculate duration
      const startTime = new Date(`2000-01-01T${booking.startTime}`);
      const endTime = new Date(`2000-01-01T${booking.endTime}`);
      const duration = (endTime - startTime) / (1000 * 60 * 60); // hours
      stats.totalHours += duration;
    });

    // Calculate averages and utilization rates
    const roomAnalytics = Object.entries(roomStats).map(([room, stats]) => {
      const averageDuration =
        stats.totalBookings > 0 ? stats.totalHours / stats.totalBookings : 0;
      const utilizationRate =
        (stats.totalHours / (parseInt(timeRange) * 24)) * 100; // Assuming 24-hour availability

      return {
        room,
        totalBookings: stats.totalBookings,
        totalHours: stats.totalHours.toFixed(1),
        averageDuration: averageDuration.toFixed(1),
        utilizationRate: utilizationRate.toFixed(1),
        uniqueUsers: stats.users.size,
        users: Array.from(stats.users),
        statuses: stats.statuses,
        meetingTypes: stats.meetingTypes,
        mostUsedStatus:
          Object.entries(stats.statuses).sort(
            ([, a], [, b]) => b - a
          )[0]?.[0] || "N/A",
        mostUsedType:
          Object.entries(stats.meetingTypes).sort(
            ([, a], [, b]) => b - a
          )[0]?.[0] || "N/A",
      };
    });

    res.json(roomAnalytics);
  } catch (error) {
    console.error("Room analytics error:", error);
    res.status(500).json({ message: "Error fetching room analytics" });
  }
});

// Get trends analytics
app.get("/api/analytics/trends", authenticateToken, async (req, res) => {
  try {
    const { timeRange = 30, groupBy = "daily" } = req.query;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(timeRange));

    const bookings = await Booking.find({
      date: { $gte: cutoffDate.toISOString().split("T")[0] },
    });

    const trends = {
      daily: {},
      weekly: {},
      monthly: {},
      statusTrends: {},
      roomTrends: {},
      meetingTypeTrends: {},
    };

    bookings.forEach((booking) => {
      const date = new Date(booking.date);
      const dayKey = booking.date;
      const weekKey = `${date.getFullYear()}-W${Math.ceil(
        (date.getDate() + date.getDay()) / 7
      )}`;
      const monthKey = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

      // Daily trends
      if (!trends.daily[dayKey]) {
        trends.daily[dayKey] = {
          bookings: 0,
          hours: 0,
          statuses: {},
          rooms: {},
        };
      }
      trends.daily[dayKey].bookings++;

      // Calculate hours
      const startTime = new Date(`2000-01-01T${booking.startTime}`);
      const endTime = new Date(`2000-01-01T${booking.endTime}`);
      const duration = (endTime - startTime) / (1000 * 60 * 60);
      trends.daily[dayKey].hours += duration;

      // Status trends
      trends.daily[dayKey].statuses[booking.status] =
        (trends.daily[dayKey].statuses[booking.status] || 0) + 1;
      trends.daily[dayKey].rooms[booking.room] =
        (trends.daily[dayKey].rooms[booking.room] || 0) + 1;

      // Weekly trends
      if (!trends.weekly[weekKey]) {
        trends.weekly[weekKey] = { bookings: 0, hours: 0 };
      }
      trends.weekly[weekKey].bookings++;
      trends.weekly[weekKey].hours += duration;

      // Monthly trends
      if (!trends.monthly[monthKey]) {
        trends.monthly[monthKey] = { bookings: 0, hours: 0 };
      }
      trends.monthly[monthKey].bookings++;
      trends.monthly[monthKey].hours += duration;
    });

    // Convert to arrays and sort
    const trendsData = {
      daily: Object.entries(trends.daily)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, data]) => ({
          date,
          bookings: data.bookings,
          hours: data.hours.toFixed(1),
          statuses: data.statuses,
          rooms: data.rooms,
        })),
      weekly: Object.entries(trends.weekly)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([week, data]) => ({
          week,
          bookings: data.bookings,
          hours: data.hours.toFixed(1),
        })),
      monthly: Object.entries(trends.monthly)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([month, data]) => ({
          month,
          bookings: data.bookings,
          hours: data.hours.toFixed(1),
        })),
    };

    res.json(trendsData);
  } catch (error) {
    console.error("Trends analytics error:", error);
    res.status(500).json({ message: "Error fetching trends analytics" });
  }
});

// Get export data for reports
app.get("/api/analytics/export", authenticateToken, async (req, res) => {
  try {
    const { timeRange = 30, reportType = "summary" } = req.query;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - parseInt(timeRange));

    const bookings = await Booking.find({
      date: { $gte: cutoffDate.toISOString().split("T")[0] },
    }).sort({ date: -1, startTime: -1 });

    let exportData = {
      metadata: {
        generatedAt: new Date().toISOString(),
        timeRange: `${timeRange} days`,
        totalBookings: bookings.length,
        reportType,
      },
    };

    switch (reportType) {
      case "detailed":
        exportData.bookings = bookings.map((booking) => ({
          id: booking._id,
          employeeName: booking.empName,
          employeeId: booking.employeeId,
          date: booking.date,
          startTime: booking.startTime,
          endTime: booking.endTime,
          room: booking.room,
          status: booking.status,
          meetingType: booking.meetingType,
          agenda: booking.ma,
          submittedAt: booking.submittedAt,
          approvedAt: booking.approvedAt,
          approvedBy: booking.approvedBy,
        }));
        break;

      case "summary":
        const statusCounts = {};
        const roomCounts = {};
        const userCounts = {};

        bookings.forEach((booking) => {
          statusCounts[booking.status] =
            (statusCounts[booking.status] || 0) + 1;
          roomCounts[booking.room] = (roomCounts[booking.room] || 0) + 1;
          userCounts[booking.empName] = (userCounts[booking.empName] || 0) + 1;
        });

        exportData.summary = {
          statusBreakdown: statusCounts,
          roomUtilization: roomCounts,
          topUsers: Object.entries(userCounts)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 10)
            .map(([user, count]) => ({ user, count })),
        };
        break;

      default:
        exportData.bookings = bookings;
    }

    res.json(exportData);
  } catch (error) {
    console.error("Export error:", error);
    res.status(500).json({ message: "Error generating export data" });
  }
});

// Delete a booking (DELETE)
app.delete("/api/booking/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deletedBooking = await Booking.findByIdAndDelete(id);
    if (!deletedBooking) {
      return res.status(404).send({ message: "Booking not found" });
    }
    res.status(200).send({ message: "Booking deleted successfully" });
  } catch (err) {
    res.status(500).send({ message: "Error deleting booking" });
  }
});

////////////////////////////////////////////////////// Define the Query model
const querySchema = new mongoose.Schema({
  empName: String,
  email: String,
  query: String,
  ExtensionNo: String,
});

const Query = mongoose.model("Query", querySchema);

// Send Query  email function
const sendQueryEmail = (email, queryDetails) => {
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: process.env.EMAIL_USER1,
    subject: "Query Regarding Email TEST MAIL ",
    text: ` Dear Booking Team ,\n\n I'm Facing Error During Booking Meeting \n\nError: ${queryDetails.query},\n\nName :-${queryDetails.empName},\n\nEmail ID:-  ${queryDetails.email} \n\nExtension No:- ${queryDetails.ExtensionNo}`,
  };

  transporter.sendMail(mailOptions, (error, info) => {
    if (error) {
      console.log("Error sending email:", error);
    } else {
      console.log("Email sent: " + info.response);
    }
  });
};

// POST route to handle query submission
app.post("/api/query", async (req, res) => {
  const { empName, email, query, ExtensionNo } = req.body;

  if (!empName || !email || !query || !ExtensionNo) {
    return res.status(400).json({ error: "All fields are required!" });
  }

  try {
    // Save the query to the database (optional)
    const newQuery = new Query({ empName, email, query, ExtensionNo });
    await newQuery.save();

    // Send the query via email
    sendQueryEmail(email, { empName, query, ExtensionNo, email });

    res.status(200).json({ message: "Query submitted successfully" });
  } catch (err) {
    res.status(500).json({ error: "Failed to submit the query" });
  }
});



// File filter to accept specific file types
const fileFilter = (req, file, cb) => {
  const allowedTypes = [
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/webp",
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document", // .docx
    "application/vnd.ms-excel", // .xls
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", // .xlsx
  ];

  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error("Invalid file type. Only images, PDF, Word, and Excel files are allowed."), false);
  }
};


// Update your schema to handle multiple file types
const newsSchema = new mongoose.Schema({
  title: String,
  content: String,
  files: [
    {
      filename: String,
      originalName: String,
      fileType: String, // 'image', 'pdf', 'doc', 'xls'
      path: String,
      size: Number,
    },
  ],
  createdAt: { type: Date, default: Date.now },
});

const News = mongoose.model("News", newsSchema);

// Update the POST endpoint
app.post("/api/news", upload.array("files", 10), async (req, res) => {
  try {
    const { title, content } = req.body;
    let files = [];

    if (req.files) {
      files = req.files.map((file) => {
        // Determine file type
        let fileType = "other";
        const mimeType = file.mimetype;

        if (mimeType.startsWith("image/")) {
          fileType = "image";
        } else if (mimeType === "application/pdf") {
          fileType = "pdf";
        } else if (
          mimeType.includes("word") ||
          mimeType.includes("document")
        ) {
          fileType = "doc";
        } else if (mimeType.includes("excel") || mimeType.includes("spreadsheet")) {
          fileType = "xls";
        }

        return {
          filename: file.filename,
          originalName: file.originalname,
          fileType: fileType,
          path: `/uploads/news/${file.filename}`,
          size: file.size,
        };
      });
    }

    const news = new News({ title, content, files });
    await news.save();
    res.status(201).json(news);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to add news" });
  }
});

// GET endpoint remains the same
app.get("/api/news", async (req, res) => {
  try {
    const newsList = await News.find().sort({ createdAt: -1 });
    res.json(newsList);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch news" });
  }
});

// Serve uploaded files statically
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// In server.js or a birthdays.js route file
const birthdaySchema = new mongoose.Schema({
  name: String,
  employeeId: String,
  department: String,
  birthday: Date,
});
const Birthday = mongoose.model("Birthday", birthdaySchema);
// POST: Add a birthday
app.post("/api/birthdays", async (req, res) => {
  try {
    const { name, employeeId, department, birthday } = req.body;
    const bday = new Birthday({
      name,
      employeeId,
      department,
      birthday,
    });
    await bday.save();
    res.status(201).json(bday);
  } catch (err) {
    res.status(500).json({ error: "Failed to add birthday" });
  }
});

// GET: Get all birthdays
app.get("/api/birthdays", async (req, res) => {
  try {
    const list = await Birthday.find();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch birthdays" });
  }
});

const wishSchema = new mongoose.Schema({
  toEmployeeId: String,
  toName: String,
  fromEmployeeId: String,
  fromName: String,
  wish: String,
  createdAt: { type: Date, default: Date.now },
});
const BirthdayWish = mongoose.model("BirthdayWish", wishSchema);

app.post("/api/birthday-wishes", async (req, res) => {
  try {
    const wish = new BirthdayWish(req.body);
    await wish.save();
    res.status(201).json(wish);
  } catch (err) {
    res.status(500).json({ error: "Failed to send wish" });
  }
});

app.get(
  "/api/birthday-wishes/:employeeId",
  authenticateToken,
  async (req, res) => {
    if (req.user.employeeId !== req.params.employeeId) {
      return res.status(403).json({ error: "Unauthorized" });
    }
    try {
      const wishes = await BirthdayWish.find({
        toEmployeeId: req.params.employeeId,
      }).sort({ createdAt: -1 });
      res.json(wishes);
    } catch (err) {
      res.status(500).json({ error: "Failed to fetch wishes" });
    }
  }
);

// Helper to handle Excel dates
function excelDateToJSDate(serial) {
  // Excel's "zero" is 1899-12-30
  const utc_days = Math.floor(serial - 25569);
  const utc_value = utc_days * 86400; // seconds
  const date_info = new Date(utc_value * 1000);

  // Adjust for timezone (so it doesn’t shift)
  const date = new Date(
    date_info.getUTCFullYear(),
    date_info.getUTCMonth(),
    date_info.getUTCDate()
  );
  return date;
}
app.post("/api/birthdays/upload", upload.single("file"), async (req, res) => {
  try {
    const workbook = xlsx.readFile(req.file.path);
    const sheetName = workbook.SheetNames[0];
    const rows = xlsx.utils.sheet_to_json(workbook.Sheets[sheetName]);

    const formatted = rows.map((r) => ({
      name: r.name,
      employeeId: r.employeeId,
      department: r.department,
      birthday:
        typeof r.birthday === "number"
          ? excelDateToJSDate(r.birthday) // convert Excel serial
          : new Date(r.birthday), // normal ISO string
    }));

    await Birthday.insertMany(formatted);
    res.json({
      message: "Excel data uploaded successfully",
      count: formatted.length,
    });
  } catch (err) {
    console.error("Excel upload error:", err);
    res.status(500).json({ error: "Failed to process Excel file" });
  }
});

// ================== HELPER: Send Error Response ==================
function sendError(res, statusCode, errorObject) {
  return res.status(statusCode).json(errorObject);
}

const staffSchema = new mongoose.Schema({
  firstName: { type: String, required: true },
  secondName: String,
  lastName: { type: String, required: true },
  departments: { type: [String], required: true },
  designation: { type: String, required: true },
  employeeId: { type: String, unique: true, required: true },
  userRoles: { type: [String], required: true },
  email: {
    type: String,
    validate: {
      validator: (v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
      message: "Please enter a valid email address",
    },
    default: null,
  },
  password: { type: String, required: true },
  activeToken: String,
  requiresPasswordReset: { type: Boolean, default: true },
  createdBy: String,
  // ✅ ADD THIS: Active/Inactive status
  isActive: {
    type: Boolean,
    default: true,
    index: true
  },

  failedLoginAttempts: {
    type: Number,
    default: 0,
    min: 0
  },
  lockoutUntil: {
    type: Date,
    default: null
  },
  lastFailedAttempt: {  // NEW: For tracking when to auto-reset attempts
    type: Date,
    default: null
  },
  // ✅ ADD THIS: Deactivation details
  deactivationInfo: {
    deactivatedAt: Date,
    deactivatedBy: String,
    deactivatedReason: String
  }
}, {
  timestamps: true // Add timestamps for tracking
});

const Staff = mongoose.model("Staff", staffSchema);

async function isActiveStaff(employeeId) {
  if (!employeeId) return false;
  return Boolean(await Staff.exists({ employeeId, isActive: true }));
}

// ================== USER MANAGEMENT AUDIT SCHEMA ==================
const userManagementAuditSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        "USER_CREATE",
        "UNLOCK_ACCOUNT",
        "UPDATE_USER",
        "DELETE_USER",
        "ACTIVATE_USER",
        "DEACTIVATE_USER",
        "CHANGE_PASSWORD",
        "BULK_UPLOAD",
        "LOGIN",
        "LOGOUT",
        "FORCE_LOGOUT"
      ],
      required: true
    },
    targetEmployeeId: { type: String, required: true },
    targetName: { type: String, required: true },
    performedByEmployeeId: { type: String, required: true },
    performedByName: { type: String, required: true },
    performedByRole: { type: [String], required: true },
    ipAddress: String,
    userAgent: String,
    changes: mongoose.Schema.Types.Mixed, // Store changed fields for updates
    reason: String,
    status: {
      type: String,
      enum: ["SUCCESS", "FAILED"],
      default: "SUCCESS"
    },
    errorMessage: String,
    metadata: mongoose.Schema.Types.Mixed // Additional data
  },
  { timestamps: true }
);

userManagementAuditSchema.index({ targetEmployeeId: 1 });
userManagementAuditSchema.index({ performedByEmployeeId: 1 });
userManagementAuditSchema.index({ action: 1 });
userManagementAuditSchema.index({ createdAt: -1 });

const UserManagementAudit = mongoose.model("UserManagementAudit", userManagementAuditSchema);
// Utility function to detect changes between objects
function detectChanges(oldObj, newObj, fieldsToTrack) {
  const changes = {};

  fieldsToTrack.forEach(field => {
    if (field in oldObj || field in newObj) {
      const oldVal = oldObj[field];
      const newVal = newObj[field];

      // Handle arrays
      if (Array.isArray(oldVal) && Array.isArray(newVal)) {
        const oldSorted = [...oldVal].sort().join(',');
        const newSorted = [...newVal].sort().join(',');
        if (oldSorted !== newSorted) {
          changes[field] = {
            before: oldVal,
            after: newVal
          };
        }
      }
      // Handle objects
      else if (typeof oldVal === 'object' && oldVal !== null &&
        typeof newVal === 'object' && newVal !== null) {
        // Simple object comparison (for simple objects)
        if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
          changes[field] = {
            before: oldVal,
            after: newVal
          };
        }
      }
      // Handle primitive values
      else if (oldVal !== newVal) {
        changes[field] = {
          before: oldVal,
          after: newVal
        };
      }
    }
  });

  return changes;
}

// Helper to format changes for audit log
function formatChangesForAudit(changes) {
  const formatted = {};

  Object.keys(changes).forEach(key => {
    // For arrays, show count and summary
    if (Array.isArray(changes[key].before)) {
      formatted[key] = {
        before: `${changes[key].before.length} items: ${changes[key].before.slice(0, 3).join(', ')}${changes[key].before.length > 3 ? '...' : ''}`,
        after: `${changes[key].after.length} items: ${changes[key].after.slice(0, 3).join(', ')}${changes[key].after.length > 3 ? '...' : ''}`
      };
    }
    // For sensitive fields like email, mask part of it
    else if (key === 'email') {
      const maskEmail = (email) => {
        if (!email) return 'None';
        const [user, domain] = email.split('@');
        return `${user.substring(0, 2)}***@${domain}`;
      };
      formatted[key] = {
        before: maskEmail(changes[key].before),
        after: maskEmail(changes[key].after)
      };
    }
    // For other fields, show as is
    else {
      formatted[key] = {
        before: changes[key].before || 'None',
        after: changes[key].after || 'None'
      };
    }
  });

  return formatted;
}

// ================== USER EVENT TRACKING ==================
const userEventSchema = new mongoose.Schema({
  employeeId: String,
  eventType: String,
  pageUrl: String,
  elementId: String,
  elementType: String,
  ipAddress: String,
  userAgent: String,
  metadata: mongoose.Schema.Types.Mixed,
  timestamp: {
    type: Date,
    default: Date.now
  }
});

const UserEvent = mongoose.model("UserEvent", userEventSchema);

async function trackEvent(req, {
  eventType,
  pageUrl,
  elementId,
  elementType,
  metadata = {}
}) {
  try {
    const employeeId = req.user?.employeeId || req.body?.employeeId || "Unknown";

    const event = new UserEvent({
      employeeId,
      eventType,
      pageUrl,
      elementId,
      elementType,
      ipAddress: req.ip || req.connection.remoteAddress,
      userAgent: req.headers['user-agent'],
      metadata,
      timestamp: new Date()
    });

    await event.save();
    console.log(`📊 Event tracked: ${eventType} for ${employeeId}`);
    return event;
  } catch (err) {
    console.error("❌ Event tracking error:", err.message);
    // Don't throw - event tracking should not break the main flow
    return null;
  }
}

// ================== USER MANAGEMENT AUDIT LOGGER ==================
async function logUserManagementAudit({
  action,
  targetEmployeeId,
  performedByEmployeeId,
  performedByName,
  performedByRole,
  changes = {},
  reason = "",
  ipAddress = "",
  userAgent = "",
  status = "SUCCESS",
  errorMessage = ""
}) {
  try {
    // Format changes for better readability
    const formattedChanges = formatChangesForAudit(changes);

    const auditLog = new UserManagementAudit({
      action,
      targetEmployeeId,
      targetName: `${changes.userData?.name || ''}`.trim() || "Unknown User",
      performedByEmployeeId,
      performedByName: performedByName || "System",
      performedByRole: Array.isArray(performedByRole) ? performedByRole : [performedByRole || "SYSTEM"],
      ipAddress,
      userAgent,
      changes: formattedChanges,
      reason,
      status,
      errorMessage,
      metadata: {
        timestamp: new Date(),
        actionType: action,
        targetId: targetEmployeeId
      }
    });

    await auditLog.save();
    console.log(`📝 Audit logged: ${action} for ${targetEmployeeId} (${status})`);
    return auditLog;
  } catch (err) {
    console.error("❌ Audit log error:", err.message);

    // Fallback: log to console if database save fails
    console.log("🔴 Failed audit entry:", {
      action,
      targetEmployeeId,
      performedByEmployeeId,
      status,
      error: err.message
    });

    return null;
  }
}



async function createDefaultAdmin() {
  try {
    const exists = await Staff.findOne({ employeeId: "Admin" });
    if (exists) {
      return console.log("✅ Default Admin already exists");
    }

    const hashedPassword = await bcrypt.hash("Admin@12345", 10);

    await Staff.create({
      firstName: "Default",
      lastName: "Admin",
      departments: ["IT & SAP"],
      designation: "Manager",
      employeeId: "Admin",
      userRoles: ["Admin", "IT & SAP Head"],
      email: "Admin@example.com",
      password: hashedPassword,
      createdBy: "system",
      isActive: true,
      requiresPasswordReset: true
    });

    console.log("🎉 Default Admin created successfully!");

    // Log the creation
    await logUserManagementAudit({
      action: "USER_CREATE",
      targetEmployeeId: "Admin",
      performedByEmployeeId: "system",
      reason: "System default admin creation"
    });
  } catch (err) {
    console.error("❌ Error creating default admin:", err.message);
  }
}
// Connect mongoose and run
mongoose.connection.once("open", async () => {
  console.log("MongoDB connected, checking default admin...");
  await createDefaultAdmin();
});


// ================== REGISTER ==================
app.post("/api/register2", async (req, res) => {
  try {
    const {
      password,
      confirmPassword,
      employeeId,
      createdBy,
      departments,
      userRoles,
      ...rest
    } = req.body;

    // Add audit metadata
    const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
    const userAgent = req.headers['user-agent'] || '';

    // ... existing validation code ...

    // Check passwords
    if (!password || !confirmPassword) {
      return res
        .status(400)
        .json({ message: "Password and confirmPassword are required" });
    }

    if (password !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    // Check if employeeId exists
    const exists = await Staff.findOne({ employeeId });
    if (exists) {
      return res.status(409).json({ message: "Employee ID already exists" });
    }

    // Normalize departments
    const deptList = Array.isArray(departments)
      ? departments.map((d) => (typeof d === "string" ? d : d.value))
      : typeof departments === "string"
        ? departments.split(",").map((d) => d.trim())
        : [];

    // Normalize userRoles
    const rolesList = Array.isArray(userRoles)
      ? userRoles.map((r) => (typeof r === "string" ? r : r.value))
      : typeof userRoles === "string"
        ? userRoles.split(",").map((r) => r.trim())
        : [];

    // At least one role required
    if (!rolesList.length || rolesList.every((r) => !r)) {
      return res
        .status(400)
        .json({ message: "At least one user role is required" });
    }

    // Hash password
    const hashed = await bcrypt.hash(password, 10);

    // Create user
    const user = new Staff({
      ...rest,
      employeeId,
      departments: deptList,
      userRoles: rolesList,
      password: hashed,
      createdBy,
      isActive: true // ✅ New users are active by default
    });

    await user.save();

    // ✅ Log the user creation
    await logUserManagementAudit({
      action: "USER_CREATE",
      targetEmployeeId: employeeId,
      performedByEmployeeId: createdBy || "system",
      changes: {
        departments: deptList,
        roles: rolesList,
        designation: rest.designation
      },
      ipAddress,
      userAgent
    });

    return res.status(201).json({
      success: true,
      message: "User created successfully",
      user: {
        ...user.toObject(),
        password: undefined,
        activeToken: undefined
      }
    });
  } catch (err) {
    // Log failed creation
    await logUserManagementAudit({
      action: "USER_CREATE",
      targetEmployeeId: req.body.employeeId,
      performedByEmployeeId: req.body.createdBy || "system",
      status: "FAILED",
      errorMessage: err.message,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    return res.status(400).json({ message: err.message });
  }
});

// ================== RATE LIMITING HELPER ==================
const loginAttempts = new Map(); // Track failed login attempts by IP

function isRateLimited(ip) {
  const now = Date.now();
  const RATE_LIMIT_WINDOW = 15 * 60 * 1000; // 15 minutes
  const MAX_ATTEMPTS = 5;

  if (!loginAttempts.has(ip)) {
    return false;
  }

  const attempts = loginAttempts.get(ip).filter(time => now - time < RATE_LIMIT_WINDOW);
  return attempts.length >= MAX_ATTEMPTS;
}

function recordFailedAttempt(ip) {
  const now = Date.now();
  if (!loginAttempts.has(ip)) {
    loginAttempts.set(ip, []);
  }
  loginAttempts.get(ip).push(now);
}

function clearFailedAttempts(ip) {
  loginAttempts.delete(ip);
}

app.post("/api/login2", async (req, res) => {
  const { employeeId, password } = req.body;
  const ip = req.ip;
  const userAgent = req.headers["user-agent"];

  const MAX_FAILED_ATTEMPTS = 3;
  const LOCKOUT_MINUTES = 15;
  const AUTO_RESET_MINUTES = 30;

  try {
    // 🚨 RATE LIMIT (429)
    if (isRateLimited(ip)) {
      await logUserManagementAudit({
        action: "LOGIN",
        targetEmployeeId: employeeId || "unknown",
        performedByEmployeeId: employeeId || "unknown",
        status: "FAILED",
        reason: "Rate limit exceeded",
        ipAddress: ip,
        userAgent
      });

      return sendError(res, 429, {
        code: "RATE_LIMIT",
        message: "Too many login attempts",
        ui: {
          type: "rate",
          subText: "Please wait a few minutes before trying again"
        }
      });
    }

    if (!employeeId || !password) {
      return sendError(res, 400, {
        code: "MISSING_FIELDS",
        message: "Employee ID and password are required",
        ui: { type: "error" }
      });
    }

    // 🔍 FIND USER
    const employee = await Staff.findOne({ employeeId: employeeId.trim() });

    if (!employee) {
      await logUserManagementAudit({
        action: "LOGIN",
        targetEmployeeId: employeeId,
        performedByEmployeeId: employeeId,
        status: "FAILED",
        reason: "Employee ID not found",
        ipAddress: ip,
        userAgent
      });

      return sendError(res, 400, {
        code: "INVALID_CREDENTIALS",
        message: "Invalid Employee ID or password",
        ui: { type: "error" }
      });
    }

    // 🔄 AUTO RESET FAILED ATTEMPTS
    if (
      employee.failedLoginAttempts > 0 &&
      employee.lastFailedAttempt &&
      Date.now() - employee.lastFailedAttempt > AUTO_RESET_MINUTES * 60000
    ) {
      employee.failedLoginAttempts = 0;
      employee.lockoutUntil = null;
      employee.lastFailedAttempt = null;
      await employee.save();
    }

    // 🔒 ACCOUNT LOCKED
    if (employee.lockoutUntil && employee.lockoutUntil > new Date()) {
      const minutesLeft = Math.ceil(
        (employee.lockoutUntil - new Date()) / 60000
      );

      await logUserManagementAudit({
        action: "LOGIN",
        targetEmployeeId: employee.employeeId,
        performedByEmployeeId: employee.employeeId,
        status: "FAILED",
        reason: `Account locked (${minutesLeft} min remaining)`,
        ipAddress: ip,
        userAgent
      });

      return sendError(res, 423, {
        code: "ACCOUNT_LOCKED",
        message: "Account temporarily locked",
        ui: {
          type: "locked",
          lockedUntil: employee.lockoutUntil,
          timeLeftMinutes: minutesLeft,
          subText: `Try again after ${minutesLeft} minutes`
        }
      });
    }

    // 🚫 DEACTIVATED
    if (!employee.isActive) {
      await logUserManagementAudit({
        action: "LOGIN",
        targetEmployeeId: employee.employeeId,
        performedByEmployeeId: employee.employeeId,
        status: "FAILED",
        reason: "Account deactivated",
        ipAddress: ip,
        userAgent
      });

      return sendError(res, 403, {
        code: "ACCOUNT_DEACTIVATED",
        message: "Account is deactivated",
        ui: {
          type: "deactivated",
          subText: "Please contact administrator"
        }
      });
    }

    // 🔑 PASSWORD CHECK
    const isMatch = await bcrypt.compare(password, employee.password);

    if (!isMatch) {
      // Record failed attempt for IP-level rate limiting
      recordFailedAttempt(ip);

      employee.failedLoginAttempts += 1;
      employee.lastFailedAttempt = new Date();

      let remaining = MAX_FAILED_ATTEMPTS - employee.failedLoginAttempts;

      if (employee.failedLoginAttempts >= MAX_FAILED_ATTEMPTS) {
        employee.lockoutUntil = new Date(
          Date.now() + LOCKOUT_MINUTES * 60000
        );
        remaining = 0;
      }

      await employee.save();

      await logUserManagementAudit({
        action: "LOGIN",
        targetEmployeeId: employee.employeeId,
        performedByEmployeeId: employee.employeeId,
        status: "FAILED",
        reason: `Invalid password (${employee.failedLoginAttempts}/${MAX_FAILED_ATTEMPTS})`,
        ipAddress: ip,
        userAgent,
        metadata: {
          attemptsRemaining: remaining,
          willLock: remaining === 0
        }
      });

      return sendError(res, 400, {
        code: "INVALID_CREDENTIALS",
        message: "Invalid Employee ID or password",
        ui: {
          type: "error",
          attemptsRemaining: remaining,
          willLock: remaining === 0,
          subText:
            remaining > 0
              ? `${remaining} attempt(s) remaining`
              : `Account locked for ${LOCKOUT_MINUTES} minutes`
        }
      });
    }

    // 🔁 ACTIVE SESSION CHECK
    if (employee.activeToken) {
      try {
        jwt.verify(employee.activeToken, process.env.JWT_SECRET);

        await logUserManagementAudit({
          action: "LOGIN",
          targetEmployeeId: employee.employeeId,
          performedByEmployeeId: employee.employeeId,
          status: "FAILED",
          reason: "Already logged in elsewhere",
          ipAddress: ip,
          userAgent
        });

        return sendError(res, 409, {
          code: "SESSION_EXISTS",
          message: "Already logged in elsewhere",
          ui: {
            type: "session",
            subText: "Please logout from other device or wait"
          }
        });
      } catch {
        // token expired → continue
      }
    }

    // ✅ SUCCESSFUL LOGIN
    // Clear IP-level rate limiting on successful login
    clearFailedAttempts(ip);

    employee.failedLoginAttempts = 0;
    employee.lockoutUntil = null;
    employee.lastFailedAttempt = null;

    const token = jwt.sign(
      {
        id: employee._id,
        employeeId: employee.employeeId,
        userRoles: employee.userRoles,
        roles: employee.userRoles,
        departments: employee.departments
      },
      process.env.JWT_SECRET,
      { expiresIn: "2h" }
    );

    employee.activeToken = token;
    await employee.save();

    // 📊 EVENT TRACKING
    await trackEvent(req, {
      eventType: "LOGIN",
      pageUrl: "/login2",
      elementId: "login-form",
      elementType: "FORM",
      metadata: {
        success: true,
        roles: employee.userRoles
      }
    });

    // 🧾 AUDIT SUCCESS
    await logUserManagementAudit({
      action: "LOGIN",
      targetEmployeeId: employee.employeeId,
      performedByEmployeeId: employee.employeeId,
      status: "SUCCESS",
      reason: "Login successful",
      ipAddress: ip,
      userAgent,
      metadata: {
        roles: employee.userRoles,
        departments: employee.departments
      }
    });

    return res.json({
      success: true,
      message: "Login successful",
      token,
      employeeId: employee.employeeId,
      userRoles: employee.userRoles,
      roles: employee.userRoles,
      departments: employee.departments,
      requiresPasswordReset: employee.requiresPasswordReset,
      firstName: employee.firstName,
      lastName: employee.lastName,
      isActive: employee.isActive
    });

  } catch (err) {
    console.error("LOGIN ERROR:", err);

    await logUserManagementAudit({
      action: "LOGIN",
      targetEmployeeId: employeeId || "unknown",
      performedByEmployeeId: employeeId || "unknown",
      status: "FAILED",
      reason: "Server error during login",
      errorMessage: err.message,
      ipAddress: ip,
      userAgent
    });

    return sendError(res, 500, {
      code: "SERVER_ERROR",
      message: "Internal server error",
      ui: {
        type: "server",
        subText: "Please try again later"
      }
    });
  }
});

// ================== LOGOUT ==================

app.post("/api/logout2", async (req, res) => {
  const { employeeId } = req.body;
  try {
    const employee = await Staff.findOne({ employeeId });
    if (!employee) {
      return res.status(404).json({ error: "Employee not found" });
    }

    employee.activeToken = null;
    await employee.save();

    // Log logout
    await logUserManagementAudit({
      action: "LOGOUT",
      targetEmployeeId: employeeId,
      performedByEmployeeId: employeeId,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });


    // Track logout event
    await trackEvent(req, {
      eventType: 'LOGOUT',
      pageUrl: '/logout',
      elementId: 'logout-button',
      elementType: 'BUTTON'
    });

    // End session
    const sessionId = req.cookies?.sessionId || req.headers['x-session-id'];
    if (sessionId) {
      await endSession(sessionId);
    }

    res.status(200).json({ message: "Logout successful" });
  } catch (err) {
    console.error("Logout error:", err);
    res.status(500).json({ error: "Logout failed" });
  }
});


// Unlock a user account (admin only)
app.post('/api/staff/:employeeId/unlock', authenticateToken, async (req, res) => {
  // Check if user has admin privileges
  if (!req.user.userRoles.includes('Admin')) {
    return res.status(403).json({ error: 'Unauthorized' });
  }

  const employee = await Staff.findOne({ employeeId: req.params.employeeId });
  if (!employee) return res.status(404).json({ error: 'User not found' });

  employee.failedLoginAttempts = 0;
  employee.lockoutUntil = null;
  employee.lastFailedAttempt = null;
  await employee.save();

  // Log the unlock action
  await logUserManagementAudit({
    action: "UNLOCK_ACCOUNT",
    targetEmployeeId: employee.employeeId,
    performedByEmployeeId: req.user.employeeId,
    reason: "Account unlocked by administrator",
    ipAddress: req.ip,
    userAgent: req.headers['user-agent']
  });

  res.json({ success: true, message: 'Account unlocked successfully' });
});

// Check lockout status (admin only)
app.get('/api/staff/:employeeId/lock-status', authenticateToken, async (req, res) => {
  if (!req.user.userRoles.includes('Admin')) {
    return res.status(403).json({ error: 'Unauthorized' });
  }

  const employee = await Staff.findOne({ employeeId: req.params.employeeId });
  if (!employee) return res.status(404).json({ error: 'User not found' });

  res.json({
    employeeId: employee.employeeId,
    failedLoginAttempts: employee.failedLoginAttempts,
    lockoutUntil: employee.lockoutUntil,
    isLocked: employee.lockoutUntil && employee.lockoutUntil > new Date(),
    lastFailedAttempt: employee.lastFailedAttempt
  });
});
// ================== ACTIVATE/DEACTIVATE USER ==================
app.put("/api/staff/:employeeId/activate", authenticateToken, async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { reason } = req.body;
    const performedBy = req.user.employeeId;

    const user = await Staff.findOne({ employeeId });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (user.isActive) {
      return res.status(400).json({ error: "User is already active" });
    }

    // Activate user
    user.isActive = true;
    user.deactivationInfo = undefined;
    user.activeToken = null; // Clear any existing token
    await user.save();

    // Log activation
    await logUserManagementAudit({
      action: "ACTIVATE_USER",
      targetEmployeeId: employeeId,
      performedByEmployeeId: performedBy,
      reason: reason || "User activated by admin",
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    res.json({
      success: true,
      message: "User activated successfully",
      user: {
        employeeId: user.employeeId,
        name: `${user.firstName} ${user.lastName}`,
        isActive: user.isActive
      }
    });
  } catch (err) {
    console.error("Activation error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

app.put("/api/staff/:employeeId/deactivate", authenticateToken, async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { reason } = req.body;
    const performedBy = req.user.employeeId;

    const user = await Staff.findOne({ employeeId });
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    if (!user.isActive) {
      return res.status(400).json({ error: "User is already deactivated" });
    }

    // Prevent deactivation of self
    if (employeeId === performedBy) {
      return res.status(400).json({ error: "You cannot deactivate your own account" });
    }

    // Deactivate user
    user.isActive = false;
    user.deactivationInfo = {
      deactivatedAt: new Date(),
      deactivatedBy: performedBy,
      deactivatedReason: reason
    };
    user.activeToken = null; // Force logout
    await user.save();

    // Log deactivation
    await logUserManagementAudit({
      action: "DEACTIVATE_USER",
      targetEmployeeId: employeeId,
      performedByEmployeeId: performedBy,
      reason: reason || "User deactivated by admin",
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    res.json({
      success: true,
      message: "User deactivated successfully",
      user: {
        employeeId: user.employeeId,
        name: `${user.firstName} ${user.lastName}`,
        isActive: user.isActive,
        deactivatedAt: user.deactivationInfo.deactivatedAt
      }
    });
  } catch (err) {
    console.error("Deactivation error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Force logout endpoint (for admins)
app.post("/api/staff/:employeeId/force-logout", authenticateToken, async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { reason } = req.body;
    const performedBy = req.user.employeeId;

    const employee = await Staff.findOne({ employeeId });
    if (!employee) {
      return res.status(404).json({ error: "Employee not found" });
    }

    employee.activeToken = null;
    await employee.save();

    // Log force logout
    await logUserManagementAudit({
      action: "FORCE_LOGOUT",
      targetEmployeeId: employeeId,
      performedByEmployeeId: performedBy,
      reason: reason || "Force logout by administrator",
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    res.status(200).json({
      success: true,
      message: "User has been logged out from all sessions"
    });
  } catch (err) {
    console.error("Force logout error:", err);
    res.status(500).json({ error: "Force logout failed" });
  }
});

app.post(
  "/api/staff/bulk-upload",
  authenticateToken,
  upload.single("file"),
  async (req, res) => {
    try {
      // ... existing bulk upload code ...
      if (!req.file) return res.status(400).json({ error: "No file uploaded" });

      const workbook = xlsx.readFile(req.file.path);
      const rows = xlsx.utils.sheet_to_json(
        workbook.Sheets[workbook.SheetNames[0]]
      );
      const insertedUsers = [];
      const skippedUsers = [];
      const errors = [];

      for (const [index, row] of rows.entries()) {
        try {
          const firstName = (row["First Name"] || "").trim();
          const secondName = (row["Middle Name"] || "").trim();
          const lastName = (row["Last Name"] || "").trim();
          const department = (
            row["Department(s)"] ||
            row["Department"] ||
            ""
          ).trim();
          const designation = (row["Designation"] || "").trim();
          const employeeId = (row["Employee ID"] || "").trim();
          const userRole = (
            row["User Role(s)"] ||
            row["User Role"] ||
            ""
          ).trim();
          const email = (row["Email"] || "").trim() || null;
          const password = (row["Password"] || "").trim();
          const confirmPassword = (row["Confirm Password"] || "").trim();

          if (
            !firstName ||
            !lastName ||
            !department ||
            !designation ||
            !employeeId ||
            !userRole ||
            !password
          ) {
            skippedUsers.push({
              row: index + 2,
              reason: "Missing required fields",
            });
            continue;
          }

          const exists = await Staff.findOne({ employeeId });
          if (exists) {
            skippedUsers.push({
              row: index + 2,
              reason: "Duplicate Employee ID",
            });
            continue;
          }

          if (password !== confirmPassword) {
            skippedUsers.push({ row: index + 2, reason: "Password mismatch" });
            continue;
          }

          const hashedPassword = await bcrypt.hash(password, 10);
          const departments = department.split(",").map((d) => d.trim());
          const userRoles = userRole.split(",").map((r) => r.trim());

          const newStaff = new Staff({
            firstName,
            secondName,
            lastName,
            departments,
            designation,
            employeeId,
            userRoles,
            email,
            password: hashedPassword,
            createdBy: req.user?.employeeId || "bulk-upload",
          });

          await newStaff.save();
          insertedUsers.push(employeeId);
        } catch (err) {
          errors.push({ row: index + 2, error: err.message });
        }
      }

      fs.unlinkSync(req.file.path);
      res.json({
        success: true,
        inserted: insertedUsers.length,
        skipped: skippedUsers.length,
        skippedUsers,
        errors,
      });
      // Log bulk upload action
      await logUserManagementAudit({
        action: "BULK_UPLOAD",
        targetEmployeeId: "MULTIPLE",
        performedByEmployeeId: req.user?.employeeId || "unknown",
        changes: {
          inserted: insertedUsers.length,
          skipped: skippedUsers.length,
          totalRows: rows.length
        },
        reason: `Bulk upload from file: ${req.file.originalname}`,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
      });

      res.json({
        success: true,
        inserted: insertedUsers.length,
        skipped: skippedUsers.length,
        skippedUsers,
        errors,
        summary: {
          totalRows: rows.length,
          successRate: ((insertedUsers.length / rows.length) * 100).toFixed(2) + '%'
        }
      });
    } catch (err) {
      res.status(500).json({ error: "Server error during bulk upload" });
    }
  }
);

// ================== USER MANAGEMENT AUDIT ENDPOINTS ==================

// Get audit logs for specific user
app.get("/api/user-audit/:employeeId", authenticateToken, async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { action, limit = 100 } = req.query;

    let filter = {
      $or: [
        { targetEmployeeId: employeeId },
        { performedByEmployeeId: employeeId }
      ]
    };

    if (action) filter.action = action;

    const logs = await UserManagementAudit.find(filter)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    res.json({
      success: true,
      logs,
      userActions: logs.filter(log => log.performedByEmployeeId === employeeId),
      userTargeted: logs.filter(log => log.targetEmployeeId === employeeId)
    });
  } catch (err) {
    console.error("Failed to fetch user audit:", err);
    res.status(500).json({ error: "Failed to fetch user audit logs" });
  }
});

// Get statistics for dashboard
app.get("/api/user-audit/stats", authenticateToken, async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const stats = await UserManagementAudit.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: "$action",
          count: { $sum: 1 },
          lastPerformed: { $max: "$createdAt" }
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    const dailyStats = await UserManagementAudit.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            action: "$action"
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { "_id.date": -1 }
      }
    ]);

    res.json({
      success: true,
      stats,
      dailyStats,
      period: `${days} days`
    });
  } catch (err) {
    console.error("Failed to fetch audit stats:", err);
    res.status(500).json({ error: "Failed to fetch audit statistics" });
  }
});

// ================== USER MANAGEMENT AUDIT ENDPOINTS ==================

// Get all user management audit logs (with filters)
app.get("/api/user-audit", authenticateToken, async (req, res) => {
  try {
    const {
      action,
      targetEmployeeId,
      performedByEmployeeId,
      startDate,
      endDate,
      page = 1,
      limit = 50
    } = req.query;

    let filter = {};

    if (action) filter.action = action;
    if (targetEmployeeId) filter.targetEmployeeId = targetEmployeeId;
    if (performedByEmployeeId) filter.performedByEmployeeId = performedByEmployeeId;

    // Date range filter
    if (startDate || endDate) {
      filter.createdAt = {};
      if (startDate) filter.createdAt.$gte = new Date(startDate);
      if (endDate) filter.createdAt.$lte = new Date(endDate);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [logs, total] = await Promise.all([
      UserManagementAudit.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(parseInt(limit)),
      UserManagementAudit.countDocuments(filter)
    ]);

    res.json({
      success: true,
      logs,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });
  } catch (err) {
    console.error("Failed to fetch user audit logs:", err);
    res.status(500).json({ error: "Failed to fetch audit logs" });
  }
});

// Get audit logs for specific user
app.get("/api/user-audit/:employeeId", authenticateToken, async (req, res) => {
  try {
    const { employeeId } = req.params;
    const { action, limit = 100 } = req.query;

    let filter = {
      $or: [
        { targetEmployeeId: employeeId },
        { performedByEmployeeId: employeeId }
      ]
    };

    if (action) filter.action = action;

    const logs = await UserManagementAudit.find(filter)
      .sort({ createdAt: -1 })
      .limit(parseInt(limit));

    res.json({
      success: true,
      logs,
      userActions: logs.filter(log => log.performedByEmployeeId === employeeId),
      userTargeted: logs.filter(log => log.targetEmployeeId === employeeId)
    });
  } catch (err) {
    console.error("Failed to fetch user audit:", err);
    res.status(500).json({ error: "Failed to fetch user audit logs" });
  }
});

// Get statistics for dashboard
app.get("/api/user-audit/stats", authenticateToken, async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));

    const stats = await UserManagementAudit.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: "$action",
          count: { $sum: 1 },
          lastPerformed: { $max: "$createdAt" }
        }
      },
      {
        $sort: { count: -1 }
      }
    ]);

    const dailyStats = await UserManagementAudit.aggregate([
      {
        $match: {
          createdAt: { $gte: startDate }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            action: "$action"
          },
          count: { $sum: 1 }
        }
      },
      {
        $sort: { "_id.date": -1 }
      }
    ]);
    res.json({
      success: true,
      stats,
      dailyStats,
      period: `${days} days`
    });
  } catch (err) {
    console.error("Failed to fetch audit stats:", err);
    res.status(500).json({ error: "Failed to fetch audit statistics" });
  }
});

// Get all staff (with optional active filter)
app.get("/api/staff", authenticateToken, async (req, res) => {
  try {
    const { status } = req.query; // 'active', 'inactive', or undefined for all
    let filter = {};

    if (status === 'active') {
      filter.isActive = true;
    } else if (status === 'inactive') {
      filter.isActive = false;
    }

    const users = await Staff.find(filter).select("-password -activeToken");
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch staff" });
  }
});



// Get active staff only (for dropdowns, etc.)
app.get("/api/staff/active", authenticateToken, async (req, res) => {
  try {
    const users = await Staff.find({ isActive: true })
      .select("employeeId firstName secondName lastName email designation departments userRoles")
      .sort({ firstName: 1 });
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch active staff" });
  }
});

// Get staff with deactivation info
app.get("/api/staff/:employeeId/full", authenticateToken, async (req, res) => {
  const empId = req.params.employeeId.trim();
  const employee = await Staff.findOne({
    employeeId: new RegExp(`^${empId}$`, "i"),
  }).select("-password -activeToken");

  if (!employee) return res.status(404).json({ error: "Employee not found" });
  res.json(employee);
});


app.put("/api/staff/:employeeId/update-password", async (req, res) => {
  const { employeeId } = req.params;
  const { newPassword } = req.body;

  // Validate input
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({
      error: "Password must be at least 6 characters long.",
    });
  }

  try {
    // Find the employee
    const employee = await Staff.findOne({ employeeId: employeeId.trim() });
    if (!employee) {
      return res.status(404).json({ error: "Employee not found." });
    }

    // Hash the new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);

    // Update password, disable reset requirement, and clear active token
    const updatedEmployee = await Staff.findOneAndUpdate(
      { employeeId: employeeId.trim() },
      {
        $set: {
          password: hashedPassword,
          requiresPasswordReset: false,
          activeToken: null,
        },
      },
      { new: true }
    );

    // Get performer info (who is changing the password)
    // Check if this is a self-password change or admin-initiated
    let performedByEmployeeId = employeeId;
    let performer = await Staff.findOne({ employeeId: performedByEmployeeId });
    let performerName = performer ?
      `${performer.firstName} ${performer.lastName}` :
      "System";

    // Try to get requester from headers or token (if available)
    try {
      const authHeader = req.headers['authorization'];
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.split(' ')[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        if (decoded.employeeId && decoded.employeeId !== employeeId) {
          // Someone else is changing this user's password
          performedByEmployeeId = decoded.employeeId;
          performer = await Staff.findOne({ employeeId: performedByEmployeeId });
          performerName = performer ?
            `${performer.firstName} ${performer.lastName}` :
            "Admin";
        }
      }
    } catch (tokenErr) {
      // Token not present or invalid, use the employeeId itself
      console.log("No valid token found, assuming self-password change");
    }

    // Log the password change action
    await logUserManagementAudit({
      action: "CHANGE_PASSWORD",
      targetEmployeeId: employeeId,
      performedByEmployeeId: performedByEmployeeId,
      changes: {
        passwordChanged: true,
        requiresPasswordReset: true,
        tokenCleared: true
      },
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress,
      userAgent: req.headers['user-agent'] || '',
      reason: `Password changed ${performedByEmployeeId === employeeId ? 'by user' : 'by admin'}`,
      status: "SUCCESS"
    });

    console.log(`✅ Password changed and token cleared for ${employeeId}`);
    console.log(`📝 CHANGE_PASSWORD audit logged for ${employeeId}`);

    // Return success response (ONLY ONE RESPONSE!)
    res.status(200).json({
      success: true,
      message: `Password updated successfully. Please log in again.`,
      employee: {
        employeeId: updatedEmployee.employeeId,
        firstName: updatedEmployee.firstName,
        lastName: updatedEmployee.lastName,
        requiresPasswordReset: updatedEmployee.requiresPasswordReset,
        isActive: updatedEmployee.isActive
      }
    });

  } catch (err) {
    console.error("Password update error:", err);

    // Log failed attempt
    await logUserManagementAudit({
      action: "CHANGE_PASSWORD",
      targetEmployeeId: employeeId,
      performedByEmployeeId: req.user?.employeeId || employeeId || "unknown",
      status: "FAILED",
      errorMessage: err.message,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    res.status(500).json({
      error: "Internal server error.",
      details: err.message
    });
  }
});



app.get("/api/staff/universal", async (req, res) => {
  const users = await Staff.find({ isActive: true }).select("-password -activeToken");
  res.json(users);
});

app.get("/api/staff/:employeeId", async (req, res) => {
  const empId = req.params.employeeId.trim();
  const employee = await Staff.findOne({
    employeeId: new RegExp(`^${empId}$`, "i"),
  }).select("-password -activeToken");
  if (!employee) return res.status(404).json({ error: "Employee not found" });
  res.json(employee);
});

app.get("/api/hods/:department", async (req, res) => {
  try {
    // ✅ Decode URL-encoded department name (handles special characters like "&" in "F&A")
    const department = decodeURIComponent(req.params.department).trim();

    if (!department) {
      return res.status(400).json({ message: "Department is required" });
    }

    // Fetch by checking if department exists inside array
    const hodList = await Staff.find({
      departments: { $in: [department] }, // FIX #1
      userRoles: { $exists: true },
      isActive: true,
    })
      .lean()
      .select("firstName lastName email userRoles departments designation");

    // Accept any role with "Head", "HOD", "Dept Head", etc.
    const filtered = hodList.filter(
      (user) =>
        Array.isArray(user.userRoles) &&
        user.userRoles.some(
          (role) => /(head|hod)/i.test(role) // FIX #2 — universal role detection
        )
    );

    if (filtered.length === 0) {
      return res.status(404).json({
        message: `No HOD found for department: ${department}`,
        hods: [],
      });
    }

    const formatted = filtered.map((u) => ({
      name: `${u.firstName} ${u.lastName}`,
      email: u.email,
      role: u.userRoles.join(", "),
      designation: u.designation,
      departments: u.departments,
    }));

    res.json(formatted);
  } catch (err) {
    console.error("🔥 HOD fetch error:", err);
    res.status(500).json({ message: "Server error fetching HODs" });
  }
});
// ================== UPDATE & DELETE ==================
app.put("/api/staff/:id", authenticateToken, async (req, res) => {
  try {
    const { password, confirmPassword, ...rest } = req.body;

    // Validate passwords if provided
    if (password) {
      if (!confirmPassword) {
        return res.status(400).json({ error: "Confirm password is required" });
      }
      if (password !== confirmPassword) {
        return res.status(400).json({ error: "Passwords do not match" });
      }
    }

    // Get the user before update to track changes
    const userBeforeUpdate = await Staff.findById(req.params.id);
    if (!userBeforeUpdate) {
      return res.status(404).json({ error: "User not found" });
    }

    const updateData = { ...rest };

    // Parse string fields to arrays if needed
    if (typeof rest.departments === "string") {
      updateData.departments = rest.departments.split(",").map((d) => d.trim());
    }

    if (typeof rest.userRoles === "string") {
      updateData.userRoles = rest.userRoles.split(",").map((r) => r.trim());
    }

    // Hash password if provided
    if (password) {
      updateData.password = await bcrypt.hash(password, 10);
    }

    // Perform the update
    const updated = await Staff.findByIdAndUpdate(req.params.id, updateData, {
      new: true,
    }).select("-password -activeToken");

    if (!updated) {
      return res.status(404).json({ error: "User not found" });
    }

    // Track changes for audit log
    const changes = {};

    // Track field changes
    const fieldsToTrack = ['firstName', 'lastName', 'secondName', 'designation', 'email', 'departments', 'userRoles'];

    fieldsToTrack.forEach(field => {
      if (Array.isArray(userBeforeUpdate[field]) && Array.isArray(updated[field])) {
        // For array fields, check if they're different
        const beforeStr = userBeforeUpdate[field].sort().join(',');
        const afterStr = updated[field].sort().join(',');
        if (beforeStr !== afterStr) {
          changes[field] = {
            before: userBeforeUpdate[field],
            after: updated[field]
          };
        }
      } else if (userBeforeUpdate[field] !== updated[field]) {
        // For regular fields
        changes[field] = {
          before: userBeforeUpdate[field],
          after: updated[field]
        };
      }
    });

    // Track password change separately
    if (password) {
      changes.password = { changed: true };
    }

    // Log user update action
    await logUserManagementAudit({
      action: "UPDATE_USER",
      targetEmployeeId: updated.employeeId,
      performedByEmployeeId: req.user.employeeId,
      performedByName: req.user.name || `${req.user.firstName} ${req.user.lastName}`,
      performedByRole: req.user.userRoles || [],
      changes: changes,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress,
      userAgent: req.headers['user-agent'] || '',
      reason: `User profile updated`,
      status: "SUCCESS"
    });

    console.log(`✅ User updated: ${updated.employeeId} by ${req.user.employeeId}`);

    res.json({
      success: true,
      message: "User updated successfully",
      user: updated
    });

  } catch (err) {
    console.error("User update error:", err);

    // Log failed update attempt
    await logUserManagementAudit({
      action: "UPDATE_USER",
      targetEmployeeId: req.params.id,
      performedByEmployeeId: req.user?.employeeId || "unknown",
      status: "FAILED",
      errorMessage: err.message,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    res.status(500).json({
      error: "Internal server error",
      details: err.message
    });
  }
});

app.delete("/api/staff/:id", authenticateToken, async (req, res) => {
  try {
    // Get the user before deletion for audit log
    const userToDelete = await Staff.findById(req.params.id);
    if (!userToDelete) {
      return res.status(404).json({ error: "User not found" });
    }

    // Prevent self-deletion
    if (userToDelete.employeeId === req.user.employeeId) {
      return res.status(400).json({
        error: "You cannot delete your own account"
      });
    }

    // Log user deletion action BEFORE actual deletion
    await logUserManagementAudit({
      action: "DELETE_USER",
      targetEmployeeId: userToDelete.employeeId,
      performedByEmployeeId: req.user.employeeId,
      performedByName: req.user.name || `${req.user.firstName} ${req.user.lastName}`,
      performedByRole: req.user.userRoles || [],
      changes: {
        userData: {
          name: `${userToDelete.firstName} ${userToDelete.lastName}`,
          email: userToDelete.email,
          departments: userToDelete.departments,
          roles: userToDelete.userRoles,
          designation: userToDelete.designation,
          isActive: userToDelete.isActive
        }
      },
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress,
      userAgent: req.headers['user-agent'] || '',
      reason: `User account deleted`,
      status: "SUCCESS"
    });

    // Perform the deletion
    const deleted = await Staff.findByIdAndDelete(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: "User not found" });
    }

    console.log(`🗑️ User deleted: ${userToDelete.employeeId} by ${req.user.employeeId}`);

    res.json({
      success: true,
      message: "User deleted successfully",
      deletedUser: {
        employeeId: userToDelete.employeeId,
        name: `${userToDelete.firstName} ${userToDelete.lastName}`
      }
    });

  } catch (err) {
    console.error("User deletion error:", err);

    // Log failed deletion attempt
    await logUserManagementAudit({
      action: "DELETE_USER",
      targetEmployeeId: req.params.id,
      performedByEmployeeId: req.user?.employeeId || "unknown",
      status: "FAILED",
      errorMessage: err.message,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent']
    });

    res.status(500).json({
      error: "Internal server error",
      details: err.message
    });
  }
});


cron.schedule("*/3 * * * *", async () => {
  try {
    // Find all employees who have an active token
    const employees = await Staff.find({ activeToken: { $ne: null } });

    if (employees.length === 0) {
      console.log("No active tokens to clear");
      return;
    }

    // Loop through each employee and clear the activeToken
    for (const employee of employees) {
      employee.activeToken = null;
      await employee.save();
      console.log(`Cleared active token for employee: ${employee.employeeId}`);
    }

    console.log("All active tokens cleared");
  } catch (err) {
    console.error("Error clearing tokens:", err);
  }
});

// ================== CHANGE PASSWORD ==================
app.put("/api/staff/:id/change-password", authenticateToken, async (req, res) => {
  try {


    const { id } = req.params;
    const { newPassword, confirmPassword, currentPassword, reason } = req.body;

    // Validate input
    if (!newPassword || !confirmPassword) {
      return res
        .status(400)
        .json({ message: "Both newPassword and confirmPassword are required" });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }

    // Optional: enforce password rules (at least 8 chars, 1 letter, 1 number, 1 special)
    const passwordRegex =
      /^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;
    if (!passwordRegex.test(newPassword)) {
      return res.status(400).json({
        message:
          "Password must be at least 8 characters, include a number, a letter, and a special character",
      });
    }

    // Find user
    const user = await Staff.findById(id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Check if user is active
    if (!user.isActive) {
      return res.status(403).json({
        message: "Cannot change password for inactive account"
      });
    }

    // Check if current password is required (for self-password change)
    const isSelfChange = req.user?.employeeId === user.employeeId;

    if (isSelfChange) {
      // For self-password change, require current password
      if (!currentPassword) {
        return res.status(400).json({
          message: "Current password is required to change your own password"
        });
      }

      // Verify current password
      const isCurrentPasswordValid = await bcrypt.compare(currentPassword, user.password);
      if (!isCurrentPasswordValid) {
        // Log failed password change attempt
        await logUserManagementAudit({
          action: "CHANGE_PASSWORD",
          targetEmployeeId: user.employeeId,
          performedByEmployeeId: req.user?.employeeId,
          performedByName: req.user?.name || "User",
          performedByRole: req.user?.userRoles || [],
          status: "FAILED",
          errorMessage: "Current password is incorrect",
          ipAddress: req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress,
          userAgent: req.headers['user-agent'] || '',
          reason: "Failed password change - incorrect current password",
          changes: {
            attempt: "self-change",
            validationFailed: true
          }
        });

        return res.status(400).json({
          message: "Current password is incorrect"
        });
      }

      // Check if new password is same as current
      const isSamePassword = await bcrypt.compare(newPassword, user.password);
      if (isSamePassword) {
        return res.status(400).json({
          message: "New password cannot be the same as current password"
        });
      }
    } else {
      // For admin changing another user's password
      // Check if admin has permission
      const hasPermission = canManageUsers(req.user?.userRoles || []);
      if (!hasPermission) {
        return res.status(403).json({
          message: "You don't have permission to change other users' passwords"
        });
      }
    }

    // Hash new password
    const hashed = await bcrypt.hash(newPassword, 10);

    // Get old password hash for audit (first 10 chars only for security)
    const oldPasswordHash = user.password.substring(0, 10) + "...";

    // Update user with new password
    user.password = hashed;
    user.requiresPasswordReset = true;
    user.activeToken = null; // Clear active token to force re-login

    await user.save();

    // Log successful password change
    await logUserManagementAudit({
      action: "CHANGE_PASSWORD",
      targetEmployeeId: user.employeeId,
      performedByEmployeeId: req.user?.employeeId || user.employeeId,
      performedByName: req.user?.name || `${user.firstName} ${user.lastName}`,
      performedByRole: req.user?.userRoles || user.userRoles,
      changes: {
        passwordChanged: true,
        passwordType: isSelfChange ? "self-change" : "admin-change",
        requiresPasswordReset: true,
        tokenCleared: true,
        oldPasswordHash: oldPasswordHash, // Store partial hash for reference
        newPasswordLength: newPassword.length
      },
      ipAddress: req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress,
      userAgent: req.headers['user-agent'] || '',
      reason: reason || (isSelfChange ? "User changed their own password" : "Admin changed user password"),
      status: "SUCCESS",
      metadata: {
        isSelfChange: isSelfChange,
        passwordStrength: getPasswordStrength(newPassword),
        changedAt: new Date()
      }
    });

    console.log(`✅ Password changed for ${user.employeeId} by ${req.user?.employeeId || "self"}`);


    return res.status(200).json({
      success: true,
      message: "Password changed successfully. User will need to login again.",
      requiresReauthentication: true,
      user: {
        employeeId: user.employeeId,
        name: `${user.firstName} ${user.lastName}`,
        email: user.email,
        requiresPasswordReset: user.requiresPasswordReset
      }
    });

  } catch (err) {
    console.error("Password change error:", err);

    // Log failed password change attempt
    try {
      await logUserManagementAudit({
        action: "CHANGE_PASSWORD",
        targetEmployeeId: req.params.id,
        performedByEmployeeId: req.user?.employeeId || "unknown",
        status: "FAILED",
        errorMessage: err.message,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent'],
        reason: "Server error during password change"
      });
    } catch (auditErr) {
      console.error("Failed to log failed audit:", auditErr);
    }

    return res.status(500).json({
      message: "Server error",
      error: err.message
    });
  }
});

// Helper function to assess password strength
function getPasswordStrength(password) {
  let score = 0;

  // Length check
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;

  // Complexity checks
  if (/[A-Z]/.test(password)) score++; // Has uppercase
  if (/[a-z]/.test(password)) score++; // Has lowercase
  if (/[0-9]/.test(password)) score++; // Has numbers
  if (/[^A-Za-z0-9]/.test(password)) score++; // Has special chars

  if (score >= 6) return "strong";
  if (score >= 4) return "medium";
  return "weak";
}


// Helper function to check if user can manage other users
function canManageUsers(userRoles) {
  if (!userRoles || !Array.isArray(userRoles)) return false;

  const managementRoles = [
    "Admin", "IT Admin", "IT & SAP Head"
  ];

  return userRoles.some(role =>
    managementRoles.includes(role) ||
    role.toLowerCase().includes('admin') ||
    role.toLowerCase().includes('head') ||
    role.toLowerCase().includes('manager')
  );
}


// --- Request Schema ---
const requestSchema = new mongoose.Schema(
  {
    firstName: String,
    secondName: String,
    lastName: String,
    department: { type: String, required: true },
    designation: String,
    employeeId: { type: String, required: true },
    requestNumber: { type: String, unique: true, index: true },

    // Access flags
    windowId: { type: Boolean, default: false },
    internetId: { type: Boolean, default: false },
    emailId: { type: Boolean, default: false },
    internalAccess: { type: Boolean, default: false },
    otherDomainAccess: { type: Boolean, default: false },
    mobileEmailAccess: { type: Boolean, default: false },

    folders: [
      {
        name: { type: String },
        read: { type: Boolean, default: false },
        write: { type: Boolean, default: false },
      },
    ],

    requesterEmpId: { type: String, required: true },
    requesterName: { type: String, required: true },
    requesterEmail: { type: String, required: true },

    requestDate: String,
    justification: String,

    hodEmployeeId: String,
    hodEmail: String,

    status: {
      type: String,
      enum: [
        "pending",
        "approved",
        "declined",
        "completed",
        "resubmitted",
        "onhold",
        "reverted",
      ],

      default: "pending",
    },
    currentStage: String,
    approvalStages: [
      {
        stage: String, // stage name like "IT & SAP Head"
        department: String,
        approverId: { type: String, default: null },
        status: { type: String, default: "pending" },
      },
    ],

    // Approvals
    hrApprovedBy: String,
    hrApprovedAt: Date,
    itApprovedBy: String,
    itApprovedAt: Date,
    managementApprovedBy: String,
    managementApprovedAt: Date,
    completedBy: String,
    completedAt: Date,
    assignedWindowsId: { type: String },
    assignedEmailId: { type: String },
    assignedInternetId: { type: String },
    modificationHistory: [
      {
        modifiedById: String, // employeeId of the modifier
        modifiedByName: String, // full name of the modifier
        role: String,
        changes: {
          old: Object,
          new: Object,
        },
        modifiedAt: { type: Date, default: Date.now },
      },
    ],
    remark: String,
    submittedAt: { type: Date, default: Date.now },

    holdBy: String,
    holdAt: Date,
    holdRemarks: String,

    // Revert-to-requester (edit with password from email)
    revertPassword: { type: String, default: null },
    revertedBy: String,
    revertedAt: Date,
    revertRemarks: String,

    // Local audit trail
    approvalHistory: [
      {
        stage: String,
        approverEmployeeId: String,
        approverName: String,
        approverRole: String,
        action: {
          type: String,
          enum: [
            "Submitted",
            "Approved",
            "Declined",
            "Completed",
            "Edited",
            "Resubmitted",
            "Modification",
            "Hold", // Add this
            "Resumed", // Add this for when hold is lifted
            "Reverted",
          ],
        },
        remarks: String,
        date: { type: Date, default: Date.now },
      },
    ],
    emailThreadId: String, // <-- stores the first email's messageId
  },
  { timestamps: true }
);

const Request = mongoose.model("Request", requestSchema);

// --- Helpers: find Head by department, HR & ADMIN, IT, Management ---
async function getHodByDepartment(department) {
  // department will be a single string passed from Request schema
  if (!department) return null;

  // Map department to expected Head role (optional role map)
  const roleMap = {
    "HR & ADMIN": "HR & ADMIN Head",
    "IT & SAP": "IT & SAP Head",
    Management: "Management",
  };

  const role = roleMap[department] || `${department} Head`;

  // ✅ Try to find a Head by matching in the userRoles array
  let head = await Staff.findOne({ userRoles: role, isActive: true });
  if (head) return head;

  // ✅ Fallback: find someone who belongs to the same department and has any role ending with "Head"
  head = await Staff.findOne({
    departments: department,
    userRoles: { $regex: /Head$/i },
    isActive: true,
  });

  return head || null;
}

// --- Build approval flow dynamically based on department ---
// folderOnly: Annexure-1 with only folder access (no Window/Internet/Email ID)
//   → Department Head → IT & SAP Head → IT Admin complete (skip HR & Management)
function isFolderOnlyAnnexure1(reqLike) {
  if (!reqLike) return false;
  const hasIdAccess = !!(
    reqLike.windowId ||
    reqLike.internetId ||
    reqLike.emailId
  );
  if (hasIdAccess) return false;
  const folders = Array.isArray(reqLike.folders) ? reqLike.folders : [];
  return folders.some(
    (f) => f && String(f.name || "").trim() && (f.read || f.write)
  );
}

// Check if designation is General Manager or above
function isGeneralManagerOrAbove(designation) {
  if (!designation || typeof designation !== "string") return false;
  const d = designation.trim().toLowerCase();

  // Assistant / Deputy General Manager are below General Manager
  if (
    d.includes("assistant general manager") ||
    d.includes("asst. general manager") ||
    d.includes("asst general manager") ||
    d.includes("deputy general manager") ||
    d.includes("dy. general manager") ||
    d.includes("dy general manager")
  ) {
    return false;
  }

  // General Manager, Senior General Manager, etc.
  if (
    d === "general manager" ||
    d === "senior general manager" ||
    d === "sr. general manager" ||
    d === "sr general manager" ||
    d.endsWith("general manager") ||
    d.includes("general manager") ||
    d === "gm" ||
    d === "sgm"
  ) {
    return true;
  }

  // AVP, VP, SVP, EVP, President, Director, CXO, etc.
  const highLevelPatterns = [
    /\bavp\b/i,
    /\bvp\b/i,
    /\bsvp\b/i,
    /\bevp\b/i,
    /vice\s*president/i,
    /president/i,
    /director/i,
    /\bceo\b/i,
    /\bcoo\b/i,
    /\bcfo\b/i,
    /\bcto\b/i,
    /\bcio\b/i,
    /\bmd\b/i,
  ];

  return highLevelPatterns.some((pattern) => pattern.test(d));
}

function approvalFlowForDepartment(department, options = {}) {
  if (!department) return [];

  const isGmOrAbove =
    options.isGmOrAbove === true ||
    isGeneralManagerOrAbove(options.designation);

  // If user designation is General Manager and above:
  // skip HOD approval, route directly to HR → IT → Management
  if (isGmOrAbove) {
    return ["HR & ADMIN Head", "IT & SAP Head", "Management"];
  }

  const folderOnly = !!options.folderOnly;

  if (folderOnly) {
    switch (department) {
      case "HR & ADMIN":
        return ["HR & ADMIN Head", "IT & SAP Head"];
      case "IT & SAP":
        return ["IT & SAP Head"];
      case "Management":
        return ["Management", "IT & SAP Head"];
      default:
        return [`${department} Head`, "IT & SAP Head"];
    }
  }

  switch (department) {
    case "HR & ADMIN":
      // HR → IT → Management
      return ["HR & ADMIN Head", "IT & SAP Head", "Management"];

    case "IT & SAP":
      // IT → HR → Management
      return ["IT & SAP Head", "HR & ADMIN Head", "Management"];

    case "Management":
      // Management → HR → IT
      return ["Management", "HR & ADMIN Head", "IT & SAP Head"];

    default:
      // Default: Department Head → HR → IT → Management
      const deptHead = `${department} Head`;
      return [deptHead, "HR & ADMIN Head", "IT & SAP Head", "Management"];
  }
}

// --- Determine the next stage in the approval flow ---
function getNextStage(department, currentStage, options = {}) {
  let flow = approvalFlowForDepartment(department, options);
  let index = flow.indexOf(currentStage);

  // Legacy in-flight: request may still be on HR/Management from the old full flow
  if (index === -1 && options.folderOnly) {
    flow = approvalFlowForDepartment(department, { ...options, folderOnly: false });
    index = flow.indexOf(currentStage);
  }

  if (index === -1) {
    flow = approvalFlowForDepartment(department, {});
    index = flow.indexOf(currentStage);
  }

  if (index === -1 || index === flow.length - 1) {
    return null; // no more stages → ready for IT Admin complete
  }
  return flow[index + 1];
}

function getApprovalFlowOptionsForRequest(request) {
  if (!request) return {};
  return {
    folderOnly: isFolderOnlyAnnexure1(request),
    designation: request.designation,
    isGmOrAbove: isGeneralManagerOrAbove(request.designation),
  };
}

// POST /api/form-request
app.post("/api/form-request", authenticateToken, async (req, res) => {
  try {
    const {
      firstName,
      secondName,
      lastName,
      department, // 👈 one department per request
      designation,
      employeeId,
      justification,

      windowId,
      internetId,
      emailId,
      internalAccess,
      otherDomainAccess,
      mobileEmailAccess,

      folders,

      requesterEmpId,
      requesterEmail,
      requesterName,
      requestDate,

      hodEmployeeId,
      hodEmail,
    } = req.body;

    // --- 1️⃣ Basic Validation ---
    if (
      !firstName ||
      !lastName ||
      !department ||
      !designation ||
      !employeeId ||
      !requesterName ||
      !requesterEmail ||
      !justification
    ) {
      return res.status(400).json({ error: "Missing required fields." });
    }
    /* =====================================================
       2️⃣ SANITIZE & VALIDATE FOLDER ACCESS (OPTIONAL)
    ===================================================== */
    const sanitizedFolders = Array.isArray(folders)
      ? folders.filter(
        (f) =>
          f &&
          typeof f.name === "string" &&
          f.name.trim() &&
          (f.read === true || f.write === true)
      )
      : [];

    const hasValidFolderAccess = sanitizedFolders.length > 0;

    /* =====================================================
       3️⃣ ACCESS VALIDATION (ANY ONE OF FOUR REQUIRED)
    ===================================================== */
    if (!windowId && !internetId && !emailId && !hasValidFolderAccess) {
      return res.status(400).json({
        error:
          "At least one access is required: Window ID, Internet ID, Email ID, or Folder Access.",
      });
    }

    /* =====================================================
       4️⃣ EMAIL SUB-ACCESS VALIDATION (OPTIONAL BUT SAFE)
    ===================================================== */
    if (emailId && !internalAccess && !otherDomainAccess && !mobileEmailAccess) {
      return res.status(400).json({
        error:
          "Email access selected but no email permission provided (Internal, Other Domain, or Mobile).",
      });
    }

    // --- 2️⃣ Resolve requester details ---
    const finalRequesterId =
      requesterEmpId || req.user?.employeeId || employeeId;

    const staff = await Staff.findOne({ employeeId: finalRequesterId });

    const finalRequesterName = staff
      ? `${staff.firstName} ${staff.secondName || ""} ${staff.lastName}`.trim()
      : requesterName;

    const finalRequesterEmail =
      requesterEmail || staff?.email || req.user?.email || "";

    // --- 3️⃣ Resolve Head (HOD) ---
    const isGm = isGeneralManagerOrAbove(designation);
    let finalHodId = hodEmployeeId;
    let finalHodEmail = hodEmail;

    if (!isGm) {
      if (finalHodId) {
        const selectedHead = await Staff.findOne({
          employeeId: finalHodId,
          isActive: true,
        });
        if (!selectedHead) {
          return res.status(400).json({
            error: "The selected department head is no longer active. Please select an active head.",
          });
        }
        finalHodEmail = selectedHead.email || finalHodEmail;
      }

      if (!finalHodId || !finalHodEmail) {
        const resolved = await getHodByDepartment(department); // ✅ Works with Staff.departments array
        if (resolved) {
          finalHodId = resolved.employeeId;
          finalHodEmail = resolved.email;
        }
      }

      if (!finalHodEmail) {
        return res.status(400).json({ error: "Head not found for department." });
      }
    }

    // --- 4️⃣ Approval Flow ---
    // If GM or above: skip HOD, directly HR → IT → Management
    // Otherwise normal flow (or folder-only: Dept Head → IT Head)
    const flow = approvalFlowForDepartment(department, {
      folderOnly:
        !windowId && !internetId && !emailId && hasValidFolderAccess,
      designation,
      isGmOrAbove: isGm,
    });
    const currentStage = flow[0];

    // --- 4.5️⃣ Generate unique request number ---
    const requestNumber = await generateRequestNumber("A1");

    // --- 5️⃣ Build request document ---
    const request = new Request({
      requestNumber,
      firstName,
      secondName,
      lastName,
      department,
      designation,
      employeeId,
      justification,

      windowId,
      internetId,
      emailId,
      internalAccess,
      otherDomainAccess,
      mobileEmailAccess,

      folders: sanitizedFolders,

      requesterEmpId: finalRequesterId,
      requesterName: finalRequesterName,
      requesterEmail: finalRequesterEmail,

      requestDate,
      hodEmployeeId: finalHodId,
      hodEmail: finalHodEmail,
      status: "pending",
      currentStage,
      submittedAt: new Date(),
    });

    await request.save();

    // --- 6️⃣ Notify Approver by email ---
    if (isGm) {
      try {
        const hrApprovers = await Staff.find({
          userRoles: { $in: [currentStage] },
          isActive: true,
        });
        await Promise.all(
          hrApprovers.map((approver) =>
            sendRequestApprovalEmail(
              {
                name: `${approver.firstName} ${approver.lastName}`,
                email: approver.email,
                role: currentStage,
                cc: request.requesterEmail || "",
              },
              request
            )
          )
        );
      } catch (err) {
        console.error("HR Head mail error:", err);
      }
    } else {
      try {
        await sendHodNotificationEmail(finalHodEmail, request);
      } catch (err) {
        console.error("Head mail error:", err);
      }
    }

    // --- 7️⃣ Log audit entry ---
    await logAudit(
      request._id,
      "Submitted",
      "Requester",
      finalRequesterId,
      "Employee",
      "Annexure-1 Request Created",
      finalRequesterName
    );

    // --- ✅ Success Response ---
    return res.status(201).json({
      message: "Annexure-1 Request Created",
      requestId: request._id,
      request,
    });
  } catch (err) {
    console.error("Error submitting request:", err);
    return res.status(500).json({ error: "Failed to submit request" });
  }
});

// POST /api/form-request
app.post("/api/user/form-request", async (req, res) => {
  try {
    const {
      firstName,
      secondName,
      lastName,
      department, // 👈 one department per request
      designation,
      employeeId,
      justification,
      windowId,
      internetId,
      emailId,
      internalAccess,
      otherDomainAccess,
      mobileEmailAccess,
      folders,
      requesterEmpId,
      requesterEmail,
      requesterName,
      requestDate,
      hodEmployeeId,
      hodEmail,
    } = req.body;

    // --- 1️⃣ Basic Validation ---
    if (
      !firstName ||
      !lastName ||
      !department ||
      !designation ||
      !employeeId ||
      !requesterName ||
      !requesterEmail ||
      !justification
    ) {
      return res.status(400).json({ error: "Missing required fields." });
    }

    // --- 2️⃣ Resolve requester details ---
    const finalRequesterId =
      requesterEmpId || req.user?.employeeId || employeeId;

    const staff = await Staff.findOne({ employeeId: finalRequesterId });

    const finalRequesterName = staff
      ? `${staff.firstName} ${staff.secondName || ""} ${staff.lastName}`.trim()
      : requesterName;

    const finalRequesterEmail =
      requesterEmail || staff?.email || req.user?.email || "";

    // --- 3️⃣ Resolve Head (HOD) ---
    const isGm = isGeneralManagerOrAbove(designation);
    let finalHodId = hodEmployeeId;
    let finalHodEmail = hodEmail;

    if (!isGm) {
      if (finalHodId) {
        const selectedHead = await Staff.findOne({
          employeeId: finalHodId,
          isActive: true,
        });
        if (!selectedHead) {
          return res.status(400).json({
            error: "The selected department head is no longer active. Please select an active head.",
          });
        }
        finalHodEmail = selectedHead.email || finalHodEmail;
      }

      if (!finalHodId || !finalHodEmail) {
        const resolved = await getHodByDepartment(department); // ✅ Works with Staff.departments array
        if (resolved) {
          finalHodId = resolved.employeeId;
          finalHodEmail = resolved.email;
        }
      }

      if (!finalHodEmail) {
        return res.status(400).json({ error: "Head not found for department." });
      }
    }

    // --- 4️⃣ Approval Flow ---
    // If GM or above: skip HOD, directly HR → IT → Management
    // Otherwise normal flow (or folder-only: Dept Head → IT Head)
    const sanitizedFolders = Array.isArray(folders)
      ? folders.filter(
        (f) =>
          f &&
          typeof f.name === "string" &&
          f.name.trim() &&
          (f.read === true || f.write === true)
      )
      : [];
    const flow = approvalFlowForDepartment(department, {
      folderOnly: isFolderOnlyAnnexure1({
        windowId,
        internetId,
        emailId,
        folders: sanitizedFolders,
      }),
      designation,
      isGmOrAbove: isGm,
    });
    const currentStage = flow[0];

    // --- 4.5️⃣ Generate unique request number ---
    const requestNumber = await generateRequestNumber("A1");

    // --- 5️⃣ Build request document ---
    const request = new Request({
      requestNumber,
      firstName,
      secondName,
      lastName,
      department,
      designation,
      employeeId,
      justification,
      windowId,
      internetId,
      emailId,
      internalAccess,
      otherDomainAccess,
      mobileEmailAccess,
      folders: sanitizedFolders.length ? sanitizedFolders : folders,
      requesterEmpId: finalRequesterId,
      requesterName: finalRequesterName,
      requesterEmail: finalRequesterEmail,
      requestDate,
      hodEmployeeId: finalHodId,
      hodEmail: finalHodEmail,
      status: "pending",
      currentStage,
      submittedAt: new Date(),
    });

    await request.save();

    // --- 6️⃣ Notify Approver by email ---
    if (isGm) {
      try {
        const hrApprovers = await Staff.find({
          userRoles: { $in: [currentStage] },
          isActive: true,
        });
        await Promise.all(
          hrApprovers.map((approver) =>
            sendRequestApprovalEmail(
              {
                name: `${approver.firstName} ${approver.lastName}`,
                email: approver.email,
                role: currentStage,
                cc: request.requesterEmail || "",
              },
              request
            )
          )
        );
      } catch (err) {
        console.error("HR Head mail error:", err);
      }
    } else {
      try {
        await sendHodNotificationEmail(finalHodEmail, request);
      } catch (err) {
        console.error("Head mail error:", err);
      }
    }

    // --- 7️⃣ Log audit entry ---
    await logAudit(
      request._id,
      "Submitted",
      "Requester",
      finalRequesterId,
      "Employee",
      "Annexure-1 Request Created",
      finalRequesterName
    );

    // --- ✅ Success Response ---
    return res.status(201).json({
      message: "Annexure-1 Request Created",
      requestId: request._id,
      request,
    });
  } catch (err) {
    console.error("Error submitting request:", err);
    return res.status(500).json({ error: "Failed to submit request" });
  }
});

app.get("/api/my-access-requests", authenticateToken, async (req, res) => {
  try {
    const empId = req.user?.employeeId;

    if (!empId) {
      return res.status(400).json({ error: "Invalid user session" });
    }

    const myRequests = await Request.find({
      $or: [
        { requesterEmpId: empId }, // I raised this request
        { employeeId: empId }, // I am the target of this request
      ],
    }).sort({ createdAt: -1 });

    res.json(myRequests);
  } catch (err) {
    console.error("Error fetching my access requests:", err);
    res.status(500).json({ error: "Failed to fetch access requests" });
  }
});

// All Access Requests (Admin/Head view)
app.get("/api/all-requests", async (req, res) => {
  try {
    const allRequests = await Request.find().sort({ createdAt: -1 });

    res.json(allRequests);
  } catch (err) {
    console.error("Error fetching all access requests:", err);
    res.status(500).json({ error: "Failed to fetch access requests" });
  }
});

// All Access Requests (Admin/Head view)
app.get("/api/all-asset-requests", async (req, res) => {
  try {
    const allRequests = await AssetRequest.find().sort({ createdAt: -1 });

    res.json(allRequests);
  } catch (err) {
    console.error("Error fetching all access requests:", err);
    res.status(500).json({ error: "Failed to fetch access requests" });
  }
});

// Unified search by request number across Annexure 1/2/3
app.get("/api/search-request", async (req, res) => {
  try {
    const { requestNumber } = req.query;
    if (!requestNumber) {
      return res.status(400).json({ error: "Please supply requestNumber" });
    }

    const normalized = String(requestNumber).trim();

    const [accessRequest, assetRequest, itRequest] = await Promise.all([
      Request.findOne({ requestNumber: normalized }),
      AssetRequest.findOne({ requestNumber: normalized }),
      SimplifiedITRequest.findOne({ requestNumber: normalized }),
    ]);

    const stripSensitive = (doc) => {
      if (!doc) return null;
      const obj = doc.toObject ? doc.toObject() : { ...doc };
      delete obj.revertPassword;
      return obj;
    };

    const results = [];
    if (accessRequest)
      results.push({ type: "access", request: stripSensitive(accessRequest) });
    if (assetRequest)
      results.push({ type: "asset", request: stripSensitive(assetRequest) });
    if (itRequest)
      results.push({ type: "it", request: stripSensitive(itRequest) });

    if (!results.length) {
      return res.status(404).json({ error: "Request not found" });
    }

    res.json(results);
  } catch (err) {
    console.error("Search request error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// --- Audit Log Schema ---
const auditLogSchema = new mongoose.Schema(
  {
    requestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Request",
      required: true,
    },
    action: {
      type: String,
      enum: [
        "Submitted",
        "Approved",
        "Declined",
        "Completed",
        "Edited",
        "Resubmitted",
        "Hold",
        "Resumed",
        "Reverted",
      ],
      required: true,
    },
    stage: { type: String, required: true },
    approverEmployeeId: { type: String, required: true },
    approverName: { type: String },
    approverRole: { type: [String], required: true },
    remarks: String,
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const AuditLog = mongoose.model("AuditLog", auditLogSchema);

async function logAudit(
  requestId,
  action,
  stage,
  approverEmployeeId,
  approverRole,
  remarks,
  approverName
) {
  try {
    const log = new AuditLog({
      requestId,
      action,
      stage,
      approverEmployeeId, // ✅ use function parameter
      approverName,
      approverRole, // ✅ use function parameter
      remarks,
    });
    await log.save();
  } catch (err) {
    console.error("Audit log error:", err);
  }
}

// Audit Endpoints
app.get("/api/audit/:requestId", async (req, res) => {
  try {
    const { requestId } = req.params;

    const auditLogs = await AuditLog.find({ requestId }).sort({
      createdAt: 1,
    }).lean();

    const itRequestLogs = await ITRequestAudit.find({ requestId }).sort({
      createdAt: 1,
    }).lean();

    // Combine and sort by createdAt (if both types exist)
    const combinedLogs = [...auditLogs, ...itRequestLogs].sort(
      (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
    );

    res.json(combinedLogs);
  } catch (err) {
    console.error("Error fetching audit logs:", err);
    res.status(500).json({ error: "Failed to fetch audit logs" });
  }
});

// GET all audit logs (NO AUTH)
app.get("/api/audit", async (req, res) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 });
    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: "Failed to fetch audit logs" });
  }
});

// ===============================
// ✅ ROLE NORMALIZATION HELPER
// ===============================
function normalizeRoles(roles) {
  if (!roles) return [];
  if (Array.isArray(roles))
    return roles
      .filter((r) => r != null) // Remove null/undefined
      .map((r) => (typeof r === "string" ? r.trim() : ""))
      .filter((r) => r.length > 0); // Remove empty strings
  if (typeof roles === "string") return roles.split(",").map((r) => r.trim()).filter((r) => r.length > 0);
  return [];
}

// ===============================
// ✅ UNIVERSAL APPROVAL HANDLER
// ===============================
async function handleApproval(req, res, roleLabel) {
  try {
    const empId = req.user.employeeId;
    const userRoles = normalizeRoles(req.user.userRoles);
    const { action, remarks } = req.body;

    roleLabel = typeof roleLabel === "string" ? roleLabel.trim() : roleLabel;

    // Fetch the request
    const request = await Request.findById(req.params.id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    // Fetch approver details
    const approver = await Staff.findOne({ employeeId: empId });
    const approverName = approver
      ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
      : req.user.username || "User";

    const isAdmin =
      userRoles.includes("Admin") || userRoles.includes("IT Admin");
    const isDeptHead = roleLabel && roleLabel.endsWith("Head");

    // Authorization checks
    if (!roleLabel && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Approver role not determined. Contact admin." });
    }

    if (!isAdmin && request.currentStage !== roleLabel) {
      return res
        .status(403)
        .json({ error: `Request not at ${roleLabel} stage` });
    }

    // --- Handle approve / decline ---
    let nextStage = null;

    if (action === "approve") {
      if (request.status === "resubmitted") {
        // SPECIAL CASE: Resubmitted request → directly approved
        request.status = "approved";
        request.currentStage = null;
      } else {
        // Normal workflow (folder-only Annexure-1 skips HR & Management)
        nextStage = getNextStage(
          request.department,
          roleLabel,
          getApprovalFlowOptionsForRequest(request)
        );
        request.status = nextStage ? "pending" : "approved";
        request.currentStage = nextStage;
      }
    } else if (action === "decline") {
      request.status = "declined";
      await sendDeclineRequestEmail(request, approverName, userRoles, remarks);
    } else {
      return res.status(400).json({ error: "Invalid action" });
    }

    // --- Log approval history ---
    request.approvalHistory.push({
      stage: roleLabel || "Admin",
      approverEmployeeId: empId,
      approverName,
      approverRole: userRoles.join(", "),
      action: action === "approve" ? "Approved" : "Declined",
      remarks: remarks || "",
      timestamp: new Date(),
    });

    await request.save();

    // --- Global audit log ---
    await logAudit(
      request._id,
      action === "approve" ? "Approved" : "Declined",
      roleLabel || "Admin",
      empId,
      userRoles.join(", "),
      remarks,
      approverName
    );

    // --- Notifications ---
    if (action === "approve") {
      if (request.status === "approved") {
        // Final approval → notify IT Admins
        const itAdmins = await Staff.find({
          userRoles: { $in: ["IT Admin"] },
          isActive: true,
        });
        const itAdminEmails = itAdmins.map((a) => a.email).filter(Boolean);

        await Promise.all(
          itAdminEmails.map((email) =>
            sendRequestApprovalEmail(
              {
                name: "IT Admin",
                email,
                role: "IT Admin",
                cc: request.requesterEmail || "",
              },
              request
            )
          )
        );
      } // In the handleApproval function, add Hold case:
      else if (action === "hold") {
        const { holdRemarks } = req.body;

        request.status = "onhold";
        request.holdBy = empId;
        request.holdAt = new Date();
        request.holdRemarks = holdRemarks;

        // Don't change currentStage - it stays the same

        await sendHoldNotificationEmail(
          request,
          approverName,
          roleLabel,
          holdRemarks,
        );
      } else if (nextStage) {
        // Notify next stage approvers
        const nextApprovers = await Staff.find({
          userRoles: { $in: [nextStage] },
          isActive: true,
        });
        await Promise.all(
          nextApprovers.map((approver) =>
            sendRequestApprovalEmail(
              {
                name: `${approver.firstName} ${approver.lastName}`,
                email: approver.email,
                role: nextStage,
                cc: request.requesterEmail || "",
              },
              request
            )
          )
        );
      }
    }

    return res.json({
      message: `Request ${action}d by ${roleLabel || "Admin"}`,
      request,
    });
  } catch (err) {
    console.error("Access approval error:", err);
    return res.status(500).json({ error: "Server error" });
  }
}

// ===================================================
// ✅ Stage Role Map
// ===================================================
const stageRoleMap = {
  head: "Head",
  it: "IT Admin",
  "hr & admin": "HR & ADMIN Head",
  management: "Management",
  admin: "Admin",
};

// ===================================================
// ✅ Next Approver Lookup
// ===================================================
app.get("/api/next-approver/:stage", async (req, res) => {
  try {
    const { stage } = req.params;
    const role = stageRoleMap[stage.toLowerCase()];
    if (!role) return res.status(400).json({ error: "Invalid stage" });

    const approver = await Staff.findOne({
      userRoles: { $in: [role] },
      isActive: true,
    }).select("firstName lastName employeeId email");

    if (!approver) return res.status(404).json({ error: "Approver not found" });

    res.json({
      name: `${approver.firstName} ${approver.lastName}`,
      employeeId: approver.employeeId,
      email: approver.email,
    });
  } catch (err) {
    console.error("Error fetching next approver:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Add this route after other approval routes
app.patch("/api/requests/:id/hold", authenticateToken, async (req, res) => {
  try {
    const empId = req.user.employeeId;
    const userRoles = normalizeRoles(req.user?.userRoles);

    // Only IT & SAP Head can put requests on hold
    const isITHead = userRoles.includes("IT & SAP Head");
    const isAdmin =
      userRoles.includes("Admin") || userRoles.includes("IT Admin");

    if (!isITHead && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Only IT & SAP Head can put requests on hold" });
    }

    const { holdRemarks } = req.body;

    if (!holdRemarks) {
      return res
        .status(400)
        .json({ error: "Hold remarks and reason are required" });
    }

    const request = await Request.findById(req.params.id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    // Check if request is in IT stage
    if (request.currentStage !== "IT & SAP Head" && !isAdmin) {
      return res.status(403).json({ error: "Request is not at IT stage" });
    }

    // Update request
    request.status = "onhold";
    request.holdBy = empId;
    request.holdAt = new Date();
    request.holdRemarks = holdRemarks;

    // Log in approval history
    const approver = await Staff.findOne({ employeeId: empId });
    const approverName = approver
      ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
      : req.user.username || "User";

    request.approvalHistory.push({
      stage: "IT & SAP Head",
      approverEmployeeId: empId,
      approverName,
      approverRole: userRoles.join(", "),
      action: "Hold",
      remarks: `Remarks: ${holdRemarks}`,
      timestamp: new Date(),
    });

    await request.save();

    // Log audit
    await logAudit(
      request._id,
      "Hold",
      "IT & SAP Head",
      empId,
      userRoles.join(", "),
      `Hold - Remark: ${holdRemarks}`,
      approverName
    );

    // Send notification email
    await sendHoldNotificationEmail(
      request,
      approverName,
      "IT & SAP Head",
      holdRemarks,
    );

    res.json({
      message: "Request put on hold successfully",
      request,
    });
  } catch (err) {
    console.error("Error putting request on hold:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// Also add a resume endpoint to lift the hold
app.patch("/api/requests/:id/resume", authenticateToken, async (req, res) => {
  try {
    const empId = req.user.employeeId;
    const userRoles = normalizeRoles(req.user?.userRoles);

    const isITHead = userRoles.includes("IT & SAP Head");
    const isAdmin =
      userRoles.includes("Admin") || userRoles.includes("IT Admin");

    if (!isITHead && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Only IT & SAP Head can resume held requests" });
    }

    const request = await Request.findById(req.params.id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    if (request.status !== "onhold") {
      return res.status(400).json({ error: "Request is not on hold" });
    }

    // Resume the request
    request.status = "pending";
    request.holdBy = null;
    request.holdAt = null;
    request.holdRemarks = null;

    // Log in approval history
    const approver = await Staff.findOne({ employeeId: empId });
    const approverName = approver
      ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
      : req.user.username || "User";

    request.approvalHistory.push({
      stage: "IT & SAP Head",
      approverEmployeeId: empId,
      approverName,
      approverRole: userRoles.join(", "),
      action: "Resumed",
      remarks: "Request resumed from hold",
      timestamp: new Date(),
    });

    await request.save();

    // Log audit
    await logAudit(
      request._id,
      "Resumed",
      "IT & SAP Head",
      empId,
      userRoles.join(", "),
      "Request resumed from hold",
      approverName
    );

    res.json({
      message: "Request resumed successfully",
      request,
    });
  } catch (err) {
    console.error("Error resuming request:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ===================================================
// ✅ Revert Request → email password to requester for edit
// ===================================================
function generateRevertPassword(length = 8) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let pwd = "";
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    pwd += chars[bytes[i] % chars.length];
  }
  return pwd;
}

async function sendRevertPasswordEmail(request, plainPassword, revertRemarks, approverName, annexureLabel) {
  const requestId = request.requestNumber || request._id || "Unknown";
  const dashboardUrl = `${process.env.APP_BASE_URL || ""}/it-forms-dashboard`;
  const employeeName = `${request.firstName || ""} ${request.lastName || ""}`.trim();

  const html = `
<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f7fafc;font-family:Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f7fafc;padding:24px 0;">
    <tr><td align="center">
      <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e2e8f0;">
        <tr>
          <td style="background:#c05621;color:#fff;padding:28px 32px;">
            <h2 style="margin:0 0 8px;font-size:1.4rem;">Request Reverted for Editing</h2>
            <p style="margin:0;opacity:0.95;">${annexureLabel} · ${requestId}</p>
          </td>
        </tr>
        <tr>
          <td style="padding:28px 32px;color:#2d3748;">
            <p style="margin:0 0 16px;line-height:1.6;">
              Dear <b>${request.requesterName || "Requester"}</b>,
            </p>
            <p style="margin:0 0 16px;line-height:1.6;">
              Your IT request for <b>${employeeName || "employee"}</b>
              (<b>${request.department || "N/A"}</b>) has been reverted by
              <b>${approverName || "IT Head"}</b> so you can update and resubmit it.
            </p>
            ${revertRemarks
      ? `<div style="background:#fffaf0;border:1px solid #f6ad55;border-radius:10px;padding:14px 16px;margin-bottom:18px;">
                    <div style="font-weight:600;margin-bottom:6px;color:#9c4221;">Remarks from IT</div>
                    <div>${String(revertRemarks).replace(/</g, "&lt;").replace(/>/g, "&gt;")}</div>
                  </div>`
      : ""
    }
            <div style="background:#ebf8ff;border:1px solid #90cdf4;border-radius:12px;padding:18px;margin-bottom:18px;">
              <p style="margin:0 0 10px;"><b>Request Number:</b> ${requestId}</p>
              <p style="margin:0;"><b>Edit Password:</b>
                <span style="font-size:1.25rem;letter-spacing:2px;color:#2b6cb0;font-weight:700;">${plainPassword}</span>
              </p>
            </div>
            <ol style="margin:0 0 18px;padding-left:20px;line-height:1.7;color:#4a5568;">
              <li>Go to the IT Forms Dashboard: <a href="${dashboardUrl}">${dashboardUrl}</a></li>
              <li>Search using the Request Number above</li>
              <li>Click <b>Edit Request</b> and enter this password</li>
              <li>Update the form and submit — approval will restart from the beginning</li>
            </ol>
            <p style="margin:0;color:#718096;font-size:0.9rem;">
              Keep this password confidential. It will be invalidated after you resubmit the request.
            </p>
          </td>
        </tr>
        <tr>
          <td style="background:#2d3748;color:#a0aec0;padding:18px 32px;font-size:0.85rem;text-align:center;">
            Automated notification · Apothecon Pharmaceuticals · Ext 251 / 2510
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: request.requesterEmail,
    subject: `🔄 Request Reverted for Editing — ${requestId}`,
    html,
  };

  if (request.emailThreadId) {
    mailOptions.inReplyTo = request.emailThreadId;
    mailOptions.references = [request.emailThreadId];
  }

  const info = await transporter.sendMail(mailOptions);
  if (!request.emailThreadId && info?.messageId) {
    request.emailThreadId = info.messageId;
  }
  return info;
}

async function handleRevertRequest(req, res, Model, annexureLabel) {
  try {
    const empId = req.user.employeeId;
    const userRoles = normalizeRoles(req.user?.userRoles);
    const isITHead = userRoles.includes("IT & SAP Head");
    const isAdmin =
      userRoles.includes("Admin") || userRoles.includes("IT Admin");

    if (!isITHead && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Only IT & SAP Head can revert requests" });
    }

    const { remarks } = req.body || {};
    if (!remarks || !String(remarks).trim()) {
      return res
        .status(400)
        .json({ error: "Remarks are required to revert a request" });
    }

    const request = await Model.findById(req.params.id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    if (!["pending", "onhold", "resubmitted"].includes(request.status)) {
      return res.status(400).json({
        error: "Only pending / on-hold / resubmitted requests can be reverted",
      });
    }

    if (
      request.currentStage !== "IT & SAP Head" &&
      !isAdmin
    ) {
      return res
        .status(403)
        .json({ error: "Request is not at IT stage" });
    }

    if (
      !request.requesterEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.requesterEmail)
    ) {
      return res
        .status(400)
        .json({ error: "Requester email is missing or invalid" });
    }

    const plainPassword = generateRevertPassword(8);
    const hashedPassword = await bcrypt.hash(plainPassword, 10);

    const approver = await Staff.findOne({ employeeId: empId });
    const approverName = approver
      ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
      : req.user.username || "IT Head";

    request.status = "reverted";
    request.revertPassword = hashedPassword;
    request.revertedBy = empId;
    request.revertedAt = new Date();
    request.revertRemarks = String(remarks).trim();
    request.holdBy = null;
    request.holdAt = null;
    request.holdRemarks = null;

    request.approvalHistory = request.approvalHistory || [];
    request.approvalHistory.push({
      stage: "IT & SAP Head",
      approverEmployeeId: empId,
      approverName,
      approverRole: userRoles.join(", "),
      action: "Reverted",
      remarks: String(remarks).trim(),
      date: new Date(),
    });

    await sendRevertPasswordEmail(
      request,
      plainPassword,
      String(remarks).trim(),
      approverName,
      annexureLabel
    );

    await request.save();

    await logAudit(
      request._id,
      "Reverted",
      "IT & SAP Head",
      empId,
      userRoles.join(", "),
      String(remarks).trim(),
      approverName
    );

    const safe = request.toObject();
    delete safe.revertPassword;

    res.json({
      message: "Request reverted. Edit password emailed to requester.",
      request: safe,
    });
  } catch (err) {
    console.error("Error reverting request:", err);
    res.status(500).json({ error: "Server error while reverting request" });
  }
}

app.patch(
  "/api/requests/:id/revert",
  authenticateToken,
  (req, res) => handleRevertRequest(req, res, Request, "Annexure-1")
);

app.patch(
  "/api/asset-request/:id/revert",
  authenticateToken,
  (req, res) => handleRevertRequest(req, res, AssetRequest, "Annexure-2")
);

// Verify request number + email password for editing a reverted request (public)
app.post("/api/requests/verify-edit", async (req, res) => {
  try {
    const { requestNumber, password } = req.body || {};
    if (!requestNumber || !password) {
      return res
        .status(400)
        .json({ error: "Request number and password are required" });
    }

    const normalized = String(requestNumber).trim();
    let type = "access";
    let request = await Request.findOne({ requestNumber: normalized });
    if (!request) {
      request = await AssetRequest.findOne({ requestNumber: normalized });
      type = "asset";
    }

    if (!request) {
      return res.status(404).json({ error: "Request not found" });
    }

    if (request.status !== "reverted") {
      return res.status(400).json({
        error: "This request is not available for editing (not reverted)",
      });
    }

    if (!request.revertPassword) {
      return res
        .status(400)
        .json({ error: "Edit password is not set for this request" });
    }

    const ok = await bcrypt.compare(String(password), request.revertPassword);
    if (!ok) {
      return res.status(401).json({ error: "Invalid edit password" });
    }

    const safe = request.toObject();
    delete safe.revertPassword;

    res.json({
      success: true,
      type,
      request: safe,
      editToken: String(password), // used once with resubmit; not a JWT
    });
  } catch (err) {
    console.error("Verify edit error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

async function handleResubmitReverted(req, res, Model, isAsset) {
  try {
    const { password, updates } = req.body || {};
    if (!password) {
      return res.status(400).json({ error: "Edit password is required" });
    }

    const request = await Model.findById(req.params.id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    if (request.status !== "reverted") {
      return res
        .status(400)
        .json({ error: "Only reverted requests can be resubmitted this way" });
    }

    if (!request.revertPassword) {
      return res.status(400).json({ error: "Edit password is not set" });
    }

    const ok = await bcrypt.compare(String(password), request.revertPassword);
    if (!ok) {
      return res.status(401).json({ error: "Invalid edit password" });
    }

    // Apply allowed updates
    if (updates && typeof updates === "object") {
      const commonFields = [
        "firstName",
        "secondName",
        "lastName",
        "department",
        "designation",
        "employeeId",
        "justification",
        "requesterEmpId",
        "requesterName",
        "requesterEmail",
        "requestDate",
        "hodEmployeeId",
        "hodEmail",
        "remark",
      ];

      for (const field of commonFields) {
        if (updates[field] !== undefined) request[field] = updates[field];
      }

      if (!isAsset) {
        [
          "windowId",
          "internetId",
          "emailId",
          "internalAccess",
          "otherDomainAccess",
          "mobileEmailAccess",
          "folders",
        ].forEach((f) => {
          if (updates[f] !== undefined) request[f] = updates[f];
        });
      } else if (updates.assetRequest) {
        request.assetRequest = {
          ...((request.assetRequest && request.assetRequest.toObject)
            ? request.assetRequest.toObject()
            : request.assetRequest || {}),
          ...updates.assetRequest,
        };
      }
    }

    // Resolve HOD if department changed / missing (not required for GM and above)
    const isGm = isGeneralManagerOrAbove(request.designation);
    let finalHodId = request.hodEmployeeId;
    let finalHodEmail = request.hodEmail;
    if (!isGm) {
      if (
        !finalHodId ||
        !finalHodEmail ||
        !(await isActiveStaff(finalHodId))
      ) {
        const resolved = await getHodByDepartment(request.department);
        if (resolved) {
          finalHodId = resolved.employeeId;
          finalHodEmail = resolved.email;
          request.hodEmployeeId = finalHodId;
          request.hodEmail = finalHodEmail;
        }
      }

      if (!finalHodEmail) {
        return res
          .status(400)
          .json({ error: "Head not found for department. Cannot restart flow." });
      }
    }

    // Restart approval from the beginning
    const flow = approvalFlowForDepartment(
      request.department,
      getApprovalFlowOptionsForRequest(request)
    );
    const currentStage = flow[0];

    request.status = "pending";
    request.currentStage = currentStage;
    request.submittedAt = new Date();
    request.revertPassword = null;
    request.revertedBy = null;
    request.revertedAt = null;
    // keep revertRemarks for history

    request.hrApprovedBy = undefined;
    request.hrApprovedAt = undefined;
    request.itApprovedBy = undefined;
    request.itApprovedAt = undefined;
    request.managementApprovedBy = undefined;
    request.managementApprovedAt = undefined;
    request.completedBy = undefined;
    request.completedAt = undefined;
    request.holdBy = null;
    request.holdAt = null;
    request.holdRemarks = null;

    request.approvalStages = flow.map((stage) => ({
      stage,
      department: request.department,
      approverId: null,
      status: "pending",
    }));

    request.approvalHistory = request.approvalHistory || [];
    request.approvalHistory.push({
      stage: "Requester",
      approverEmployeeId: request.requesterEmpId || request.employeeId,
      approverName: request.requesterName || "Requester",
      approverRole: "Employee",
      action: "Resubmitted",
      remarks: "Resubmitted after IT revert — approval restarted",
      date: new Date(),
    });

    await request.save();

    if (isGm) {
      try {
        const hrApprovers = await Staff.find({
          userRoles: { $in: [currentStage] },
          isActive: true,
        });
        await Promise.all(
          hrApprovers.map((approver) =>
            (isAsset ? sendAssetsApprovalEmail : sendRequestApprovalEmail)(
              {
                name: `${approver.firstName} ${approver.lastName}`,
                email: approver.email,
                role: currentStage,
                cc: request.requesterEmail || "",
              },
              request
            )
          )
        );
      } catch (mailErr) {
        console.error("HR mail after resubmit-reverted:", mailErr);
      }
    } else {
      try {
        if (isAsset) {
          await sendAssetHodNotificationEmail(finalHodEmail, request);
        } else {
          await sendHodNotificationEmail(finalHodEmail, request);
        }
      } catch (mailErr) {
        console.error("HOD mail after resubmit-reverted:", mailErr);
      }
    }

    await logAudit(
      request._id,
      "Resubmitted",
      "Requester",
      request.requesterEmpId || request.employeeId || "unknown",
      "Employee",
      "Resubmitted after IT revert — approval restarted",
      request.requesterName || "Requester"
    );

    const safe = request.toObject();
    delete safe.revertPassword;

    res.json({
      success: true,
      message: "Request updated and resubmitted. Approval flow restarted.",
      request: safe,
      requestNumber: request.requestNumber,
    });
  } catch (err) {
    console.error("Resubmit reverted error:", err);
    res.status(500).json({ error: "Server error" });
  }
}

app.put("/api/requests/:id/resubmit-reverted", (req, res) =>
  handleResubmitReverted(req, res, Request, false)
);

app.put("/api/asset-request/:id/resubmit-reverted", (req, res) =>
  handleResubmitReverted(req, res, AssetRequest, true)
);

// ===================================================
// ✅ Department Head Pending Requests
// ===================================================
// ===================================================
app.get(
  "/api/requests/department-head",
  authenticateToken,
  async (req, res) => {
    try {
      const userRoles = normalizeRoles(req.user?.userRoles);
      const isHead = userRoles.some((r) => typeof r === "string" && r.endsWith("Head"));
      const isAdmin =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");

      if (!isHead && !isAdmin) {
        return res.status(403).json({ error: "Not authorized" });
      }

      const excludedStages = ["HR & ADMIN Head", "IT & SAP Head", "Admin"];

      const headRoles = userRoles
        .filter((r) => typeof r === "string" && r.endsWith("Head"))
        .filter((r) => !excludedStages.includes(r));

      let filter = {
        status: "pending",
      };

      if (isAdmin) {
        // Admins can see all pending head-stage requests
        filter.currentStage = /Head$/;
      } else if (headRoles.length > 0) {
        // Department Heads can see requests for any of their Head roles
        filter.currentStage = { $in: headRoles };
      } else {
        // Fallback for unusual role formats: deny (should not happen because isHead already checked)
        return res.status(403).json({ error: "Not authorized" });
      }

      // Exclude global head categories for everyone
      filter.$nor = [{ currentStage: { $in: excludedStages } }];

      const requests = await Request.find(filter).sort({ submittedAt: -1 });

      res.json(requests);
    } catch (err) {
      console.error("Error fetching head requests:", err);
      res.status(500).json({ error: "Failed to fetch requests" });
    }
  }
);

// ===================================================
// ✅ HR & ADMIN Pending + Resubmitted Requests
// ===================================================
app.get("/api/requests/pending/hr", authenticateToken, async (req, res) => {
  const userRoles = normalizeRoles(req.user?.userRoles);
  const isAuthorized =
    userRoles.includes("HR & ADMIN Head") ||
    userRoles.includes("Admin") ||
    userRoles.includes("IT Admin");

  if (!isAuthorized) return res.status(403).json({ error: "Not authorized" });

  try {
    const requests = await Request.find({
      status: { $in: ["pending", "resubmitted"] }, // include resubmitted
      currentStage: "HR & ADMIN Head",
    }).sort({ submittedAt: -1 });

    const withRequester = await Promise.all(
      requests.map(async (r) => {
        const requester = await Staff.findOne({ employeeId: r.requesterEmpId });
        return {
          ...r.toObject(),
          requesterName: requester
            ? `${requester.firstName} ${requester.secondName || ""} ${requester.lastName}`
            : r.requesterName,
        };
      })
    );

    res.json(withRequester);
  } catch (err) {
    console.error("Error fetching HR requests:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ===================================================
// ✅ IT Pending + Resubmitted Requests
// ===================================================
app.get("/api/requests/pending/it", authenticateToken, async (req, res) => {
  try {
    const staff = await Staff.findOne({ employeeId: req.user.employeeId });
    if (!staff) return res.status(404).json({ error: "Staff not found" });

    const roles = normalizeRoles(staff.userRoles);
    const allowedRoles = ["IT & SAP Head", "Admin", "IT Admin"];
    const isAuthorized = roles.some((r) => allowedRoles.includes(r));
    if (!isAuthorized) return res.status(403).json({ error: "Not authorized" });

    const requests = await Request.find({
      status: { $in: ["pending", "resubmitted", "reverted"] }, // include resubmitted
      currentStage: "IT & SAP Head",
    }).sort({ submittedAt: -1 });

    res.json(requests);
  } catch (err) {
    console.error("Error fetching IT pending requests:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// ===================================================
// ✅ Management Pending + Resubmitted Requests
// ===================================================
app.get(
  "/api/requests/pending/management",
  authenticateToken,
  async (req, res) => {
    try {
      const staff = await Staff.findOne({ employeeId: req.user.employeeId });
      if (!staff) return res.status(404).json({ error: "Staff not found" });

      const roles = normalizeRoles(staff.userRoles);
      const allowedRoles = ["Management", "Admin", "IT Admin"];
      const isAuthorized = roles.some((r) => allowedRoles.includes(r));
      if (!isAuthorized)
        return res.status(403).json({ error: "Not authorized" });

      const requests = await Request.find({
        status: { $in: ["pending", "resubmitted"] }, // include resubmitted
        currentStage: "Management",
      }).sort({ submittedAt: -1 });

      res.json(requests);
    } catch (err) {
      console.error("Error fetching management pending requests:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);

// ===================================================
// ✅ Department Head Approval Route (Admin override safe)
// ===================================================
app.patch(
  "/api/requests/:id/department-head",
  authenticateToken,
  async (req, res) => {
    try {
      const userRoles = normalizeRoles(req.user?.userRoles);
      const requestObj = await Request.findById(req.params.id).select(
        "currentStage"
      );

      let headRole = null;
      const isAdmin =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");

      // ✅ If user actually has the department-head role
      if (requestObj && requestObj.currentStage) {
        headRole = userRoles.find((r) => r === requestObj.currentStage);
      }

      // ✅ Allow Admin / IT Admin to act as the current stage
      if (!headRole && isAdmin && requestObj?.currentStage) {
        headRole = requestObj.currentStage; // act as the same current stage
      }

      if (!headRole) {
        return res
          .status(403)
          .json({ error: "No head role available for approval" });
      }

      await handleApproval(req, res, headRole);
    } catch (err) {
      console.error(err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

app.patch("/api/requests/:id/hra-head", authenticateToken, (req, res) =>
  handleApproval(req, res, "HR & ADMIN Head")
);

app.patch("/api/requests/:id/it-head", authenticateToken, (req, res) =>
  handleApproval(req, res, "IT & SAP Head")
);

app.patch("/api/requests/:id/management", authenticateToken, (req, res) =>
  handleApproval(req, res, "Management")
);

// ===================================================
// ✅ Approved & Completed Requests
// ===================================================
app.get("/api/requests/approved", authenticateToken, async (req, res) => {
  const requests = await Request.find({ status: "approved" }).sort({
    submittedAt: -1,
  });
  res.json(requests);
});

app.get("/api/requests/completed", async (req, res) => {
  try {
    const completedRequests = await Request.find({ status: "completed" }).sort({
      createdAt: -1,
    });
    res.json(completedRequests);
  } catch (err) {
    console.error("Error fetching completed requests:", err);
    res.status(500).json({ error: "Failed to fetch completed requests" });
  }
});

// ===================================================
// ✅ Complete Request (Final Step)
// ===================================================
app.patch(
  "/api/requests/:id/complete",
  authenticateToken,
  async (req, res, roleLabel) => {
    try {
      const empId = req.user.employeeId;
      const userRoles = normalizeRoles(req.user?.userRoles);
      const isAuthorized =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");
      const approver = await Staff.findOne({ employeeId: empId });
      const approverName = approver
        ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
        : "";
      if (!isAuthorized)
        return res.status(403).json({ error: "Not authorized" });

      const { id } = req.params;
      const {
        remarks,
        assignedWindowsId,
        assignedEmailId,
        assignedInternetId,
      } = req.body;

      const request = await Request.findById(id);
      if (!request) return res.status(404).json({ error: "Request not found" });

      if (request.status !== "approved") {
        return res.status(403).json({ error: "Request is not approved yet" });
      }

      request.status = "completed";
      request.completedBy = req.user.employeeId;
      request.completedAt = new Date();
      request.remark = remarks;
      request.assignedWindowsId = assignedWindowsId;
      request.assignedEmailId = assignedEmailId;
      request.assignedInternetId = assignedInternetId;

      console.log(`✅ Completing Access Request ${id}:`);
      console.log(`   - Windows ID: ${assignedWindowsId}`);
      console.log(`   - Email ID: ${assignedEmailId}`);
      console.log(`   - Internet ID: ${assignedInternetId}`);
      console.log(`   - Remarks: ${remarks || "(No remarks)"}`);

      request.approvalHistory.push({
        stage: roleLabel,
        approverEmployeeId: req.user.employeeId,
        approverName,
        approverRole: userRoles.join(", "),
        action: "Completed",
        remarks: remarks || "Request marked as completed",
        timestamp: new Date(),
      });

      await request.save();

      await logAudit(
        request._id,
        "Completed",
        roleLabel || "Admin",
        req.user.employeeId,
        userRoles.join(", "),
        remarks,
        approverName
      );

      await sendCompletionEmail(request);

      res.json({ message: "Request completed successfully", request });
    } catch (err) {
      console.error("Error completing request:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

app.get("/api/requests/declined", async (req, res) => {
  try {
    const declinedRequests = await Request.find({ status: "declined" }).sort({
      declinedAt: -1,
    });
    res.json(declinedRequests);
  } catch (err) {
    console.error("Error fetching declined requests:", err);
    res.status(500).json({ error: "Failed to fetch declined requests" });
  }
});

// ===================================================
// ❌ Decline Request (Admin / IT Admin Only)
// ===================================================
app.patch(
  "/api/requests/:id/decline",
  authenticateToken,
  async (req, res, roleLabel) => {
    try {
      const empId = req.user.employeeId;
      const userRoles = normalizeRoles(req.user?.userRoles);
      roleLabel = typeof roleLabel === "string" ? roleLabel.trim() : roleLabel;
      const isAuthorized =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");

      if (!isAuthorized)
        return res
          .status(403)
          .json({ error: "Not authorized to decline requests" });
      const approver = await Staff.findOne({ employeeId: empId });
      const approverName = approver
        ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
        : "";
      const { id } = req.params;
      const { remarks } = req.body;

      const request = await Request.findById(id);
      if (!request) return res.status(404).json({ error: "Request not found" });

      // ✅ Only approved or pending requests can be declined
      if (["completed", "declined"].includes(request.status)) {
        return res
          .status(400)
          .json({ error: "Request already completed or declined" });
      }

      // ✅ Update fields
      request.status = "declined";
      request.declinedBy = req.user.employeeId;
      request.declinedAt = new Date();
      request.remark = remarks || "Request declined by admin";

      // ✅ Record decline in approval history
      request.approvalHistory.push({
        stage: "Admin",
        approverEmployeeId: req.user.employeeId,
        approverName,
        approverRole: userRoles.join(", "),
        action: "Declined",
        remarks: remarks || "Request declined by admin",
        timestamp: new Date(),
      });

      await request.save();

      // ✅ Log in audit trail
      await logAudit(
        request._id,
        "Declined",
        "Admin",
        req.user.employeeId,
        userRoles.join(", "),
        remarks || "Request declined by admin",
        approverName
      );

      // ✅ (Optional) Send decline email if you want
      await sendDeclineRequestEmail(request);

      res.json({ message: "Request declined successfully", request });
    } catch (err) {
      console.error("Error declining request:", err);
      res.status(500).json({ error: "Server error while declining request" });
    }
  }
);

// Function to send Head notification email for access requests
// Signature: (hodEmail, request)
const sendHodNotificationEmail = async (hodEmail, requestDetails) => {
  const folderDetails = requestDetails.folders
    .map(
      (folder) =>
        `${folder.name}: Read (${folder.read ? "Yes" : "No"}), Write (${folder.write ? "Yes" : "No"
        })`
    )
    .join("<br>");

  const requestTypes = [];
  if (requestDetails.windowId) requestTypes.push("Window ID");
  if (requestDetails.internetId) requestTypes.push("Internet ID");
  if (requestDetails.emailId) {
    requestTypes.push("Email ID");
    if (requestDetails.internalAccess) requestTypes.push("- Internal Access");
    if (requestDetails.otherDomainAccess)
      requestTypes.push("- Outside Mail Access");
    if (requestDetails.mobileEmailAccess)
      requestTypes.push("- Email access on Mobile phone");
  }

  const url = `${process.env.APP_BASE_URL}/login2`;

  const requestId = requestDetails.requestNumber || requestDetails._id || "Unknown";
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: hodEmail,
    cc: requestDetails.requesterEmail || "", // ✅ CC the requester
    subject: `🔐Annexure-1: Windows ID, Email ID, and Internet Access Details - ${requestId}`,
    html: `
   <!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Access Request Notification</title>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
</head>
<body style="margin:0; padding:0; background:linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%); font-family:'Segoe UI', -apple-system, BlinkMacSystemFont, 'Inter', Arial, sans-serif; color:#2d3748; line-height:1.6;">
    
    <!-- Outer Wrapper -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%); padding:40px 0;">
      <tr>
        <td align="center">
          
          <!-- Inner Card -->
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:600px; margin:0 auto; background:#ffffff; border-radius:20px; overflow:hidden; box-shadow:0 10px 40px rgba(0,0,0,0.1);">
            
            <!-- Header Banner -->
            <tr>
              <td style="background:linear-gradient(90deg, #667eea 0%, #764ba2 100%); padding:24px 32px; text-align:center;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td align="center">
                     
                      <h1 style="color:#165283; margin:0; font-size:1.8rem; font-weight:600; letter-spacing:-0.5px;">Access Request Review</h1>
                     
                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Greeting -->
            <tr>
              <td style="padding:32px 32px 16px;">
                <p style="font-size:1.1rem; margin:0 0 8px;"><strong>Dear Head,</strong></p>
                <p style="margin:0; color:#4a5568; font-size:1rem;">A new access request has been submitted and requires your review. Please find the details below:</p>
              </td>
            </tr>

            <!-- Status Badge -->
            <tr>
              <td style="padding:0 32px 24px;">
                <span style="background:#fff5f5; color:#c53030; padding:6px 16px; border-radius:20px; font-size:0.85rem; font-weight:600; display:inline-block; border:1px solid #fed7d7;">
                  <i class="fas fa-clock" style="margin-right:6px;"></i> Pending Approval
                </span>
              </td>
            </tr>

            <!-- Main Content Grid -->
            <tr>
              <td style="padding:0 32px 32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                  <tr>
                    <td width="50%" valign="top" style="padding-right:12px;">
                      
                      <!-- Employee Card -->
                      <div style="background:#f8fafc; border-radius:12px; padding:20px; border-left:4px solid #667eea; box-shadow:0 4px 6px rgba(0,0,0,0.05);">
                        <div style="display:flex; align-items:center; margin-bottom:16px;">
                          
                          <h3 style="margin:0; color:#2d3748; font-size:1.1rem; font-weight:600;">Employee Details</h3>
                        </div>
                        
                        <table role="presentation" width="100%" cellspacing="0" cellpadding="8">
                          <tr>
                            <td style="color:#718096; font-weight:500; padding:6px 0; font-size:0.9rem;">Name:</td>
                            <td style="color:#2d3748; font-weight:600; padding:6px 0; font-size:0.95rem;">${requestDetails.firstName} ${requestDetails.secondName || ""} ${requestDetails.lastName}</td>
                          </tr>
                          <tr>
                            <td style="color:#718096; font-weight:500; padding:6px 0; font-size:0.9rem;">Employee ID:</td>
                            <td style="color:#2d3748; font-weight:600; padding:6px 0; font-size:0.95rem;">${requestDetails.employeeId}</td>
                          </tr>
                          <tr>
                            <td style="color:#718096; font-weight:500; padding:6px 0; font-size:0.9rem;">Department:</td>
                            <td style="color:#2d3748; font-weight:600; padding:6px 0; font-size:0.95rem;">${requestDetails.department}</td>
                          </tr>
                          <tr>
                            <td style="color:#718096; font-weight:500; padding:6px 0; font-size:0.9rem;">Designation:</td>
                            <td style="color:#2d3748; font-weight:600; padding:6px 0; font-size:0.95rem;">${requestDetails.designation}</td>
                          </tr>
                          <tr>
                            <td style="color:#718096; font-weight:500; padding:6px 0; font-size:0.9rem;">Request Date:</td>
                            <td style="color:#2d3748; font-weight:600; padding:6px 0; font-size:0.95rem;">${requestDetails.requestDate}</td>
                          </tr>
                        </table>
                      </div>

                    </td>
                    <td width="50%" valign="top" style="padding-left:12px;">
                      
                      <!-- Access Card -->
                      <div style="background:#f0f9ff; border-radius:12px; padding:20px; border-left:4px solid #4299e1; box-shadow:0 4px 6px rgba(0,0,0,0.05);">
                        <div style="display:flex; align-items:center; margin-bottom:16px;">
                          <h3 style="margin:0; color:#2d3748; font-size:1.1rem; font-weight:600;">Access Requirements</h3>
                        </div>
                        
                        <div style="margin-bottom:12px;">
                          <div style="color:#718096; font-weight:500; font-size:0.9rem; margin-bottom:4px;">Request Types:</div>
                          <div style="color:#2d3748; font-size:0.95rem;">${requestTypes.join("<br>")}</div>
                        </div>
                        
                        ${requestDetails.folders.length > 0
        ? `<div>
                                <div style="color:#718096; font-weight:500; font-size:0.9rem; margin-bottom:4px;">Folder Access:</div>
                                <div style="color:#2d3748; font-size:0.95rem;">${folderDetails}</div>
                              </div>`
        : ""
      }
                      </div>

                    </td>
                  </tr>
                </table>
              </td>
            </tr>

            <!-- Justification Section -->
            <tr>
              <td style="padding:0 32px 32px;">
                <div style="background:#fefcbf; border-radius:12px; padding:20px; border:1px solid #faf089;">
                  <div style="display:flex; align-items:flex-start; margin-bottom:12px;">
                    <div style="background:#d69e2e; color:#fff; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px; flex-shrink:0;">
                      <i class="fas fa-comment-alt" style="font-size:0.9rem;"><span style="font-size:1.1rem;">💬</span></i>
                    </div>
                    <div>
                      <h4 style="margin:0 0 4px; color:#744210; font-size:1rem; font-weight:600;">Justification</h4>
                      <p style="margin:0; color:#975a16; font-size:0.95rem; line-height:1.5;">${(
        requestDetails.justification || "-"
      )
        .toString()
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</p>
                    </div>
                  </div>
                </div>
              </td>
            </tr>

            <!-- CTA Section -->
            <tr>
              <td style="padding:0 32px 32px;">
                <div style="background:linear-gradient(90deg, #f7fafc 0%, #edf2f7 100%); border-radius:12px; padding:24px; text-align:center; border:1px solid #e2e8f0;">
                  <div style="margin-bottom:16px;">
                    <div style="background:#c53030; color:#fff; width:48px; height:48px; border-radius:50%; display:flex; align-items:center; justify-content:center; margin:0 auto 12px;">
                      <i class="fas fa-exclamation" style="font-size:1.2rem;"></i>
                    </div>
                    <h3 style="margin:0 0 8px; color:#2d3748; font-size:1.2rem; font-weight:600;">Action Required</h3>
                    <p style="margin:0; color:#718096; font-size:0.95rem;">Please review and approve or reject this access request</p>
                  </div>
                  <a href="${url}" style="background:linear-gradient(90deg, #667eea 0%, #764ba2 100%); color:#165283; text-decoration:none; padding:14px 32px; border-radius:10px; font-weight:600; display:inline-block; font-size:1rem; box-shadow:0 4px 12px rgba(102, 126, 234, 0.3); transition:all 0.3s ease;">
                    <i class="fas fa-external-link-alt" style="margin-right:8px;"></i> Review & Take Action
                  </a>
                </div>
              </td>
            </tr>

            <!-- Footer -->
            <!-- Footer -->
        <tr>
            <td style="background:#2d3748; padding:32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td valign="top" style="padding-right:24px;">
                            <h4 style="margin:0 0 20px; color:#fff; font-size:1.2rem; font-weight:600;">IT Support Team</h4>
                            <div style="margin-bottom:16px;">
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">📞</span>
                                    </div>
                                    <span style="color:#e2e8f0; font-size:0.95rem;">Ext: 251 / 2510</span>
                                </div>
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">✉️</span>
                                    </div>
                                    <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">helpdesk.it@apotheconpharma.com</a>
                                </div>
                                <div style="display:flex; align-items:center;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">🌐</span>
                                    </div>
                                    <a href="https://www.apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">www.apotheconpharma.com</a>
                                </div>
                            </div>
                        </td>
                        <td valign="top" style="text-align:right;">
                            <div style="margin-bottom:20px;">
                                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:50px; border-radius:10px; margin-bottom:12px;" />
                                <h4 style="margin:0 0 8px; color:#fff; font-size:1.2rem; font-weight:600;">Apothecon Pharmaceuticals</h4>
                                <p style="margin:0; color:#a0aec0; font-size:0.9rem; line-height:1.4;">Padra-Jambusar Highway, Village Dabhasa,<br>Tal. Padra, Vadodara, Gujarat 391440</p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border-top:1px solid #4a5568; padding-top:24px; margin-top:24px;">
                            <p style="margin:0; text-align:center; color:#a0aec0; font-size:0.85rem; line-height:1.4;">
                                This is an automated notification. Please do not reply to this email.<br>
                                © ${new Date().getFullYear()} Apothecon Pharmaceuticals Pvt. Ltd. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

          </table>
          <!-- End Inner Card -->

        </td>
      </tr>
    </table>

</body>
</html>


  `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);

    // ✅ Save the first Message-ID for threading
    if (!requestDetails.emailThreadId) {
      requestDetails.emailThreadId = info.messageId;
      await requestDetails.save();
      console.log(
        `📩 Stored emailThreadId for request ${requestDetails._id}: ${info.messageId}`
      );
    }

    console.log("Head notification email sent: " + info.response);
  } catch (error) {
    console.log("Error sending Head notification email:", error);
  }
};

async function sendRequestApprovalEmail({ name, email, role }, request) {
  const url = `${process.env.APP_BASE_URL}/login2`;

  // Fetch full history
  const logs = await AuditLog.find({ requestId: request._id }).sort({
    createdAt: 1,
  });

  // ✅ Use requester's email in CC
  const ccList = [];
  if (
    request.requesterEmail &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.requesterEmail)
  ) {
    ccList.push(request.requesterEmail);
  }

  const trailHtml = logs
    .map(
      (log) => `
    <tr>
     
      <td style="padding:6px;">${log.approverName || "-"}</td>
      <td style="padding:6px;">${log.action}</td>
      <td style="padding:6px;">${new Date(log.createdAt).toLocaleString()}</td>
    </tr>
  `
    )
    .join("");

  const approvalTrail = `
    <div style="background: #f8f9fa; border-radius: 12px; padding: 20px; margin: 20px 0;">
      <h3 style="color: #667eea; margin-top: 0; margin-bottom: 16px;">📜 Approval History</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem;" border="1" cellspacing="0" cellpadding="6">
        <tr style="background:#eef2ff; color:#333;">
         
          <th style="padding:8px;">Approver</th>
          <th style="padding:8px;">Action</th>
          <th style="padding:8px;">Date</th>
        </tr>
        ${trailHtml}
      </table>
    </div>
  `;

  const html = `
  <!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Access Request Approval</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    </style>
</head>
<body style="margin:0; padding:0; background:linear-gradient(135deg, #f6f8ff 0%, #eef1fa 100%); font-family:'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color:#1a202c; line-height:1.5;">
    
    <!-- Outer Container -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:650px; margin:32px auto; background:#ffffff; border-radius:20px; box-shadow:0 12px 40px rgba(102,126,234,0.12); overflow:hidden;">
        
        <!-- Header Banner -->
        <tr>
            <td style="background:linear-gradient(90deg, #667eea 0%, #5a67d8 100%); padding:28px 32px; text-align:center;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td align="center">
                            <h1 style="color:#165283; margin:0; font-size:1.8rem; font-weight:700; letter-spacing:-0.3px;">Access Request Approval</h1>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

        <!-- Main Content -->
        <tr>
            <td style="padding:32px;">

                <!-- Greeting -->
                <div style="margin-bottom:24px;">
                    <p style="font-size:1.1rem; color:#4a5568; margin:0 0 8px;">Dear <strong style="color:#2d3748;">${name}</strong>,</p>
                    <p style="font-size:1rem; color:#4a5568; margin:0;">
                        An access request requires your approval as <strong style="color:#667eea;">${role}</strong>.
                    </p>
                </div>


                <!-- Request Summary Card -->
                <div style="background:#f7fafc; border-radius:14px; border:1px solid #e2e8f0; padding:24px; margin-bottom:28px;">
                    <div style="display:flex; align-items:center; margin-bottom:20px;">
                        <div style="background:#667eea; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.3rem;">👤</span>
                        </div>
                        <div>
                            <p style="margin:4px 0 0; color:#718096; font-size:1.2rem;font-weight:600;">${request.firstName} ${request.lastName} - ${request.employeeId}</p>
                        </div>
                    </div>
                    
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                        <tr>
                            <td width="50%" valign="top" style="padding-right:12px;">
                                <div style="margin-bottom:12px;">
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Department</div>
                                    <div style="color:#2d3748; font-size:1rem; font-weight:600;">${request.department}</div>
                                </div>
                                <div style="margin-bottom:12px;">
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Designation</div>
                                    <div style="color:#2d3748; font-size:1rem; font-weight:600;">${request.designation}</div>
                                </div>
                            </td>
                            <td width="50%" valign="top" style="padding-left:12px;">
                                <div style="margin-bottom:12px;">
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Request Date</div>
                                    <div style="color:#2d3748; font-size:1rem; font-weight:600;">${request.requestDate || new Date().toLocaleDateString()}</div>
                                </div>
                                <div style="margin-bottom:12px;">
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Status</div>
                                    <span style="background:#fed7d7; color:#c53030; padding:4px 12px; border-radius:20px; font-size:0.85rem; font-weight:600;">Pending Approval</span>
                                </div>
                            </td>
                        </tr>
                    </table>
                </div>

                <!-- Justification Card -->
                <div style="background:#fefcbf; border-radius:14px; border:1px solid #faf089; padding:24px; margin-bottom:28px;">
                    <div style="display:flex; align-items:flex-start; margin-bottom:16px;">
                        <div style="background:#d69e2e; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.1rem;">💬</span>
                        </div>
                        <div>
                            <h3 style="margin:0 0 8px; color:#744210; font-size:1.1rem; font-weight:600;">Justification</h3>
                            <p style="margin:0; color:#975a16; font-size:0.95rem; line-height:1.6;">${(
      request.justification || "-"
    )
      .toString()
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")}</p>
                        </div>
                    </div>
                </div>

                <!-- Approval History -->
                <div style="background:#f8fafc; border-radius:14px; border:1px solid #e2e8f0; padding:24px; margin-bottom:28px;">
                    <div style="display:flex; align-items:center; margin-bottom:20px;">
                        <div style="background:#4c51bf; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.1rem;">📜</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#2d3748; font-size:1.1rem; font-weight:600;">Approval History</h3>
                            <p style="margin:4px 0 0; color:#718096; font-size:0.9rem;">Track of all actions taken on this request</p>
                        </div>
                    </div>
                    
                    <div style="overflow-x:auto;">
                        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse; min-width:400px;">
                            <thead>
                                <tr style="background:#edf2f7;">
                                    <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Approver</th>
                                    <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Action</th>
                                    <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Date & Time</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${logs
      .map(
        (log) => `
                                <tr style="border-bottom:1px solid #e2e8f0;">
                                    <td style="padding:12px 16px; font-size:0.95rem; color:#2d3748;">${log.approverName || "-"}</td>
                                    <td style="padding:12px 16px;">
                                        <span style="background:${log.action === "Approved" ? "#c6f6d5" : log.action === "Rejected" ? "#fed7d7" : "#e2e8f0"}; color:${log.action === "Approved" ? "#22543d" : log.action === "Rejected" ? "#742a2a" : "#4a5568"}; padding:4px 10px; border-radius:12px; font-size:0.85rem; font-weight:500;">
                                            ${log.action}
                                        </span>
                                    </td>
                                    <td style="padding:12px 16px; font-size:0.95rem; color:#718096;">${new Date(log.createdAt).toLocaleString()}</td>
                                </tr>
                                `
      )
      .join("")}
                            </tbody>
                        </table>
                    </div>
                    
                    ${logs.length === 0
      ? `
                    <div style="text-align:center; padding:24px;">
                        <div style="color:#a0aec0; font-size:0.95rem;">No approval actions recorded yet</div>
                    </div>
                    `
      : ""
    }
                </div>

                <!-- CTA Section -->
                <div style="background:linear-gradient(90deg, #f7fafc 0%, #edf2f7 100%); border-radius:16px; padding:28px; text-align:center; border:1px solid #cbd5e0; margin-bottom:32px;">
                    <div style="margin-bottom:20px;">
                        <div style="background:#667eea; color:#fff; width:56px; height:56px; border-radius:14px; display:flex; align-items:center; justify-content:center; margin:0 auto 16px; font-size:1.5rem;">
                            ✅
                        </div>
                        <h3 style="margin:0 0 8px; color:#2d3748; font-size:1.3rem; font-weight:600;">Your Approval Required</h3>
                        <p style="margin:0; color:#718096; font-size:1rem; max-width:400px; margin:0 auto;">Please review this request and take appropriate action</p>
                    </div>
                    
                    <a href="${url}" style="background:linear-gradient(90deg, #667eea 0%, #5a67d8 100%); color:#165283; text-decoration:none; padding:16px 40px; border-radius:12px; font-weight:600; font-size:1.05rem; display:inline-block; box-shadow:0 6px 20px rgba(102,126,234,0.3); transition:all 0.3s ease;">
                        <span style="margin-right:8px;">🔗</span> Review & Take Action
                    </a>
                </div>

            </td>
        </tr>

        <!-- Footer -->
        <tr>
            <td style="background:#2d3748; padding:32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td valign="top" style="padding-right:24px;">
                            <h4 style="margin:0 0 20px; color:#fff; font-size:1.2rem; font-weight:600;">IT Support Team</h4>
                            <div style="margin-bottom:16px;">
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">📞</span>
                                    </div>
                                    <span style="color:#e2e8f0; font-size:0.95rem;">Ext: 251 / 2510</span>
                                </div>
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">✉️</span>
                                    </div>
                                    <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">helpdesk.it@apotheconpharma.com</a>
                                </div>
                                <div style="display:flex; align-items:center;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">🌐</span>
                                    </div>
                                    <a href="https://www.apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">www.apotheconpharma.com</a>
                                </div>
                            </div>
                        </td>
                        <td valign="top" style="text-align:right;">
                            <div style="margin-bottom:20px;">
                                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:50px; border-radius:10px; margin-bottom:12px;" />
                                <h4 style="margin:0 0 8px; color:#fff; font-size:1.2rem; font-weight:600;">Apothecon Pharmaceuticals</h4>
                                <p style="margin:0; color:#a0aec0; font-size:0.9rem; line-height:1.4;">Padra-Jambusar Highway, Village Dabhasa,<br>Tal. Padra, Vadodara, Gujarat 391440</p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border-top:1px solid #4a5568; padding-top:24px; margin-top:24px;">
                            <p style="margin:0; text-align:center; color:#a0aec0; font-size:0.85rem; line-height:1.4;">
                                This is an automated notification. Please do not reply to this email.<br>
                                © ${new Date().getFullYear()} Apothecon Pharmaceuticals Pvt. Ltd. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

    </table>

</body>
</html>
  `;

  const requestId = request.requestNumber || request._id || "Unknown";
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    cc: ccList,
    subject: `🔐 Kindly Review & Approve:-[Annexure-1: Windows ID, Email ID, and Internet Access Details] - ${requestId}`,
    html,
  };

  // Keep threading
  if (request.emailThreadId) {
    mailOptions.inReplyTo = request.emailThreadId;
    mailOptions.references = [request.emailThreadId];
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    if (!request.emailThreadId) {
      request.emailThreadId = info.messageId;
      await request.save();
    }
    console.log(`Approval email sent to ${role} (${email}): ${info.response}`);
  } catch (err) {
    console.error("Error sending approval email:", err);
  }
}

async function sendCompletionEmail(request) {
  // ✅ Initialize CC list
  const ccList = new Set(); // Prevent duplicates

  const addIfValidEmail = (email) => {
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      ccList.add(email.trim().toLowerCase());
    }
  };

  addIfValidEmail(request.requesterEmail);
  addIfValidEmail(request.assignedEmailId);

  // Only add Windows/Internet IDs if they are actual emails
  [request.assignedWindowsId, request.assignedInternetId].forEach((id) => {
    if (id && id.includes("@")) addIfValidEmail(id);
  });

  // ✅ Fetch all IT Admins from database
  const itAdmins = await Staff.find({
    userRoles: "IT Admin",
    isActive: true,
  }).select("email");
  console.log(`📧 Found ${itAdmins.length} IT Admins for sendCompletionEmail`);

  itAdmins.forEach((admin) => {
    console.log(`   - Attempting to add IT Admin email: ${admin.email}`);
    addIfValidEmail(admin.email);
  });

  // ✅ Fetch all IT & SAP Head from database
  const itSapHeads = await Staff.find({
    userRoles: "IT & SAP Head",
    isActive: true,
  }).select("email");
  console.log(`📧 Found ${itSapHeads.length} IT & SAP Heads for sendCompletionEmail`);

  itSapHeads.forEach((head) => {
    console.log(`   - Attempting to add IT & SAP Head email: ${head.email}`);
    addIfValidEmail(head.email);
  });

  const html = `
  <!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Access Request Completed</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    </style>
</head>
<body style="margin:0; padding:0; background:linear-gradient(135deg, #f6f8ff 0%, #eef1fa 100%); font-family:'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color:#1a202c; line-height:1.5;">
    
    <!-- Main Container -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:650px; margin:32px auto; background:#ffffff; border-radius:24px; box-shadow:0 16px 48px rgba(102,126,234,0.15); overflow:hidden;">
        
        <!-- Content Area -->
        <tr>
            <td style="padding:40px 32px;">

                <!-- Greeting -->
                <div style="margin-bottom:32px;">
                    <p style="font-size:1.2rem; color:#4a5568; margin:0 0 12px;"><strong style="color:#2d3748;">Dear Sir,</strong></p>
                    <p style="font-size:1.1rem; color:#4a5568; margin:0; line-height:1.6;">
                        The access request for <strong style="color:#667eea;">${request.firstName} ${request.lastName}</strong> 
                        has been successfully completed and all credentials have been assigned.
                    </p>
                </div>

                <!-- Completion Badge -->
                <div style="background:#c6f6d5; border:2px solid #9ae6b4; border-radius:12px; padding:16px 20px; margin:24px 0 32px; display:flex; align-items:center; justify-content:center;">
                    <div style="display:flex; align-items:center;">
                        <div style="background:#38a169; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                            <span style="font-size:1.3rem;">✓</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#22543d; font-size:1.3rem; font-weight:600;">Completed Successfully</h3>
                            <p style="margin:4px 0 0; color:#2f855a; font-size:0.95rem;">All access requirements have been fulfilled</p>
                        </div>
                    </div>
                </div>

                <!-- Two Column Layout -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:32px;">
                    <tr>
                        <!-- Employee Details Card -->
                        <td width="50%" valign="top" style="padding-right:16px;">
                            <div style="background:#f7fafc; border-radius:16px; border:1px solid #e2e8f0; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#667eea; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">👤</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Employee Details</h3>
                                </div>
                                
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Name</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.firstName} ${request.lastName}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Employee ID</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.employeeId}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Department</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.department}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Designation</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.designation || "-"}</div>
                                        </td>
                                    </tr>
                                </table>
                            </div>
                        </td>

                        <!-- Credentials Card -->
                        <td width="50%" valign="top" style="padding-left:16px;">
                            <div style="background:#f0f9ff; border-radius:16px; border:1px solid #bee3f8; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#4299e1; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">🔑</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Assigned Credentials</h3>
                                </div>
                                
                                <div style="margin-bottom:24px;">
                                    <div style="background:#ffffff; border:1px solid #cbd5e0; border-radius:12px; padding:20px;">
                                        <div style="margin-bottom:16px;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Windows ID</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.assignedWindowsId || "<span style='color:#a0aec0;'>Not assigned</span>"}</div>
                                        </div>
                                        <div style="margin-bottom:16px;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Email ID</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.assignedEmailId || "<span style='color:#a0aec0;'>Not assigned</span>"}</div>
                                        </div>
                                        <div>
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Internet ID</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.assignedInternetId || "<span style='color:#a0aec0;'>Not assigned</span>"}</div>
                                        </div>
                                    </div>
                                </div>
                                
                                <div style="background:#c6f6d5; border-radius:10px; padding:12px 16px; text-align:center;">
                                    <p style="margin:0; color:#22543d; font-size:0.9rem; font-weight:500;">
                                        <span style="margin-right:6px;">ℹ️</span> Credentials have been activated
                                    </p>
                                </div>
                            </div>
                        </td>
                    </tr>
                </table>

                <!-- Remarks Section -->
                ${request.remark
      ? `
                <div style="background:#fef3c7; border-radius:16px; border:1px solid #fcd34d; padding:28px; margin-bottom:32px;">
                    <div style="display:flex; align-items:flex-start;">
                        <div style="background:#d97706; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.2rem;">📝</span>
                        </div>
                        <div style="flex:1;">
                            <h3 style="margin:0 0 12px; color:#92400e; font-size:1.2rem; font-weight:600;">Completion Remarks</h3>
                            <div style="background:#ffffff; border-radius:10px; padding:16px; border:1px solid #fcd34d;">
                                <p style="margin:0; color:#78350f; font-size:0.95rem; line-height:1.6;">${request.remark}</p>
                            </div>
                        </div>
                    </div>
                </div>
                `
      : ""
    }
            </td>
        </tr>

        <!-- Footer -->
        <tr>
            <td style="background:#2d3748; padding:32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td valign="top" style="padding-right:24px;">
                            <h4 style="margin:0 0 20px; color:#fff; font-size:1.2rem; font-weight:600;">IT Support Team</h4>
                            <div style="margin-bottom:16px;">
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">📞</span>
                                    </div>
                                    <span style="color:#e2e8f0; font-size:0.95rem;">Ext: 251 / 2510</span>
                                </div>
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">✉️</span>
                                    </div>
                                    <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">helpdesk.it@apotheconpharma.com</a>
                                </div>
                                <div style="display:flex; align-items:center;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">🌐</span>
                                    </div>
                                    <a href="https://www.apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">www.apotheconpharma.com</a>
                                </div>
                            </div>
                        </td>
                        <td valign="top" style="text-align:right;">
                            <div style="margin-bottom:20px;">
                                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:50px; border-radius:10px; margin-bottom:12px;" />
                                <h4 style="margin:0 0 8px; color:#fff; font-size:1.2rem; font-weight:600;">Apothecon Pharmaceuticals</h4>
                                <p style="margin:0; color:#a0aec0; font-size:0.9rem; line-height:1.4;">Padra-Jambusar Highway, Village Dabhasa,<br>Tal. Padra, Vadodara, Gujarat 391440</p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border-top:1px solid #4a5568; padding-top:24px; margin-top:24px;">
                            <p style="margin:0; text-align:center; color:#a0aec0; font-size:0.85rem; line-height:1.4;">
                                This is an automated notification. Please do not reply to this email.<br>
                                © ${new Date().getFullYear()} Apothecon Pharmaceuticals Pvt. Ltd. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

    </table>

</body>
</html>`;

  const requestId = request.requestNumber || request._id || "Unknown";
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: request.hodEmail, // main recipient
    cc: [...Array.from(ccList), "helpdesk.it@apotheconpharma.com"],
    subject: `✅ Access Granted: ${request.firstName} ${request.lastName} - ${requestId}`,
    html,
  };

  // ✅ Log email recipients
  console.log(`📧 sendCompletionEmail recipients - TO: ${request.hodEmail}, CC: ${Array.from(ccList).join(", ")}`);

  // ✅ Maintain email threading if applicable
  if (request.emailThreadId) {
    mailOptions.inReplyTo = request.emailThreadId;
    mailOptions.references = [request.emailThreadId];
  }

  try {
    const info = await transporter.sendMail(mailOptions);

    if (!request.emailThreadId) {
      request.emailThreadId = info.messageId;
      await request.save();
      console.log(
        `📩 Stored emailThreadId for request ${request._id}: ${info.messageId}`
      );
    }

    console.log(
      `Completion email sent for request ${request._id}: ${info.response}`
    );
  } catch (err) {
    console.error("Error sending completion email:", err);
  }
}

async function sendDeclineRequestEmail(request, approverName, role, remarks) {
  try {
    const url = `${process.env.APP_BASE_URL}/login2`;

    // 🧩 Find requester details
    const requester = await Staff.findOne({
      employeeId: request.requesterEmpId,
    });

    // 🧩 Initialize CC list
    const ccList = [];

    // Add requester’s email to CC
    if (
      request.requesterEmail &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.requesterEmail)
    ) {
      ccList.push(request.requesterEmail.trim());
    }

    // Fetch audit logs for approval history
    const logs = await AuditLog.find({ requestId: request._id }).sort({
      createdAt: 1,
    });

    const trailHtml = logs
      .map(
        (log) => `
        <tr>
          <td style="padding:6px;">${log.approverName || "-"}</td>
          <td style="padding:6px; color:${log.action === "Declined" ? "red" : "green"
          };">${log.action}</td>
          <td style="padding:6px;">${new Date(
            log.createdAt
          ).toLocaleString()}</td>
        </tr>`
      )
      .join("");

    const approvalTrail = `
      <div style="background: #f8f9fa; border-radius: 12px; padding: 20px; margin: 20px 0;">
        <h3 style="color: #d9534f; margin-top: 0; margin-bottom: 16px;">📜 Approval History</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem;" border="1" cellspacing="0" cellpadding="6">
          <tr style="background:#ffeaea; color:#333;">
            <th style="padding:8px;">Approver</th>
            <th style="padding:8px;">Action</th>
            <th style="padding:8px;">Date</th>
          </tr>
          ${trailHtml}
        </table>
      </div>`;

    const html = `
      <html>
        <body style="font-family: Arial, sans-serif; background:#f9f9f9; padding:20px;">
          <div style="max-width:650px; margin:auto; background:#fff; border-radius:12px; padding:20px; box-shadow:0 4px 10px rgba(0,0,0,0.1);">
          
            <h3>Employee Details</h3>
            <ul>
              <li><b>Name:</b> ${request.firstName} ${request.lastName}</li>
              <li><b>Employee ID:</b> ${request.employeeId}</li>
              <li><b>Department:</b> ${request.department}</li>
              <li><b>Designation:</b> ${request.designation || "-"}</li>
              <li><b>Justification:</b> ${(request.justification || "-")
        .toString()
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</li>
            </ul>

            <h3>⚖️ Decision</h3>
            <ul>
              <li><b>Declined By:</b> ${approverName} (${role})</li>
              <li><b>Remarks:</b> ${remarks || "No remarks provided"}</li>
              <li><b>Date:</b> ${new Date().toLocaleString()}</li>
            </ul>

            ${approvalTrail}

            <div style="background: #fff3cd; border: 1px solid #ffeaa7; border-radius: 12px; padding: 20px; margin: 20px 0;">
              <h3 style="color: #856404; margin-top: 0; margin-bottom: 16px;">⚠️ Action Required</h3>
              <p>Please review the declined request.</p>
                <tr><td style="padding-top:8px;">
              <a href="${url}" style="display:inline-block; background:#667eea; color:#fff; text-decoration:none; padding:12px 20px; border-radius:8px; font-weight:bold;">🔗 Review Request</a>
            </td></tr>
            </div>

            <div style="background: #f8fafd; font-size: 0.9rem; padding: 18px 24px; border-top: 1px solid #e0e7ff;">
              <table style="width:100%; font-family: Arial, sans-serif; font-size: 0.9rem; color:#333;">
                <tr>
                  <td style="width:50%; vertical-align: top;">
                    <p style="margin:0; font-weight:bold; font-size:1.5rem;">IT Team</p>
                    <p style="margin:0; color:#555;">Ext:- 251/2510</p>
                    <p style="margin:4px 0;">
                      <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#667eea; text-decoration:none;">helpdesk.it@apotheconpharma.com</a>
                    </p>
                  </td>
                  <td style="width:50%; text-align:right; vertical-align: top;">
                    <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:60px;">
                    <p style="margin:4px 0; font-weight:bold; color:#0073aa;">Apothecon Pharmaceuticals Pvt. Ltd.</p>
                    <p style="margin:0; color:#555;">Padra-Jambusar Highway,<br>Village Dabhasa, Tal. Padra<br>Vadodara, Gujarat 391440</p>
                  </td>
                </tr>
              </table>
            </div>
          </div>
        </body>
      </html>`;

    // 🧩 Send email
    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: request.hodEmail, // ✅ Department Head gets main mail
      cc: ccList, // ✅ Only CC requester email
      subject: `❌ Declined:- [Annexure-1: Windows ID, Email ID, and Internet Access Details]`,
      html,
    };

    try {
      const info = await transporter.sendMail(mailOptions);

      if (!request.emailThreadId) {
        request.emailThreadId = info.messageId;
        await request.save();
        console.log(
          `📩 Stored emailThreadId for request ${request._id}: ${info.messageId}`
        );
      }

      console.log(
        `Completion email sent for request ${request._id}: ${info.response}`
      );
    } catch (err) {
      console.error("Error sending completion email:", err);
    }
  } catch (err) {
    console.error("Error sending decline email:", err);
  }
}

async function sendHoldNotificationEmail(
  request,
  approverName,
  name,
  role,
  holdRemarks,
  remarks,
) {
  try {
    const url = `${process.env.APP_BASE_URL}/login2`;

    // Fetch audit history
    const logs = await AuditLog.find({ requestId: request._id }).sort({
      createdAt: 1,
    });

    // CC list
    const ccList = [];
    if (
      request.requesterEmail &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.requesterEmail)
    ) {
      ccList.push(request.requesterEmail.trim());
    }

    // Generate folder access details if present
    const folderDetails = request.folders && request.folders.length > 0
      ? request.folders
        .map(
          (folder) =>
            `${folder.name}: Read (${folder.read ? "Yes" : "No"}), Write (${folder.write ? "Yes" : "No"
            })`
        )
        .join("<br>")
      : "No folder access requested";

    // Generate request types
    const requestTypes = [];
    if (request.windowId) requestTypes.push("Window ID");
    if (request.internetId) requestTypes.push("Internet ID");
    if (request.emailId) {
      requestTypes.push("Email ID");
      if (request.internalAccess) requestTypes.push("- Internal Access");
      if (request.otherDomainAccess)
        requestTypes.push("- Outside Mail Access");
      if (request.mobileEmailAccess)
        requestTypes.push("- Email access on Mobile phone");
    }

    // Generate audit trail HTML
    const trailHtml = logs
      .map(
        (log) => `
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:12px 16px; font-size:0.95rem; color:#2d3748;">${log.approverName || "-"}</td>
            <td style="padding:12px 16px;">
              <span style="background:${log.action === "Approved"
            ? "#c6f6d5"
            : log.action === "Rejected" || log.action === "Declined"
              ? "#fed7d7"
              : log.action === "Hold"
                ? "#fed7d7"
                : "#e2e8f0"
          }; color:${log.action === "Approved"
            ? "#22543d"
            : log.action === "Rejected" || log.action === "Declined"
              ? "#742a2a"
              : log.action === "Hold"
                ? "#742a2a"
                : "#4a5568"
          }; padding:4px 10px; border-radius:12px; font-size:0.85rem; font-weight:500;">
                ${log.action}
              </span>
            </td>
            <td style="padding:12px 16px; font-size:0.95rem; color:#718096;">${new Date(
            log.createdAt
          ).toLocaleString()}</td>
          </tr>`
      )
      .join("");

    const approvalTrail = `
      <div style="background:#f8fafc; border-radius:14px; border:1px solid #e2e8f0; padding:24px; margin-bottom:28px;">
        <div style="display:flex; align-items:center; margin-bottom:20px;">
          <div style="background:#4c51bf; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
            <span style="font-size:1.1rem;">📜</span>
          </div>
          <div>
            <h3 style="margin:0; color:#2d3748; font-size:1.1rem; font-weight:600;">Approval History</h3>
            <p style="margin:4px 0 0; color:#718096; font-size:0.9rem;">Track of all actions taken on this request</p>
          </div>
        </div>
        
        <div style="overflow-x:auto;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse; min-width:400px;">
            <thead>
              <tr style="background:#edf2f7;">
                <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Approver</th>
                <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Action</th>
                <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Date & Time</th>
              </tr>
            </thead>
            <tbody>
              ${logs.length > 0 ? trailHtml : `
                <tr>
                  <td colspan="3" style="padding:24px; text-align:center; color:#a0aec0; font-size:0.95rem;">
                    No approval actions recorded yet
                  </td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const html = `
    <!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Access Request On Hold</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    </style>
</head>
<body style="margin:0; padding:0; background:linear-gradient(135deg, #f6f8ff 0%, #eef1fa 100%); font-family:'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color:#1a202c; line-height:1.5;">
    
    <!-- Outer Container -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:650px; margin:32px auto; background:#ffffff; border-radius:20px; box-shadow:0 12px 40px rgba(102,126,234,0.12); overflow:hidden;">
        
        <!-- Header Banner -->
        <tr>
            <td style="background:linear-gradient(90deg, #f59e0b 0%, #d97706 100%); padding:28px 32px; text-align:center;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td align="center">
                            <h1 style="color:#165283; margin:0; font-size:1.8rem; font-weight:700; letter-spacing:-0.3px;">Access Request On Hold</h1>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

        <!-- Main Content -->
        <tr>
            <td style="padding:32px;">

                <!-- Greeting -->
                <div style="margin-bottom:24px;">
                    <p style="font-size:1.1rem; color:#4a5568; margin:0 0 8px;">Dear <strong style="color:#2d3748;">Sir</strong>,</p>
                    <p style="font-size:1rem; color:#4a5568; margin:0;">
                        An access request has been put on hold by <strong style="color:#f59e0b;">${approverName} </strong>.
                    </p>
                </div>

                <!-- On Hold Badge -->
                <div style="background:#fffbeb; border:2px solid #f59e0b; border-radius:12px; padding:16px 20px; margin:24px 0 32px; display:flex; align-items:center; justify-content:center;">
                    <div style="display:flex; align-items:center;">
                        <div style="background:#f59e0b; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                            <span style="font-size:1.3rem;">⏸️</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#92400e; font-size:1.3rem; font-weight:600;">Request On Hold</h3>
                        </div>
                    </div>
                </div>

                <!-- Two Column Layout -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:32px;">
                    <tr>
                        <!-- Employee Details Card -->
                        <td width="50%" valign="top" style="padding-right:16px;">
                            <div style="background:#f7fafc; border-radius:16px; border:1px solid #e2e8f0; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#667eea; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">👤</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Employee Details</h3>
                                </div>
                                
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Name</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.firstName} ${request.secondName || ""} ${request.lastName}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Employee ID</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.employeeId}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Department</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.department}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Designation</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.designation || "-"}</div>
                                        </td>
                                    </tr>
                                </table>
                            </div>
                        </td>

                        <!-- Hold Details Card -->
                        <td width="50%" valign="top" style="padding-left:16px;">
                            <div style="background:#fffbeb; border-radius:16px; border:1px solid #f59e0b; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#f59e0b; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">📋</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Hold Details</h3>
                                </div>
                                
                                <div style="margin-bottom:24px;">
                                    <div style="background:#ffffff; border:1px solid #fde68a; border-radius:12px; padding:20px;">
                                        <div>
                                            <div style="color:#92400e; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Remarks</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${role}</div>
                                        </div>
                                    </div>
                                </div>
                                
                                <div style="background:#fef3c7; border-radius:10px; padding:12px 16px; text-align:center;">
                                    <p style="margin:0; color:#92400e; font-size:0.9rem; font-weight:500;">
                                        <span style="margin-right:6px;">ℹ️</span> This request will remain on hold until further action
                                    </p>
                                </div>
                            </div>
                        </td>
                    </tr>
                </table>

                <!-- Access Requirements Card -->
                <div style="background:#f0f9ff; border-radius:14px; border:1px solid #bee3f8; padding:24px; margin-bottom:28px;">
                    <div style="display:flex; align-items:center; margin-bottom:20px;">
                        <div style="background:#4299e1; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.1rem;">🔐</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#2d3748; font-size:1.1rem; font-weight:600;">Access Requirements</h3>
                            <p style="margin:4px 0 0; color:#718096; font-size:0.9rem;">Requested access permissions</p>
                        </div>
                    </div>
                    
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
                        <div>
                            <h4 style="margin:0 0 8px; color:#4a5568; font-size:1rem; font-weight:600;">Request Types:</h4>
                            <div style="color:#2d3748; font-size:0.95rem; line-height:1.6;">
                                ${requestTypes.length > 0 ? requestTypes.join("<br>") : "No specific access requested"}
                            </div>
                        </div>
                        <div>
                            <h4 style="margin:0 0 8px; color:#4a5568; font-size:1rem; font-weight:600;">Folder Access:</h4>
                            <div style="color:#2d3748; font-size:0.95rem; line-height:1.6;">
                                ${folderDetails}
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Justification Card -->
                <div style="background:#fefcbf; border-radius:14px; border:1px solid #faf089; padding:24px; margin-bottom:28px;">
                    <div style="display:flex; align-items:flex-start; margin-bottom:16px;">
                        <div style="background:#d69e2e; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.1rem;">💬</span>
                        </div>
                        <div>
                            <h3 style="margin:0 0 8px; color:#744210; font-size:1.1rem; font-weight:600;">Justification</h3>
                            <p style="margin:0; color:#975a16; font-size:0.95rem; line-height:1.6;">${(request.justification || "No justification provided")
        .toString()
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
      }</p>
                        </div>
                    </div>
                </div>

                <!-- Approval History -->
                ${approvalTrail}


            </td>
        </tr>

        <!-- Footer -->
        <tr>
            <td style="background:#2d3748; padding:32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td valign="top" style="padding-right:24px;">
                            <h4 style="margin:0 0 20px; color:#fff; font-size:1.2rem; font-weight:600;">IT Support Team</h4>
                            <div style="margin-bottom:16px;">
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">📞</span>
                                    </div>
                                    <span style="color:#e2e8f0; font-size:0.95rem;">Ext: 251 / 2510</span>
                                </div>
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">✉️</span>
                                    </div>
                                    <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">helpdesk.it@apotheconpharma.com</a>
                                </div>
                                <div style="display:flex; align-items:center;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">🌐</span>
                                    </div>
                                    <a href="https://www.apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">www.apotheconpharma.com</a>
                                </div>
                            </div>
                        </td>
                        <td valign="top" style="text-align:right;">
                            <div style="margin-bottom:20px;">
                                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:50px; border-radius:10px; margin-bottom:12px;" />
                                <h4 style="margin:0 0 8px; color:#fff; font-size:1.2rem; font-weight:600;">Apothecon Pharmaceuticals</h4>
                                <p style="margin:0; color:#a0aec0; font-size:0.9rem; line-height:1.4;">Padra-Jambusar Highway, Village Dabhasa,<br>Tal. Padra, Vadodara, Gujarat 391440</p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border-top:1px solid #4a5568; padding-top:24px; margin-top:24px;">
                            <p style="margin:0; text-align:center; color:#a0aec0; font-size:0.85rem; line-height:1.4;">
                                This is an automated notification. Please do not reply to this email.<br>
                                © ${new Date().getFullYear()} Apothecon Pharmaceuticals Pvt. Ltd. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

    </table>

</body>
</html>`;

    // Send email
    const requestId = request.requestNumber || request._id || "Unknown";
    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: request.hodEmail, // Department Head
      cc: ccList, // CC requester
      subject: `⚠️ Access Request On Hold: ${request.firstName} ${request.lastName} - ${requestId}`,
      html,
    };

    // Maintain email threading if applicable
    if (request.emailThreadId) {
      mailOptions.inReplyTo = request.emailThreadId;
      mailOptions.references = [request.emailThreadId];
    }

    const info = await transporter.sendMail(mailOptions);

    if (!request.emailThreadId) {
      request.emailThreadId = info.messageId;
      await request.save();
      console.log(
        `📩 Stored emailThreadId for request ${request._id}: ${info.messageId}`
      );
    }

    console.log(
      `Hold notification email sent for request ${request._id}: ${info.response}`
    );
  } catch (err) {
    console.error("Error sending hold notification email:", err);
  }
}

app.post("/api/resubmit/:requestId", authenticateToken, async (req, res) => {
  try {
    const { remarks } = req.body;
    const request = await Request.findById(req.params.requestId);
    const staff = await Staff.findOne({ employeeId: req.user.employeeId });
    const approverName = staff
      ? `${staff.firstName} ${staff.lastName}`
      : req.user.firstName || req.user.username || "Unknown";

    if (!request) return res.status(404).json({ error: "Request not found" });

    if (
      request.status !== "declined" ||
      request.employeeId !== req.user.employeeId
    ) {
      return res
        .status(403)
        .json({ error: "You cannot resubmit this request." });
    }

    // Reset status and timestamp
    request.status = "pending";
    request.declinedStage = undefined;
    request.submittedAt = new Date();

    const isGm = isGeneralManagerOrAbove(request.designation);

    if (!isGm) {
      // Find or create department head stage
      let deptStage = request.approvalStages.find(
        (s) => s.department === request.department
      );
      if (!deptStage) {
        deptStage = {
          stage: `${request.department} Head`,
          department: request.department,
          approverId: null,
          status: "pending",
        };
        request.approvalStages.unshift(deptStage);
      } else {
        deptStage.status = "pending";
        deptStage.approverId = null;
      }
    }

    // Set currentStage from folder-aware / standard approval flow
    const restartFlow = approvalFlowForDepartment(
      request.department,
      getApprovalFlowOptionsForRequest(request)
    );
    request.currentStage = restartFlow[0] || (isGm ? "HR & ADMIN Head" : `${request.department} Head`);

    // Log approval history
    request.approvalHistory.push({
      stage: "User",
      approverEmployeeId: req.user.employeeId,
      approverName: approverName,
      approverRole: req.user.userRole,
      action: "Resubmitted",
      remarks: remarks || "Resubmitted by user",
      createdAt: new Date(),
    });

    // Save request and log audit
    await request.save();
    await logAudit(
      request._id,
      "Resubmitted",
      "User",
      req.user.employeeId,
      req.user.userRole,
      remarks || "Resubmitted by user",
      approverName
    );

    res.json({ message: "Request resubmitted successfully." });
  } catch (err) {
    console.error("Resubmit error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.patch(
  "/api/requests/:id/resubmit-after-completion",
  authenticateToken,
  async (req, res) => {
    try {
      const { remarks } = req.body;
      const { id } = req.params;
      const empId = req.user.employeeId;
      const userRoles = req.user.userRoles || [];

      const request = await Request.findById(id);
      if (!request) return res.status(404).json({ error: "Request not found" });

      // Only allow original requester, current assigned user, or IT/Admin
      const isOriginalRequester =
        request.requesterEmpId?.toString() === empId.toString();
      const isCurrentUser = request.employeeId?.toString() === empId.toString();
      const isITAdmin =
        userRoles.includes("IT Admin") || userRoles.includes("Admin");

      if (!isOriginalRequester && !isCurrentUser && !isITAdmin) {
        return res
          .status(403)
          .json({ error: "You cannot resubmit this request." });
      }

      if (request.status !== "completed" && request.status !== "resubmitted") {
        return res
          .status(400)
          .json({ error: "Only completed requests can be resubmitted." });
      }

      // Reset flow (folder-only skips HR & Management; GM+ skips HOD)
      const restartFlow = approvalFlowForDepartment(
        request.department,
        getApprovalFlowOptionsForRequest(request)
      );
      const isGm = isGeneralManagerOrAbove(request.designation);
      const deptHeadRole = restartFlow[0] || (isGm ? "HR & ADMIN Head" : `${request.department} Head`);
      const itAdminRole = "IT Admin";

      request.status = "resubmitted";
      request.currentStage = deptHeadRole;
      request.approvalStages = [
        ...restartFlow.map((stage) => ({
          stage,
          status: "pending",
          approverId: null,
        })),
        { stage: itAdminRole, status: "pending", approverId: null },
      ];

      // Approval history
      const staff = await Staff.findOne({ employeeId: empId });
      const approverName = staff
        ? `${staff.firstName} ${staff.secondName || ""} ${staff.lastName}`.trim()
        : req.user.username || "User";

      request.approvalHistory.push({
        stage: "User",
        approverEmployeeId: empId,
        approverName,
        approverRole: isITAdmin ? "Admin/IT Admin" : "User",
        action: "Resubmitted",
        remarks: remarks || "Resubmitted after completion",
        date: new Date(),
      });

      // Resolve HOD (not needed for GM+)
      let finalHodId = request.hodEmployeeId;
      let finalHodEmail = request.hodEmail;

      if (
        !isGm &&
        (!finalHodId ||
          !finalHodEmail ||
          !(await isActiveStaff(finalHodId)))
      ) {
        const hod = await getHodByDepartment(request.department);
        if (hod) {
          finalHodId = hod.employeeId;
          finalHodEmail = hod.email;
          // Update request for future reference
          request.hodEmployeeId = finalHodId;
          request.hodEmail = finalHodEmail;
        } else {
          console.warn("HOD not found for department:", request.department);
        }
      }

      await request.save();

      // Audit log
      try {
        await logAudit(
          request._id,
          "Resubmitted",
          isITAdmin ? "Admin/IT Admin" : "User",
          empId,
          userRoles.join(", "),
          remarks || "Resubmitted after completion",
          approverName
        );
      } catch (auditErr) {
        console.error("Audit log failed:", auditErr);
      }

      // Notify approver
      if (isGm) {
        try {
          const hrApprovers = await Staff.find({
            userRoles: { $in: [deptHeadRole] },
            isActive: true,
          });
          await Promise.all(
            hrApprovers.map((approver) =>
              sendRequestApprovalEmail(
                {
                  name: `${approver.firstName} ${approver.lastName}`,
                  email: approver.email,
                  role: deptHeadRole,
                  cc: request.requesterEmail || "",
                },
                request
              )
            )
          );
        } catch (err) {
          console.error("HR Head mail error after resubmit:", err);
        }
      } else {
        const deptHead = await Staff.findOne({
          userRoles: deptHeadRole,
          isActive: true,
        });
        if (deptHead?.email) {
          await sendHodNotificationEmail(deptHead.email, request);
        }
      }
      return res.json({
        message: "Request resubmitted successfully.",
        request,
      });
    } catch (err) {
      console.error("Resubmit error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// PATCH /api/requests/:id/modify
app.patch("/api/requests/:id/modify", authenticateToken, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = { ...req.body };

    // ✅ Normalize remarks field from client to schema field
    if (updates.remarks != null && updates.remark == null) {
      updates.remark = updates.remarks;
    }
    delete updates.remarks;

    const staff = await Staff.findOne({ employeeId: req.user.employeeId });
    if (!staff) return res.status(404).json({ error: "Staff not found" });

    const request = await Request.findById(id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    // 🧠 Safe name handling
    const approverName =
      `${staff.firstName || ""} ${staff.secondName || ""} ${staff.lastName || ""}`.trim() || "Unknown";
    const modifierName = approverName;

    // 🧩 Fix: Ensure roles always an array
    const userRoles = normalizeRoles(staff.userRoles);

    // ✅ Permission check (Admin / IT Admin / IT Head / matching stage)
    const allowed =
      userRoles.includes("Admin") ||
      userRoles.includes("IT Admin") ||
      userRoles.includes("IT & SAP Head") ||
      userRoles.includes(request.currentStage) ||
      (userRoles.includes("User") && request.status !== "approved");

    if (!allowed) {
      return res
        .status(403)
        .json({ error: "Not allowed to modify this request at current stage" });
    }

    // ✅ Track changed fields
    const oldValues = {};
    const newValues = {};

    Object.keys(updates).forEach((key) => {
      const schemaPath = request.schema.path(key);
      if (!schemaPath) return;

      // Compare folders without mongoose internals
      let currentVal = request[key];
      let nextVal = updates[key];
      if (key === "folders") {
        currentVal = (request.folders || []).map((f) => ({
          name: f.name || "",
          read: !!f.read,
          write: !!f.write,
        }));
        nextVal = (updates.folders || []).map((f) => ({
          name: f.name || "",
          read: !!f.read,
          write: !!f.write,
        }));
      }

      if (JSON.stringify(currentVal) !== JSON.stringify(nextVal)) {
        oldValues[key] = currentVal;
        newValues[key] = nextVal;
        request[key] = nextVal;
        if (key === "folders") request.markModified("folders");
      }
    });

    // ✅ Save modification history (match schema fields)
    request.modificationHistory = request.modificationHistory || [];
    request.modificationHistory.push({
      modifiedById: staff.employeeId,
      modifiedByName: modifierName,
      role: userRoles.join(", "),
      changes: { old: oldValues, new: newValues },
      modifiedAt: new Date(),
    });

    await request.save();

    // ✅ Audit log: store role as string (join array safely)
    await logAudit(
      request._id,
      "Edited",
      "Modification",
      staff.employeeId,
      userRoles.join(", "),
      JSON.stringify({ old: oldValues, new: newValues }),
      modifierName
    );

    res.json({
      success: true,
      message: "Request updated successfully",
      request,
    });
  } catch (err) {
    console.error("Modify request error:", err);
    res.status(500).json({ error: "Internal server error" });
  }
});

//AssetRequest schema
const assetRequestSchema = new mongoose.Schema(
  {
    firstName: String,
    secondName: String,
    lastName: String,
    department: String,
    designation: String,
    employeeId: { type: String, required: true },
    requestNumber: { type: String, unique: true, index: true },
    justification: { type: String, default: "" },

    assetRequest: {
      laptop: { type: Boolean, default: false },
      desktop: { type: Boolean, default: false },
      printer: { type: Boolean, default: false },
      monitor: { type: Boolean, default: false },
      storage: { type: Boolean, default: false },
      other: { type: Boolean, default: false },
      otherText: { type: String, default: "" },
    },

    requesterEmpId: { type: String, required: true },
    requesterName: { type: String, required: true },
    requesterEmail: { type: String, required: true },
    requestDate: { type: String },
    hodEmployeeId: { type: String },
    hodEmail: { type: String },
    status: {
      type: String,
      enum: [
        "pending",
        "approved",
        "declined",
        "completed",
        "resubmitted",
        "onhold",
        "reverted",
      ],
      default: "pending",
    },
    currentStage: { type: String },

    approvalHistory: [
      {
        stage: String,
        approverEmployeeId: String,
        approverName: String,
        approverRole: String,
        action: {
          type: String,
          enum: [
            "Submitted",
            "Approved",
            "Declined",
            "Resubmitted",
            "Completed",
            "Edited",
            "Hold", // Add this
            "Resumed", // Add this for when hold is lifted
            "Reverted",
          ],
        },
        remarks: String,
        date: { type: Date, default: Date.now },
      },
    ],

    // 🔥 New
    modificationHistory: [
      {
        modifiedBy: String,
        role: String,
        changes: {
          old: Object,
          new: Object,
        },
        modifiedAt: { type: Date, default: Date.now },
      },
    ],
    completionDetails: {
      asset: { type: String }, // Laptop, Desktop, etc.
      model: { type: String },
      serialNumber: { type: String },
      otherDetails: { type: String },
    },

    holdBy: String,
    holdAt: Date,
    holdRemarks: String,

    // Revert-to-requester (edit with password from email)
    revertPassword: { type: String, default: null },
    revertedBy: String,
    revertedAt: Date,
    revertRemarks: String,

    remark: { type: String, default: "" },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

const AssetRequest = mongoose.model("AssetRequest", assetRequestSchema);

/* Helper: build a short html email (simple) */

app.post("/api/asset-request", authenticateToken, async (req, res) => {
  try {
    const {
      firstName,
      secondName,
      lastName,
      department,
      designation,
      employeeId,
      justification,
      assetRequest,
      requesterEmpId,
      requesterEmail,
      requesterName,
      requestDate,
      hodEmployeeId,
      hodEmail,
    } = req.body;

    // Basic validation
    if (
      !employeeId ||
      !department ||
      !designation ||
      !justification ||
      !requesterName ||
      !requesterEmail
    ) {
      return res.status(400).json({
        error:
          "employeeId, department, designation and justification are required",
      });
    }

    // Resolve requester (fallback to token)
    const finalRequesterId =
      requesterEmpId || req.user?.employeeId || employeeId;

    // ✅ Resolve requesterName from Staff/User collection
    let finalRequesterName = null;
    const staff = await Staff.findOne({ employeeId: finalRequesterId });
    if (staff) {
      finalRequesterName = `${staff.firstName} ${staff.lastName}`;
    }
    // Resolve Head if not provided (not required for GM and above)
    const isGm = isGeneralManagerOrAbove(designation);
    let finalHodId = hodEmployeeId;
    let finalHodEmail = hodEmail;
    if (!isGm) {
      if (finalHodId && !(await isActiveStaff(finalHodId))) {
        return res.status(400).json({
          error: "The selected department head is no longer active. Please select an active head.",
        });
      }

      if (!finalHodId || !finalHodEmail) {
        const resolved = await getHodByDepartment(department); // helper in your server.js
        if (resolved) {
          finalHodId = resolved.employeeId;
          finalHodEmail = resolved.email;
        }
      }

      if (!finalHodEmail) {
        return res.status(400).json({ error: "Head not found for department" });
      }
    }

    // Determine initial approval stage based on department flow helper in your file
    // If GM or above: skip HOD, directly HR → IT → Management
    const flow = approvalFlowForDepartment(department, {
      designation,
      isGmOrAbove: isGm,
    });
    const currentStage = flow[0];

    // Generate unique request number for ASSET requests
    const requestNumber = await generateRequestNumber("A2");

    const newReq = new AssetRequest({
      requestNumber,
      firstName,
      secondName,
      lastName,
      department,
      designation,
      employeeId,
      justification,
      assetRequest,
      requesterEmpId: finalRequesterId,
      requesterName,
      requesterEmail,
      requestDate,
      hodEmployeeId: finalHodId,
      hodEmail: finalHodEmail,
      status: "pending",
      currentStage,

      submittedAt: new Date(),
    });

    newReq.approvalHistory.push({
      stage: "Submitted",
      approverEmployeeId: finalRequesterId,
      approverName: `${firstName || ""} ${lastName || ""}`.trim(),
      approverRole: req.user?.role || "Employee",
      action: "Submitted",
      remarks: "Annexure-2 Request Created",
    });

    await newReq.save();

    // Notify Approver by email
    if (isGm) {
      try {
        const hrApprovers = await Staff.find({
          userRoles: { $in: [currentStage] },
          isActive: true,
        });
        await Promise.all(
          hrApprovers.map((a) =>
            sendAssetsApprovalEmail(
              {
                name: `${a.firstName} ${a.lastName}`,
                email: a.email,
                role: currentStage,
                cc: newReq.requesterEmail || "",
              },
              newReq
            )
          )
        );
      } catch (err) {
        console.error("HR Head asset mail error:", err);
      }
    } else {
      try {
        await sendAssetHodNotificationEmail(finalHodEmail, newReq);
      } catch (err) {
        console.log("Head mail error:", err);
      }
    }
    // Optionally: add a global audit log similar to Annexure-1
    if (typeof logAudit === "function") {
      await logAudit(
        newReq._id,
        "Submitted",
        "Requester",
        finalRequesterId,
        req.user?.role || "Employee",
        "Annexure-2 Request Created",
        requesterName || ""
      );
    }

    return res.status(201).json({
      message: "Annexure-2 Request Created",
      id: newReq._id,
      request: newReq,
    });
  } catch (err) {
    console.error("Error creating asset request:", err);
    return res.status(500).json({ error: "Failed to create asset request" });
  }
});

app.post("/api/user/asset-request", async (req, res) => {
  try {
    const {
      firstName,
      secondName,
      lastName,
      department,
      designation,
      employeeId,
      justification,
      assetRequest,
      requesterEmpId,
      requesterEmail,
      requesterName,
      requestDate,
      hodEmployeeId,
      hodEmail,
    } = req.body;

    // Basic validation
    if (
      !employeeId ||
      !department ||
      !designation ||
      !justification ||
      !requesterName ||
      !requesterEmail
    ) {
      return res.status(400).json({
        error:
          "employeeId, department, designation and justification are required",
      });
    }

    // Resolve requester (fallback to token)
    const finalRequesterId =
      requesterEmpId || req.user?.employeeId || employeeId;

    // ✅ Resolve requesterName from Staff/User collection
    let finalRequesterName = null;
    const staff = await Staff.findOne({ employeeId: finalRequesterId });
    if (staff) {
      finalRequesterName = `${staff.firstName} ${staff.lastName}`;
    }
    // Resolve Head if not provided (not required for GM and above)
    const isGm = isGeneralManagerOrAbove(designation);
    let finalHodId = hodEmployeeId;
    let finalHodEmail = hodEmail;
    if (!isGm) {
      if (finalHodId && !(await isActiveStaff(finalHodId))) {
        return res.status(400).json({
          error: "The selected department head is no longer active. Please select an active head.",
        });
      }

      if (!finalHodId || !finalHodEmail) {
        const resolved = await getHodByDepartment(department); // helper in your server.js
        if (resolved) {
          finalHodId = resolved.employeeId;
          finalHodEmail = resolved.email;
        }
      }

      if (!finalHodEmail) {
        return res.status(400).json({ error: "Head not found for department" });
      }
    }

    // Determine initial approval stage based on department flow helper in your file
    // If GM or above: skip HOD, directly HR → IT → Management
    const flow = approvalFlowForDepartment(department, {
      designation,
      isGmOrAbove: isGm,
    });
    const currentStage = flow[0];

    // Generate unique request number for ASSET requests
    const requestNumber = await generateRequestNumber("A2");

    const newReq = new AssetRequest({
      requestNumber,
      firstName,
      secondName,
      lastName,
      department,
      designation,
      employeeId,
      justification,
      assetRequest,
      requesterEmpId: finalRequesterId,
      requesterName,
      requesterEmail,
      requestDate,
      hodEmployeeId: finalHodId,
      hodEmail: finalHodEmail,
      status: "pending",
      currentStage,
      submittedAt: new Date(),
    });

    newReq.approvalHistory.push({
      stage: "Submitted",
      approverEmployeeId: finalRequesterId,
      approverName: `${firstName || ""} ${lastName || ""}`.trim(),
      approverRole: req.user?.role || "Employee",
      action: "Submitted",
      remarks: "Annexure-2 Request Created",
    });

    await newReq.save();

    // Notify Approver by email
    if (isGm) {
      try {
        const hrApprovers = await Staff.find({
          userRoles: { $in: [currentStage] },
          isActive: true,
        });
        await Promise.all(
          hrApprovers.map((a) =>
            sendAssetsApprovalEmail(
              {
                name: `${a.firstName} ${a.lastName}`,
                email: a.email,
                role: currentStage,
                cc: newReq.requesterEmail || "",
              },
              newReq
            )
          )
        );
      } catch (err) {
        console.error("HR Head asset mail error:", err);
      }
    } else {
      try {
        await sendAssetHodNotificationEmail(finalHodEmail, newReq);
      } catch (err) {
        console.log("Head mail error:", err);
      }
    }
    // Optionally: add a global audit log similar to Annexure-1
    if (typeof logAudit === "function") {
      await logAudit(
        newReq._id,
        "Submitted",
        "Requester",
        finalRequesterId,
        req.user?.role || "Employee",
        "Annexure-2 Request Created",
        requesterName || ""
      );
    }

    return res.status(201).json({
      message: "Annexure-2 Request Created",
      id: newReq._id,
      request: newReq,
    });
  } catch (err) {
    console.error("Error creating asset request:", err);
    return res.status(500).json({ error: "Failed to create asset request" });
  }
});

function normalizeRoles(roles) {
  if (!roles) return [];
  if (Array.isArray(roles))
    return roles
      .filter((r) => r != null) // Remove null/undefined
      .map((r) => (typeof r === "string" ? r.trim() : ""))
      .filter((r) => r.length > 0); // Remove empty strings
  if (typeof roles === "string") return roles.split(",").map((r) => r.trim()).filter((r) => r.length > 0);
  return [];
}

async function handleAssetApproval(req, res, roleLabel) {
  try {
    const empId = req.user.employeeId;
    const userRoles = normalizeRoles(req.user.userRoles);
    const { action, remarks } = req.body;

    roleLabel = typeof roleLabel === "string" ? roleLabel.trim() : roleLabel;

    // Fetch the asset request
    const request = await AssetRequest.findById(req.params.id);
    if (!request)
      return res.status(404).json({ error: "Asset request not found" });

    // Fetch approver details
    const approver = await Staff.findOne({ employeeId: empId });
    const approverName = approver
      ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
      : req.user.username || "User";

    const isAdmin =
      userRoles.includes("Admin") || userRoles.includes("IT Admin");
    const isDeptHead = roleLabel && roleLabel.endsWith("Head");

    // Authorization
    if (!roleLabel && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Approver role not determined. Contact admin." });
    }

    if (!isAdmin && request.currentStage !== roleLabel) {
      return res
        .status(403)
        .json({ error: `Request not at ${roleLabel} stage` });
    }

    // --- Handle approve / decline ---
    let nextStage = null;

    if (action === "approve") {
      if (request.status === "resubmitted") {
        // Special case: resubmitted → directly approved
        request.status = "approved";
        request.currentStage = null;
      } else {
        // Normal flow
        nextStage = getNextStage(
          request.department,
          roleLabel,
          getApprovalFlowOptionsForRequest(request)
        );
        request.status = nextStage ? "pending" : "approved";
        request.currentStage = nextStage;
      }
    } else if (action === "decline") {
      request.status = "declined";
      await sendAssestsDeclineEmail(request, approverName, userRoles, remarks);
    } else {
      return res.status(400).json({ error: "Invalid action" });
    }

    // --- Approval history ---
    request.approvalHistory.push({
      stage: roleLabel || "Admin",
      approverEmployeeId: empId,
      approverName,
      approverRole: userRoles.join(", "),
      action: action === "approve" ? "Approved" : "Declined",
      remarks: remarks || "",
      timestamp: new Date(),
    });

    await request.save();

    // --- Audit log ---
    try {
      await logAudit(
        request._id,
        action === "approve" ? "Approved" : "Declined",
        roleLabel || "Admin",
        empId,
        userRoles.join(", "),
        remarks,
        approverName
      );
    } catch (err) {
      console.error("Audit log failed:", err);
    }

    // --- Notifications ---
    if (action === "approve") {
      try {
        if (request.status === "approved") {
          // Final approval → notify IT Admins
          const itAdmins = await Staff.find({
            userRoles: "IT Admin",
            isActive: true,
          });
          const itAdminEmails = itAdmins.map((a) => a.email).filter(Boolean);

          for (const email of itAdminEmails) {
            try {
              await sendAssetsApprovalEmail(
                {
                  name: "IT Admin",
                  email,
                  role: "IT Admin",
                  cc: request.requesterEmail || "",
                },
                request
              );
            } catch (err) {
              console.error("Error sending final IT Admin email:", err);
            }
          }
        } else if (action === "hold") {
          const { holdRemarks } = req.body;

          request.status = "onhold";
          request.holdBy = empId;
          request.holdAt = new Date();
          request.holdRemarks = holdRemarks;

          // Don't change currentStage - it stays the same

          await sendHoldNotificationEmail(
            request,
            approverName,
            roleLabel,
            holdRemarks,
          );
        } else if (nextStage) {
          // Notify next stage approvers
          const nextApprovers = await Staff.find({
            userRoles: { $in: [nextStage] },
            isActive: true,
          });
          await Promise.all(
            nextApprovers.map((a) =>
              sendAssetsApprovalEmail(
                {
                  name: `${a.firstName} ${a.lastName}`,
                  email: a.email,
                  role: nextStage,
                  cc: request.requesterEmail || "",
                },
                request
              )
            )
          );
        }
      } catch (err) {
        console.error("Error sending approval emails:", err);
      }
    }

    return res.json({
      message: `Asset request ${action}d successfully by ${roleLabel || "Admin"}`,
      request,
    });
  } catch (err) {
    console.error("Asset approval error:", err);
    return res
      .status(500)
      .json({ error: "Server error", details: err.message });
  }
}

app.get("/api/asset-request/approved", authenticateToken, async (req, res) => {
  const requests = await AssetRequest.find({ status: "approved" }).sort({
    submittedAt: -1,
  });
  res.json(requests);
});

app.get("/api/asset-request/my", authenticateToken, async (req, res) => {
  try {
    const empId = req.user.employeeId;

    const requests = await AssetRequest.find({
      $or: [
        { requesterEmpId: empId }, // created by me
        { employeeId: empId }, // assigned to me
      ],
    }).sort({ submittedAt: -1 });

    res.json(requests);
  } catch (err) {
    console.error("Fetch my asset requests error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ✅ Fixed Department Head Pending for multi-role users
// ✅ Department Head Pending + Resubmitted Requests
app.get(
  "/api/asset-request/pending/department-head",
  authenticateToken,
  async (req, res) => {
    try {
      const userRoles = normalizeRoles(req.user?.userRoles);

      // Check if user is Head/Admin/IT Admin
      const isHead = userRoles.some((r) => typeof r === "string" && r.endsWith("Head"));
      const isAdmin =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");

      // Stages to exclude
      const excludeStages = ["IT & SAP Head", "HR & ADMIN Head"];

      // Build filter
      const filter = isAdmin
        ? {
          status: { $in: ["pending", "resubmitted"] }, // include resubmitted
          currentStage: { $regex: /Head$/, $nin: excludeStages },
        }
        : {
          status: { $in: ["pending", "resubmitted"] }, // include resubmitted
          currentStage: {
            $in: userRoles.filter((r) => typeof r === "string" && r.endsWith("Head")),
            $nin: excludeStages,
          },
        };

      const requests = await AssetRequest.find(filter).sort({
        submittedAt: -1,
      });
      res.json(requests);
    } catch (err) {
      console.error("Error fetching asset dept head requests:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// ============================
// ✅ Asset HR Pending
// ============================
// ============================
// ✅ HR Pending + Resubmitted
// ============================
app.get(
  "/api/asset-request/pending/hr",
  authenticateToken,
  async (req, res) => {
    try {
      const staff = await Staff.findOne({ employeeId: req.user.employeeId });
      if (!staff) return res.status(404).json({ error: "Staff not found" });

      const roles = Array.isArray(staff.userRoles)
        ? staff.userRoles
        : [staff.userRoles || staff.role || ""];

      const allowedRoles = ["HR & ADMIN Head", "Admin", "IT Admin"];
      const isAuthorized = roles.some((r) => allowedRoles.includes(r));
      if (!isAuthorized)
        return res.status(403).json({ error: "Not authorized" });

      // Include resubmitted requests
      const filter = {
        status: { $in: ["pending", "resubmitted"] },
        currentStage: "HR & ADMIN Head",
      };
      const assetRequests = await AssetRequest.find(filter).sort({
        submittedAt: -1,
      });

      const withRequester = await Promise.all(
        assetRequests.map(async (r) => {
          const requester = await Staff.findOne({
            employeeId: r.requesterEmpId,
          });
          return {
            ...r.toObject(),
            requesterName: requester
              ? `${requester.firstName} ${requester.secondName || ""} ${requester.lastName}`
              : r.requesterName || "Unknown",
          };
        })
      );

      res.json(withRequester);
    } catch (err) {
      console.error("Error fetching Asset HR requests:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// ============================
// ✅ IT Pending + Resubmitted
// ============================
app.get(
  "/api/asset-request/pending/it",
  authenticateToken,
  async (req, res) => {
    try {
      const staff = await Staff.findOne({ employeeId: req.user.employeeId });
      if (!staff) return res.status(404).json({ error: "Staff not found" });

      const roles = Array.isArray(staff.userRoles)
        ? staff.userRoles
        : [staff.userRoles || staff.role || ""];

      const allowedRoles = ["IT & SAP Head", "Admin", "IT Admin"];
      const isAuthorized = roles.some((r) => allowedRoles.includes(r));
      if (!isAuthorized)
        return res.status(403).json({ error: "Not authorized" });

      const filter = {
        status: { $in: ["pending", "resubmitted", "reverted"] },
        currentStage: "IT & SAP Head",
      };
      const requests = await AssetRequest.find(filter).sort({
        submittedAt: -1,
      });

      res.json(requests);
    } catch (err) {
      console.error("Error fetching IT pending asset requests:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// ============================
// ✅ Management Pending + Resubmitted
// ============================
app.get(
  "/api/asset-request/pending/management",
  authenticateToken,
  async (req, res) => {
    try {
      const staff = await Staff.findOne({ employeeId: req.user.employeeId });
      if (!staff) return res.status(404).json({ error: "Staff not found" });

      const roles = Array.isArray(staff.userRoles)
        ? staff.userRoles
        : [staff.userRoles || staff.role || ""];

      const allowedRoles = ["Management", "Admin", "IT Admin"];
      const isAuthorized = roles.some((r) => allowedRoles.includes(r));
      if (!isAuthorized)
        return res.status(403).json({ error: "Not authorized" });

      const filter = {
        status: { $in: ["pending", "resubmitted"] },
        currentStage: "Management",
      };
      const requests = await AssetRequest.find(filter).sort({
        submittedAt: -1,
      });

      res.json(requests);
    } catch (err) {
      console.error("Error fetching management pending asset requests:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// ===================================================
// ✅ Asset Department Head Approval (Admin override safe)
// ===================================================
app.patch(
  "/api/asset-request/:id/department-head",
  authenticateToken,
  async (req, res) => {
    try {
      const userRoles = normalizeRoles(req.user?.userRoles);
      const requestObj = await AssetRequest.findById(req.params.id).select(
        "currentStage"
      );

      let headRole = null;
      const isAdmin =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");

      // ✅ If user actually has the currentStage role
      if (requestObj && requestObj.currentStage) {
        headRole = userRoles.find((r) => r === requestObj.currentStage);
      }

      // ✅ Allow Admin / IT Admin to act as the current stage (so flow continues normally)
      if (!headRole && isAdmin && requestObj?.currentStage) {
        headRole = requestObj.currentStage;
      }

      if (!headRole) {
        return res
          .status(403)
          .json({ error: "No head role available for approval" });
      }

      await handleAssetApproval(req, res, headRole);
    } catch (err) {
      console.error("Asset Department Head approval error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

app.patch("/api/asset-request/:id/hra-head", authenticateToken, (req, res) => {
  handleAssetApproval(req, res, "HR & ADMIN Head");
});

app.patch("/api/asset-request/:id/it-head", authenticateToken, (req, res) => {
  handleAssetApproval(req, res, "IT & SAP Head");
});

app.patch(
  "/api/asset-request/:id/management",
  authenticateToken,
  (req, res) => {
    handleAssetApproval(req, res, "Management");
  }
);

// === MODIFY ASSET REQUEST ===
app.patch(
  "/api/asset-request/:id/modify",
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;
      const updates = { ...req.body };

      // ✅ Normalize remarks field from client to schema field
      if (updates.remarks != null && updates.remark == null) {
        updates.remark = updates.remarks;
      }
      delete updates.remarks;

      const staff = await Staff.findOne({ employeeId: req.user.employeeId });
      if (!staff) return res.status(404).json({ error: "Staff not found" });

      const assetReq = await AssetRequest.findById(id);
      if (!assetReq)
        return res.status(404).json({ error: "Asset request not found" });

      // ✅ Normalize user roles
      const userRoles = normalizeRoles(staff.userRoles);

      // ✅ Permission check
      const allowed =
        userRoles.some((r) =>
          ["IT Admin", "Admin", "IT & SAP Head", assetReq.currentStage].includes(
            r
          )
        ) ||
        (userRoles.includes("User") && assetReq.status !== "approved");

      if (!allowed) {
        return res.status(403).json({
          error: "Not allowed to modify this asset request at current stage",
        });
      }

      const modifierName =
        `${staff.firstName || ""} ${staff.secondName || ""} ${staff.lastName || ""}`.trim() ||
        staff.fullName ||
        "Unknown";

      // ✅ Track changes
      const oldValues = {};
      const changedValues = {};

      Object.keys(updates).forEach((key) => {
        if (key === "assetRequest") return;
        const schemaPath = assetReq.schema.path(key);
        if (!schemaPath) return;
        if (assetReq[key] !== updates[key]) {
          oldValues[key] = assetReq[key];
          changedValues[key] = updates[key];
          assetReq[key] = updates[key];
        }
      });

      if (updates.assetRequest) {
        if (!assetReq.assetRequest) assetReq.assetRequest = {};
        Object.keys(updates.assetRequest).forEach((key) => {
          if (assetReq.assetRequest[key] !== updates.assetRequest[key]) {
            oldValues[`assetRequest.${key}`] = assetReq.assetRequest[key];
            changedValues[`assetRequest.${key}`] = updates.assetRequest[key];
            assetReq.assetRequest[key] = updates.assetRequest[key];
          }
        });
        assetReq.markModified("assetRequest");
      }

      // ✅ History + audit
      assetReq.modificationHistory = assetReq.modificationHistory || [];
      assetReq.modificationHistory.push({
        modifiedBy: modifierName,
        role: userRoles.join(", "),
        changes: { old: oldValues, new: changedValues },
        modifiedAt: new Date(),
      });

      await assetReq.save();

      await logAudit(
        assetReq._id,
        "Edited",
        "Asset Modification",
        staff.employeeId,
        userRoles.join(", "),
        JSON.stringify({ old: oldValues, new: changedValues }),
        modifierName
      );

      res.json({
        success: true,
        message: "Asset request updated successfully",
        assetReq,
      });
    } catch (err) {
      console.error("Modify asset request error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  }
);

// === RESUBMIT DECLINED ASSET REQUEST ===
app.put(
  "/api/asset-request/:id/resubmit",
  authenticateToken,
  async (req, res) => {
    try {
      const { updates, remarks } = req.body;
      const { id } = req.params;

      // Find staff
      const staff = await Staff.findOne({ employeeId: req.user.employeeId });
      if (!staff) return res.status(404).json({ error: "Staff not found" });

      const approverName = staff
        ? `${staff.firstName} ${staff.lastName}`
        : req.user.firstName || req.user.username || "Unknown";

      // Find asset request
      const request = await AssetRequest.findById(id);
      if (!request)
        return res.status(404).json({ error: "Asset request not found" });

      // Authorization check
      const userRoles = Array.isArray(staff.userRoles)
        ? staff.userRoles
        : [staff.userRoles || staff.role];
      const isRequester = request.requesterEmpId === staff.employeeId;

      if (
        !userRoles.some((r) =>
          ["IT Admin", "Admin", request.currentStage].includes(r)
        ) &&
        !(
          userRoles.includes("User") &&
          request.status !== "approved" &&
          isRequester
        )
      ) {
        return res
          .status(403)
          .json({ error: "You cannot resubmit this asset request." });
      }

      // Only allow resubmit if declined
      if (request.status !== "declined") {
        return res
          .status(400)
          .json({ error: "Only declined requests can be resubmitted." });
      }

      // Apply optional updates
      if (updates) {
        request.assetRequest = { ...request.assetRequest, ...updates };
      }

      // Reset request status, currentStage and remarks
      const isGm = isGeneralManagerOrAbove(request.designation);
      const restartFlow = approvalFlowForDepartment(
        request.department,
        getApprovalFlowOptionsForRequest(request)
      );
      request.status = "pending";
      request.currentStage = restartFlow[0] || (isGm ? "HR & ADMIN Head" : `${request.department} Head`);
      request.remarks = remarks || "Resubmitted by user";
      request.submittedAt = new Date(); // optional timestamp reset

      // Log modification history
      request.modificationHistory = request.modificationHistory || [];
      request.modificationHistory.push({
        modifiedBy: staff.fullName,
        roles: userRoles,
        action: "Resubmitted",
        remarks: remarks || "Resubmitted by user",
        modifiedAt: new Date(),
      });

      // Save and log audit
      await request.save();
      await logAudit(
        request._id,
        "Resubmitted",
        "Asset Request",
        staff.employeeId,
        userRoles.join(", "),
        remarks || "Resubmitted by user",
        approverName
      );

      res.json({
        success: true,
        message: "Asset request resubmitted successfully.",
        request,
      });
    } catch (err) {
      console.error("Asset resubmit error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// === COMPLETE REQUEST ===
app.patch(
  "/api/asset-request/:id/complete",
  authenticateToken,
  async (req, res, roleLabel) => {
    try {
      const empId = req.user.employeeId;
      const userRoles = normalizeRoles(req.user?.userRoles);
      const isAuthorized =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");
      const approver = await Staff.findOne({ employeeId: empId });
      const approverName = approver
        ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
        : "";
      if (!isAuthorized)
        return res.status(403).json({ error: "Not authorized" });

      const request = await AssetRequest.findById(req.params.id);
      if (!request)
        return res.status(404).json({ error: "Asset request not found" });
      if (request.status !== "approved")
        return res
          .status(403)
          .json({ error: "Asset request is not approved yet" });

      const {
        remarks,
        assignedAssetTag,
        asset,
        model,
        serialNumber,
        otherDetails,
      } = req.body;

      request.status = "completed";
      request.completedBy = req.user.employeeId;
      request.completedAt = new Date();
      request.remark = remarks;
      request.assignedAssetTag = assignedAssetTag;
      request.completionDetails = { asset, model, serialNumber, otherDetails };

      console.log(`✅ Completing Asset Request ${req.params.id}:`);
      console.log(`   - Asset/Make: ${asset}`);
      console.log(`   - Model: ${model}`);
      console.log(`   - Serial Number: ${serialNumber}`);
      console.log(`   - Other Details: ${otherDetails || "(None)"}`);
      console.log(`   - Remarks: ${remarks || "(No remarks)"}`);

      request.approvalHistory.push({
        stage: roleLabel,
        approverEmployeeId: req.user.employeeId,
        approverName,
        approverRole: userRoles.join(", "),
        action: "Completed",
        remarks: remarks || "Asset request completed",
        timestamp: new Date(),
      });

      await request.save();

      await logAudit(
        request._id,
        "Completed",
        roleLabel || "Admin",
        req.user.employeeId,
        userRoles.join(", "),
        `Asset Assigned: ${asset} | Model: ${model} | Serial: ${serialNumber} | Other: ${otherDetails || "-"}`,
        approverName
      );

      await sendAssetCompletionEmail(request);

      res.json({ message: "Asset request completed successfully", request });
    } catch (err) {
      console.error("Asset complete error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

app.get("/api/asset-request/declined", authenticateToken, async (req, res) => {
  try {
    const declinedRequests = await AssetRequest.find({
      status: "declined",
    }).sort({
      declinedAt: -1,
    });
    res.json(declinedRequests);
  } catch (err) {
    console.error("Error fetching declined asset requests:", err);
    res.status(500).json({ error: "Failed to fetch declined asset requests" });
  }
});

// === DECLINE ASSET REQUEST ===
app.patch(
  "/api/asset-request/:id/decline",
  authenticateToken,
  async (req, res, roleLabel) => {
    try {
      const empId = req.user.employeeId;
      // ✅ Check user roles
      const userRoles = normalizeRoles(req.user.userRoles);
      roleLabel = typeof roleLabel === "string" ? roleLabel.trim() : roleLabel;
      if (!userRoles.some((r) => ["Admin", "IT Admin"].includes(r))) {
        return res.status(403).json({ error: "Not authorized" });
      }
      const approver = await Staff.findOne({ employeeId: empId });
      const approverName = approver
        ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
        : "";
      const { id } = req.params;
      const { remarks } = req.body;

      // ✅ Find asset request
      const request = await AssetRequest.findById(id);
      if (!request)
        return res.status(404).json({ error: "Asset request not found" });

      // ✅ Validate status (can't decline completed or already declined)
      if (["completed", "declined"].includes(request.status)) {
        return res
          .status(400)
          .json({ error: "Request already completed or declined" });
      }

      // ✅ Update request fields
      request.status = "declined";
      request.declinedBy = req.user.employeeId;
      request.declinedAt = new Date();
      request.remark = remarks || "Asset request declined by admin";

      // ✅ Log in approval history
      request.approvalHistory.push({
        stage: roleLabel,
        approverEmployeeId: req.user.employeeId,
        approverName,
        approverRole: userRoles.join(", "),
        action: "Declined",
        remarks: remarks || "Asset request declined by admin",
        timestamp: new Date(),
      });

      await request.save();

      // ✅ Add audit log
      await logAudit(
        request._id,
        "Declined",
        roleLabel || "Admin",
        req.user.employeeId,
        userRoles.join(", "),
        remarks || "Asset request declined by admin",
        approverName
      );

      // ✅ (Optional) Send notification email
      await sendAssestsDeclineEmail(request);

      res.json({ message: "Asset request declined successfully", request });
    } catch (err) {
      console.error("Asset decline error:", err);
      res
        .status(500)
        .json({ error: "Server error while declining asset request" });
    }
  }
);

// Function to send Head notification email for access requests
const sendAssetHodNotificationEmail = async (hodEmail, requestDetails) => {
  const url = `${process.env.APP_BASE_URL}/login2`;

  const requestId = requestDetails.requestNumber || requestDetails._id || "Unknown";
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: hodEmail,
    cc: requestDetails.requesterEmail || "", // ✅ CC the requester
    subject: `🔐Annexure-2: New Asset Request Form - ${requestId}`,
    html: `
 <!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Access Request Approval</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    </style>
</head>
<body style="margin:0; padding:0; background:linear-gradient(135deg, #f6f8ff 0%, #eef1fa 100%); font-family:'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color:#1a202c; line-height:1.5;">
    
    <!-- Main Container -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:650px; margin:32px auto; background:#ffffff; border-radius:24px; box-shadow:0 16px 48px rgba(102,126,234,0.15); overflow:hidden;">
        
        <!-- Header Banner -->
        <tr>
            <td style="background:linear-gradient(90deg, #667eea 0%, #5a67d8 100%); padding:32px; text-align:center;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td align="center">
                          
                            <h1 style="color:#165283; margin:0; font-size:2rem; font-weight:700; letter-spacing:-0.3px;">Access Request Approval</h1>

                        </td>
                    </tr>
                </table>
            </td>
        </tr>

        <!-- Content Area -->
        <tr>
            <td style="padding:40px 32px;">

                <!-- Greeting -->
                <div style="margin-bottom:32px;">
                    <p style="font-size:1.2rem; color:#4a5568; margin:0 0 12px;"><strong style="color:#2d3748;">Dear Head,</strong></p>
                    <p style="font-size:1.1rem; color:#4a5568; margin:0; line-height:1.6;">
                        A new access request has been submitted and requires your approval. Please review the details below:
                    </p>
                </div>


                <!-- Two Column Layout -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:32px;">
                    <tr>
                        <!-- Employee Details Card -->
                        <td width="50%" valign="top" style="padding-right:16px;">
                            <div style="background:#f7fafc; border-radius:16px; border:1px solid #e2e8f0; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#667eea; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">👤</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Employee Details</h3>
                                </div>
                                
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                        <td style="padding:12px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Name</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${requestDetails.firstName} ${requestDetails.secondName || ""} ${requestDetails.lastName}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:12px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Employee ID</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${requestDetails.employeeId}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:12px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Department</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${requestDetails.department}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:12px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Designation</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${requestDetails.designation}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:12px 0;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Request Date</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${requestDetails.requestDate}</div>
                                        </td>
                                    </tr>
                                </table>
                            </div>
                        </td>

                        <!-- Asset Details Card -->
                        <td width="50%" valign="top" style="padding-left:16px;">
                            <div style="background:#f0f9ff; border-radius:16px; border:1px solid #bee3f8; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#4299e1; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">💻</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Asset Requirements</h3>
                                </div>
                                
                                <div style="background:#ffffff; border:1px solid #e2e8f0; border-radius:12px; padding:16px; max-height:200px; overflow-y:auto;">
                                    ${Object.entries(
      requestDetails.assetRequest || {}
    )
        .filter(
          ([k, v]) => v && k !== "otherText"
        )
        .map(
          ([key, value]) => `
                                            <div style="display:flex; align-items:center; justify-content:space-between; padding:10px 0; border-bottom:1px solid #f7fafc; ${Object.entries(requestDetails.assetRequest || {}).filter(([k, v]) => v && k !== "otherText").length > 1 && "&:last-child { border-bottom: none; }"}">
                                                <span style="color:#4a5568; font-size:0.95rem; font-weight:500;">${key}</span>
                                                <span style="background:#c6f6d5; color:#22543d; padding:4px 12px; border-radius:8px; font-size:0.85rem; font-weight:600;">Requested</span>
                                            </div>
                                        `
        )
        .join("")}
                                    
                                    ${!requestDetails.assetRequest ||
        Object.keys(
          requestDetails.assetRequest
        ).filter(
          (k) =>
            k !== "otherText" &&
            requestDetails.assetRequest[k]
        ).length === 0
        ? `
                                        <div style="text-align:center; padding:20px;">
                                            <div style="color:#a0aec0; font-size:0.95rem;">No specific assets requested</div>
                                        </div>
                                    `
        : ""
      }
                                </div>
                            </div>
                        </td>
                    </tr>
                </table>

                <!-- Justification Card -->
                <div style="background:#fefcbf; border-radius:16px; border:1px solid #faf089; padding:24px; margin-bottom:32px;">
                    <div style="display:flex; align-items:flex-start;">
                        <div style="background:#d69e2e; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.2rem;">💬</span>
                        </div>
                        <div style="flex:1;">
                            <h3 style="margin:0 0 12px; color:#744210; font-size:1.2rem; font-weight:600;">Justification</h3>
                            <div style="background:#ffffff; border-radius:10px; padding:16px; border:1px solid #e2e8f0;">
                                <p style="margin:0; color:#975a16; font-size:0.95rem; line-height:1.6;">${(requestDetails.justification || "-").toString().replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- CTA Section -->
                <div style="background:linear-gradient(90deg, #f7fafc 0%, #edf2f7 100%); border-radius:16px; padding:28px; text-align:center; border:1px solid #cbd5e0; margin-bottom:32px;">
                    <div style="margin-bottom:24px;">
                        <div style="background:#667eea; color:#fff; width:56px; height:56px; border-radius:14px; display:flex; align-items:center; justify-content:center; margin:0 auto 16px; font-size:1.5rem;">
                            🔍
                        </div>
                        <h3 style="margin:0 0 8px; color:#2d3748; font-size:1.3rem; font-weight:600;">Review Required</h3>
                        <p style="margin:0; color:#718096; font-size:1rem; max-width:400px; margin:0 auto;">Please review this request and take appropriate action as the Department Head</p>
                    </div>
                    
                    <a href="${url}" style="background:linear-gradient(90deg, #667eea 0%, #5a67d8 100%); color:#165283; text-decoration:none; padding:16px 40px; border-radius:12px; font-weight:600; font-size:1.05rem; display:inline-block; box-shadow:0 6px 20px rgba(102,126,234,0.3); transition:all 0.3s ease;">
                        <span style="margin-right:8px;">🔗</span> Review  & Take Action
                    </a>
                  
                </div>

            </td>
        </tr>

        <!-- Footer -->
        <tr>
            <td style="background:#2d3748; padding:32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td valign="top" style="padding-right:24px;">
                            <h4 style="margin:0 0 20px; color:#fff; font-size:1.2rem; font-weight:600;">IT Support Team</h4>
                            <div style="margin-bottom:16px;">
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">📞</span>
                                    </div>
                                    <span style="color:#e2e8f0; font-size:0.95rem;">Ext: 251 / 2510</span>
                                </div>
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">✉️</span>
                                    </div>
                                    <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">helpdesk.it@apotheconpharma.com</a>
                                </div>
                                <div style="display:flex; align-items:center;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">🌐</span>
                                    </div>
                                    <a href="https://www.apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">www.apotheconpharma.com</a>
                                </div>
                            </div>
                        </td>
                        <td valign="top" style="text-align:right;">
                            <div style="margin-bottom:20px;">
                                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:50px; border-radius:10px; margin-bottom:12px;" />
                                <h4 style="margin:0 0 8px; color:#fff; font-size:1.2rem; font-weight:600;">Apothecon Pharmaceuticals</h4>
                                <p style="margin:0; color:#a0aec0; font-size:0.9rem; line-height:1.4;">Padra-Jambusar Highway, Village Dabhasa,<br>Tal. Padra, Vadodara, Gujarat 391440</p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border-top:1px solid #4a5568; padding-top:24px; margin-top:24px;">
                            <p style="margin:0; text-align:center; color:#a0aec0; font-size:0.85rem; line-height:1.4;">
                                This is an automated notification. Please do not reply to this email.<br>
                                © ${new Date().getFullYear()} Apothecon Pharmaceuticals Pvt. Ltd. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

    </table>

</body>
</html>


  `,
  };

  try {
    const info = await transporter.sendMail(mailOptions);

    // ✅ Save the first Message-ID for threading
    if (!requestDetails.emailThreadId) {
      requestDetails.emailThreadId = info.messageId;
      await requestDetails.save();
      console.log(
        `📩 Stored emailThreadId for request ${requestDetails._id}: ${info.messageId}`
      );
    }

    console.log("Head notification email sent: " + info.response);
  } catch (error) {
    console.log("Error sending Head notification email:", error);
  }
};

async function sendAssetsApprovalEmail({ name, email, role }, request) {
  const url = `${process.env.APP_BASE_URL}/login2`;

  // Fetch full history
  const logs = await AuditLog.find({ requestId: request._id }).sort({
    createdAt: 1,
  });
  // ✅ Use requester's email in CC
  const ccList = [];
  if (
    request.requesterEmail &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.requesterEmail)
  ) {
    ccList.push(request.requesterEmail);
  }
  const trailHtml = logs
    .map(
      (log) => `
   <tr>
     
      <td style="padding:6px;">${log.approverName || "-"}</td>
      <td style="padding:6px;">${log.action}</td>
      <td style="padding:6px;">${new Date(log.createdAt).toLocaleString()}</td>
    </tr>
  `
    )
    .join("");

  const approvalTrail = `
      <div style="background: #f8f9fa; border-radius: 12px; padding: 20px; margin: 20px 0;">
      <h3 style="color: #667eea; margin-top: 0; margin-bottom: 16px;">📜 Approval History</h3>
      <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem;" border="1" cellspacing="0" cellpadding="6">
        <tr style="background:#eef2ff; color:#333;">
         
          <th style="padding:8px;">Approver</th>
          <th style="padding:8px;">Action</th>
          <th style="padding:8px;">Date</th>
        </tr>
        ${trailHtml}
      </table>
    </div>
  `;

  const html = `
  <!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Asset Request Approval</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    </style>
</head>
<body style="margin:0; padding:0; background:linear-gradient(135deg, #f6f8ff 0%, #eef1fa 100%); font-family:'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color:#1a202c; line-height:1.5;">
    
    <!-- Main Container -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:650px; margin:32px auto; background:#ffffff; border-radius:24px; box-shadow:0 16px 48px rgba(102,126,234,0.15); overflow:hidden;">
        
        <!-- Header Banner -->
        <tr>
            <td style="background:linear-gradient(90deg, #4299e1 0%, #3182ce 100%); padding:32px; text-align:center;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td align="center">
                            <h1 style="color:#165283; margin:0; font-size:2rem; font-weight:700; letter-spacing:-0.3px;">Asset Request Approval</h1>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

        <!-- Content Area -->
        <tr>
            <td style="padding:40px 32px;">

                <!-- Greeting -->
                <div style="margin-bottom:32px;">
                    <p style="font-size:1.2rem; color:#4a5568; margin:0 0 12px;"><strong style="color:#2d3748;">Dear ${name},</strong></p>
                    <p style="font-size:1.1rem; color:#4a5568; margin:0; line-height:1.6;">
                        An asset request by <strong style="color:#4299e1;">${request.firstName} ${request.lastName}</strong> 
                        (Employee ID: <strong style="color:#4299e1;">${request.employeeId}</strong>) is awaiting your approval.
                    </p>
                </div>


                <!-- Employee Details Card -->
                <div style="background:#f7fafc; border-radius:16px; border:1px solid #e2e8f0; padding:28px; margin-bottom:32px;">
                    <div style="display:flex; align-items:center; margin-bottom:24px;">
                        <div style="background:#4299e1; color:#fff; width:48px; height:48px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.4rem;">👤</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#2d3748; font-size:1.3rem; font-weight:600;">Employee Details</h3>
                            <p style="margin:4px 0 0; color:#718096; font-size:0.95rem;">Asset requester information</p>
                        </div>
                    </div>
                    
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                        <tr>
                            <td width="50%" valign="top" style="padding-right:16px;">
                                <div style="margin-bottom:16px;">
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:6px;">Name</div>
                                    <div style="color:#2d3748; font-size:1.1rem; font-weight:600; background:#edf2f7; padding:10px 14px; border-radius:8px;">${request.firstName} ${request.lastName}</div>
                                </div>
                                <div style="margin-bottom:16px;">
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:6px;">Employee ID</div>
                                    <div style="color:#2d3748; font-size:1.1rem; font-weight:600; background:#edf2f7; padding:10px 14px; border-radius:8px;">${request.employeeId}</div>
                                </div>
                                <div>
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:6px;">Request Date</div>
                                    <div style="color:#2d3748; font-size:1.1rem; font-weight:600; background:#edf2f7; padding:10px 14px; border-radius:8px;">${request.requestDate || new Date().toLocaleDateString()}</div>
                                </div>
                            </td>
                            <td width="50%" valign="top" style="padding-left:16px;">
                                <div style="margin-bottom:16px;">
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:6px;">Department</div>
                                    <div style="color:#2d3748; font-size:1.1rem; font-weight:600; background:#edf2f7; padding:10px 14px; border-radius:8px;">${request.department}</div>
                                </div>
                                <div style="margin-bottom:16px;">
                                    <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:6px;">Designation</div>
                                    <div style="color:#2d3748; font-size:1.1rem; font-weight:600; background:#edf2f7; padding:10px 14px; border-radius:8px;">${request.designation}</div>
                                </div>
                            </td>
                        </tr>
                    </table>
                </div>

                <!-- Justification Card -->
                <div style="background:#fefcbf; border-radius:16px; border:1px solid #faf089; padding:28px; margin-bottom:32px;">
                    <div style="display:flex; align-items:flex-start; margin-bottom:20px;">
                        <div style="background:#d69e2e; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.2rem;">💬</span>
                        </div>
                        <div>
                            <h3 style="margin:0 0 12px; color:#744210; font-size:1.2rem; font-weight:600;">Justification</h3>
                            <div style="background:#ffffff; border-radius:10px; padding:16px; border:1px solid #e2e8f0; min-height:80px;">
                                <p style="margin:0; color:#975a16; font-size:0.95rem; line-height:1.6;">${(request.justification || "-").toString().replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>
                            </div>
                        </div>
                    </div>
                </div>

                <!-- Approval History Section -->
                <div style="background:#f8fafc; border-radius:16px; border:1px solid #e2e8f0; padding:28px; margin-bottom:32px;">
                    <div style="display:flex; align-items:center; margin-bottom:24px;">
                        <div style="background:#805ad5; color:#fff; width:48px; height:48px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.4rem;">📜</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#2d3748; font-size:1.3rem; font-weight:600;">Approval History</h3>
                            <p style="margin:4px 0 0; color:#718096; font-size:0.95rem;">Timeline of approval actions</p>
                        </div>
                    </div>
                    
                    ${logs && logs.length > 0
      ? `
                    <div style="overflow-x:auto;">
                        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse; min-width:400px;">
                            <thead>
                                <tr style="background:#edf2f7;">
                                    <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Approver</th>
                                    <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Action</th>
                                    <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Date & Time</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${logs
        .map(
          (log) => `
                                <tr style="border-bottom:1px solid #e2e8f0;">
                                    <td style="padding:12px 16px; font-size:0.95rem; color:#2d3748;">${log.approverName || "-"}</td>
                                    <td style="padding:12px 16px;">
                                        <span style="background:${log.action === "Approved" ? "#c6f6d5" : log.action === "Rejected" ? "#fed7d7" : "#e2e8f0"}; color:${log.action === "Approved" ? "#22543d" : log.action === "Rejected" ? "#742a2a" : "#4a5568"}; padding:4px 10px; border-radius:12px; font-size:0.85rem; font-weight:500;">
                                            ${log.action}
                                        </span>
                                    </td>
                                    <td style="padding:12px 16px; font-size:0.95rem; color:#718096;">${new Date(log.createdAt).toLocaleString()}</td>
                                </tr>
                                `
        )
        .join("")}
                            </tbody>
                        </table>
                    </div>
                    `
      : `
                    <div style="text-align:center; padding:32px; background:#edf2f7; border-radius:12px;">
                        <div style="color:#a0aec0; font-size:1.1rem; margin-bottom:12px;">📝</div>
                        <div style="color:#718096; font-size:1rem; font-weight:500;">No approval actions recorded yet</div>
                        <div style="color:#a0aec0; font-size:0.9rem; margin-top:8px;">You're the first approver in this workflow</div>
                    </div>
                    `
    }
                </div>

                <!-- CTA Section -->
                <div style="background:linear-gradient(90deg, #f7fafc 0%, #edf2f7 100%); border-radius:16px; padding:32px; text-align:center; border:1px solid #cbd5e0; margin-bottom:32px;">
                    <div style="margin-bottom:28px;">
                        <div style="background:#4299e1; color:#fff; width:64px; height:64px; border-radius:16px; display:flex; align-items:center; justify-content:center; margin:0 auto 20px; font-size:1.8rem;">
                            🔍
                        </div>
                        <h3 style="margin:0 0 12px; color:#2d3748; font-size:1.4rem; font-weight:600;">Review Asset Request</h3>
                        <p style="margin:0; color:#718096; font-size:1rem; max-width:400px; margin:0 auto;">Please review the asset requirements and justification before approving</p>
                    </div>
                    
                    <a href="${url}" style="background:linear-gradient(90deg, #4299e1 0%, #3182ce 100%); color:#165283; text-decoration:none; padding:18px 44px; border-radius:12px; font-weight:600; font-size:1.1rem; display:inline-block; box-shadow:0 6px 20px rgba(66,153,225,0.3); transition:all 0.3s ease;">
                        <span style="margin-right:10px;">🔗</span> Review & Take Action
                    </a>
                    
                    
                </div>

            </td>
        </tr>

        <!-- Footer -->
        <tr>
            <td style="background:#2d3748; padding:32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td valign="top" style="padding-right:24px;">
                            <h4 style="margin:0 0 20px; color:#fff; font-size:1.2rem; font-weight:600;">IT Support Team</h4>
                            <div style="margin-bottom:16px;">
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">📞</span>
                                    </div>
                                    <span style="color:#e2e8f0; font-size:0.95rem;">Ext: 251 / 2510</span>
                                </div>
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">✉️</span>
                                    </div>
                                    <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">helpdesk.it@apotheconpharma.com</a>
                                </div>
                                <div style="display:flex; align-items:center;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">🌐</span>
                                    </div>
                                    <a href="https://www.apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">www.apotheconpharma.com</a>
                                </div>
                            </div>
                        </td>
                        <td valign="top" style="text-align:right;">
                            <div style="margin-bottom:20px;">
                                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:50px; border-radius:10px; margin-bottom:12px;" />
                                <h4 style="margin:0 0 8px; color:#fff; font-size:1.2rem; font-weight:600;">Apothecon Pharmaceuticals</h4>
                                <p style="margin:0; color:#a0aec0; font-size:0.9rem; line-height:1.4;">Padra-Jambusar Highway, Village Dabhasa,<br>Tal. Padra, Vadodara, Gujarat 391440</p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border-top:1px solid #4a5568; padding-top:24px; margin-top:24px;">
                            <p style="margin:0; text-align:center; color:#a0aec0; font-size:0.85rem; line-height:1.4;">
                                This is an automated notification. Please do not reply to this email.<br>
                                © ${new Date().getFullYear()} Apothecon Pharmaceuticals Pvt. Ltd. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

    </table>

</body>
</html>
  `;

  const requestId = request.requestNumber || request._id || "Unknown";
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: email,
    cc: ccList,
    subject: `🔐 Kindly Review & Approve:- [Annexure-2: New Asset Request Form] - ${requestId}`,
    html,
  };

  // Keep threading
  if (request.emailThreadId) {
    mailOptions.inReplyTo = request.emailThreadId;
    mailOptions.references = [request.emailThreadId];
  }

  try {
    const info = await transporter.sendMail(mailOptions);
    if (!request.emailThreadId) {
      request.emailThreadId = info.messageId;
      await request.save();
    }
    console.log(`Approval email sent to ${role} (${email}): ${info.response}`);
  } catch (err) {
    console.error("Error sending approval email:", err);
  }
}

async function sendAssestsDeclineEmail(request, approverName, role, remarks) {
  try {
    // Fetch requester email
    const requester = await Staff.findOne({
      employeeId: request.requesterEmpId,
    });

    // Fetch approval history (Audit Logs)
    const logs = await AuditLog.find({ requestId: request._id }).sort({
      createdAt: 1,
    });

    const url = `${process.env.APP_BASE_URL}/login2`;

    // 🧩 Initialize CC list
    const ccList = [];

    // Add requester’s email to CC
    if (
      request.requesterEmail &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.requesterEmail)
    ) {
      ccList.push(request.requesterEmail.trim());
    }

    const trailHtml = logs
      .map(
        (log) => `
        <tr>
          <td style="padding:6px;">${log.approverName || "-"}</td>
          <td style="padding:6px;">${log.approverRole}</td>
          <td style="padding:6px; color:${log.action === "Declined" ? "red" : "green"
          };">
            ${log.action}
          </td>
          <td style="padding:6px;">${new Date(
            log.createdAt
          ).toLocaleString()}</td>
        </tr>
      `
      )
      .join("");

    const approvalTrail = `
      <div style="background: #f8f9fa; border-radius: 12px; padding: 20px; margin: 20px 0;">
        <h3 style="color: #d9534f; margin-top: 0; margin-bottom: 16px;">📜 Approval History</h3>
        <table style="width: 100%; border-collapse: collapse; font-size: 0.95rem;" border="1" cellspacing="0" cellpadding="6">
          <tr style="background:#ffeaea; color:#333;">
            <th style="padding:8px;">Approver</th>
            <th style="padding:8px;">Action</th>
            <th style="padding:8px;">Date</th>
          </tr>
          ${trailHtml}
        </table>
      </div>
    `;

    const html = `
    <html>
      <body style="font-family: Arial, sans-serif; background:#f9f9f9; padding:20px;">
        <div style="max-width:650px; margin:auto; background:#fff; border-radius:12px; padding:20px; box-shadow:0 4px 10px rgba(0,0,0,0.1);">
          <h3>Employee Details</h3>
          <ul>
            <li><b>Name:</b> ${request.firstName} ${request.lastName}</li>
            <li><b>Employee ID:</b> ${request.employeeId}</li>
            <li><b>Department:</b> ${request.department}</li>
            <li><b>Designation:</b> ${request.designation || "-"}</li>
            <li><b>Justification:</b> ${(request.justification || "-")
        .toString()
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")}</li>
          </ul>
          ${approvalTrail}

          <!-- Signature Section -->
      <div style="background: #f8fafd; font-size: 0.9rem; padding: 18px 24px; border-top: 1px solid #e0e7ff;">
        <table style="width:100%; font-family: Arial, sans-serif; font-size: 0.9rem; color:#333;">
          <tr>
            <td style="width:50%; vertical-align: top;">
              <p style="margin:0; font-weight:bold; font-size:2rem;">IT Team</p>
              <p style="margin:0; color:#555; font-weight:bold;">Ext:- 251/2510</p>
              <p style="margin:4px 0;">
                <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#667eea; text-decoration:none;">helpdesk.it@apotheconpharma.com</a>
              </p>
              <p style="margin:4px 0;">
                <a href="https://www.apotheconpharma.com" target="_blank" style="color:#667eea; text-decoration:none;">www.apotheconpharma.com</a>
              </p>
            </td>
            <td style="width:50%; text-align:right; vertical-align: top;">
             <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:60px;">
              <p style="margin:4px 0; font-weight:bold; color:#0073aa; font-size:1.2rem;">Apothecon Pharmaceuticals Pvt. Ltd.</p>
              <p style="margin:0; color:#555;">Padra-Jambusar Highway,<br>Village Dabhasa, Tal. Padra<br>Vadodara, Gujarat 391440</p>
            </td>
          </tr>
        </table>
      </div>
        </div>
      </body>
    </html>
    `;

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: requester?.email || request.hodEmail, // send to requester (fallback Head)
      cc: ccList,
      subject: `❌ Declined:- [Annexure-2: New Asset Request Form]`,
      html,
    };

    await transporter.sendMail(mailOptions);
    console.log(`📩 Decline email sent for request ${request._id}`);
  } catch (err) {
    console.error("Error sending decline email:", err);
  }
}

async function sendAssetCompletionEmail(request) {
  const ccList = new Set(); // Prevent duplicates

  const addIfValidEmail = (email) => {
    if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      ccList.add(email.trim().toLowerCase());
    }
  };

  addIfValidEmail(request.requesterEmail);
  addIfValidEmail(request.assignedEmailId);

  // Only add Windows/Internet IDs if they are actual emails
  [request.assignedWindowsId, request.assignedInternetId].forEach((id) => {
    if (id && id.includes("@")) addIfValidEmail(id);
  });

  // ✅ Fetch all IT Admins from database
  const itAdmins = await Staff.find({
    userRoles: "IT Admin",
    isActive: true,
  }).select("email");
  console.log(`📧 Found ${itAdmins.length} IT Admins for sendAssetCompletionEmail`);

  itAdmins.forEach((admin) => {
    console.log(`   - Attempting to add IT Admin email: ${admin.email}`);
    addIfValidEmail(admin.email);
  });

  // ✅ Fetch all IT & SAP Head from database
  const itSapHeads = await Staff.find({
    userRoles: "IT & SAP Head",
    isActive: true,
  }).select("email");
  console.log(`📧 Found ${itSapHeads.length} IT & SAP Heads for sendAssetCompletionEmail`);

  itSapHeads.forEach((head) => {
    console.log(`   - Attempting to add IT & SAP Head email: ${head.email}`);
    addIfValidEmail(head.email);
  });
  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Asset Request Completed</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    </style>
</head>
<body style="margin:0; padding:0; background:linear-gradient(135deg, #f6f8ff 0%, #eef1fa 100%); font-family:'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; color:#1a202c; line-height:1.5;">
    
    <!-- Main Container -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:650px; margin:32px auto; background:#ffffff; border-radius:24px; box-shadow:0 16px 48px rgba(102,126,234,0.15); overflow:hidden;">
        

        <!-- Content Area -->
        <tr>
            <td style="padding:40px 32px;">

                <!-- Greeting -->
                <div style="margin-bottom:32px;">
                    <p style="font-size:1.2rem; color:#4a5568; margin:0 0 12px;"><strong style="color:#2d3748;">Dear Sir,</strong></p>
                    <p style="font-size:1.1rem; color:#4a5568; margin:0; line-height:1.6;">
                        The asset request for <strong style="color:#4299e1;">${request.firstName} ${request.lastName}</strong> 
                        has been successfully completed and all assets have been allocated.
                    </p>
                </div>

                <!-- Completion Badge -->
                <div style="background:#c6f6d5; border:2px solid #9ae6b4; border-radius:12px; padding:16px 20px; margin:24px 0 32px; display:flex; align-items:center; justify-content:center;">
                    <div style="display:flex; align-items:center;">
                        <div style="background:#38a169; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                            <span style="font-size:1.3rem;">✓</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#22543d; font-size:1.3rem; font-weight:600;">Asset Allocation Complete</h3>
                            <p style="margin:4px 0 0; color:#2f855a; font-size:0.95rem;">All requested assets have been assigned successfully</p>
                        </div>
                    </div>
                </div>

                <!-- Two Column Layout -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:32px;">
                    <tr>
                        <!-- Employee Details Card -->
                        <td width="50%" valign="top" style="padding-right:16px;">
                            <div style="background:#f7fafc; border-radius:16px; border:1px solid #e2e8f0; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#4299e1; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">👤</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Employee Details</h3>
                                </div>
                                
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                        <td style="padding:12px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Name</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.firstName} ${request.lastName}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:12px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Employee ID</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.employeeId}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:12px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Department</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.department}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:12px 0;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Designation</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.designation || "-"}</div>
                                        </td>
                                    </tr>
                                </table>
                            </div>
                        </td>

                        <!-- Justification Card -->
                        <td width="50%" valign="top" style="padding-left:16px;">
                            <div style="background:#fefcbf; border-radius:16px; border:1px solid #faf089; padding:24px; height:100%;">
                                <div style="display:flex; align-items:flex-start; margin-bottom:20px;">
                                    <div style="background:#d69e2e; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.2rem;">💬</span>
                                    </div>
                                    <div>
                                        <h3 style="margin:0 0 12px; color:#744210; font-size:1.2rem; font-weight:600;">Justification</h3>
                                        <div style="background:#ffffff; border-radius:10px; padding:16px; border:1px solid #e2e8f0; min-height:120px;">
                                            <p style="margin:0; color:#975a16; font-size:0.95rem; line-height:1.6;">${(request.justification || "-").toString().replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </td>
                    </tr>
                </table>

                <!-- Asset Allocation Details -->
                <div style="background:#f0f9ff; border-radius:16px; border:1px solid #bee3f8; padding:28px; margin-bottom:32px;">
                    <div style="display:flex; align-items:center; margin-bottom:24px;">
                        <div style="background:#4299e1; color:#fff; width:48px; height:48px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.4rem;">💻</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#2d3748; font-size:1.3rem; font-weight:600;">Asset Allocation Details</h3>
                            <p style="margin:4px 0 0; color:#718096; font-size:0.95rem;">Allocated hardware/software information</p>
                        </div>
                    </div>
                    
                    <div style="overflow-x:auto;">
                        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse; min-width:400px;">
                            <thead>
                                <tr style="background:#ebf8ff;">
                                    <th style="text-align:left; padding:14px 20px; font-size:0.95rem; font-weight:600; color:#2c5282; border-bottom:2px solid #bee3f8;">Category</th>
                                    <th style="text-align:left; padding:14px 20px; font-size:0.95rem; font-weight:600; color:#2c5282; border-bottom:2px solid #bee3f8;">Details</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${request.completionDetails?.asset
      ? `
                                <tr style="border-bottom:1px solid #e2e8f0;">
                                    <td style="padding:14px 20px; font-size:0.95rem; font-weight:500; color:#4a5568; background:#f7fafc;">Asset Type</td>
                                    <td style="padding:14px 20px; font-size:0.95rem; color:#2d3748; font-weight:600;">${request.completionDetails.asset}</td>
                                </tr>
                                `
      : ""
    }
                                
                                ${request.completionDetails?.model
      ? `
                                <tr style="border-bottom:1px solid #e2e8f0;">
                                    <td style="padding:14px 20px; font-size:0.95rem; font-weight:500; color:#4a5568; background:#f7fafc;">Model</td>
                                    <td style="padding:14px 20px; font-size:0.95rem; color:#2d3748;">${request.completionDetails.model}</td>
                                </tr>
                                `
      : ""
    }
                                
                                ${request.completionDetails?.serialNumber
      ? `
                                <tr style="border-bottom:1px solid #e2e8f0;">
                                    <td style="padding:14px 20px; font-size:0.95rem; font-weight:500; color:#4a5568; background:#f7fafc;">Serial Number</td>
                                    <td style="padding:14px 20px; font-size:0.95rem; color:#2d3748; font-family:'Monaco', 'Courier New', monospace;">${request.completionDetails.serialNumber}</td>
                                </tr>
                                `
      : ""
    }
                                
                                ${request.completionDetails?.otherDetails
      ? `
                                <tr style="border-bottom:1px solid #e2e8f0;">
                                    <td style="padding:14px 20px; font-size:0.95rem; font-weight:500; color:#4a5568; background:#f7fafc;">Other Details</td>
                                    <td style="padding:14px 20px; font-size:0.95rem; color:#2d3748;">${request.completionDetails.otherDetails}</td>
                                </tr>
                                `
      : ""
    }
                                
                                ${request.remark
      ? `
                                <tr>
                                    <td style="padding:14px 20px; font-size:0.95rem; font-weight:500; color:#4a5568; background:#f7fafc;">Remarks</td>
                                    <td style="padding:14px 20px; font-size:0.95rem; color:#2d3748;">
                                        <div style="background:#fefcbf; border-left:3px solid #d69e2e; padding:10px 14px; border-radius:6px;">
                                            ${request.remark}
                                        </div>
                                    </td>
                                </tr>
                                `
      : ""
    }
                            </tbody>
                        </table>
                    </div>
                    
                    ${!request.completionDetails?.asset &&
      !request.completionDetails?.model &&
      !request.completionDetails?.serialNumber &&
      !request.completionDetails?.otherDetails
      ? `
                    <div style="text-align:center; padding:32px; background:#edf2f7; border-radius:12px;">
                        <div style="color:#a0aec0; font-size:1.1rem; margin-bottom:12px;">📋</div>
                        <div style="color:#718096; font-size:1rem; font-weight:500;">No specific allocation details provided</div>
                        <div style="color:#a0aec0; font-size:0.9rem; margin-top:8px;">General asset allocation completed</div>
                    </div>
                    `
      : ""
    }
                </div>

                ${request.remark
      ? `
                `
      : ""
    }

            </td>
        </tr>

        <!-- Footer -->
        <tr>
            <td style="background:#2d3748; padding:32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td valign="top" style="padding-right:24px;">
                            <h4 style="margin:0 0 20px; color:#fff; font-size:1.2rem; font-weight:600;">IT Support Team</h4>
                            <div style="margin-bottom:16px;">
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">📞</span>
                                    </div>
                                    <span style="color:#e2e8f0; font-size:0.95rem;">Ext: 251 / 2510</span>
                                </div>
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">✉️</span>
                                    </div>
                                    <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">helpdesk.it@apotheconpharma.com</a>
                                </div>
                                <div style="display:flex; align-items:center;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">🌐</span>
                                    </div>
                                    <a href="https://www.apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">www.apotheconpharma.com</a>
                                </div>
                            </div>
                        </td>
                        <td valign="top" style="text-align:right;">
                            <div style="margin-bottom:20px;">
                                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:50px; border-radius:10px; margin-bottom:12px;" />
                                <h4 style="margin:0 0 8px; color:#fff; font-size:1.2rem; font-weight:600;">Apothecon Pharmaceuticals</h4>
                                <p style="margin:0; color:#a0aec0; font-size:0.9rem; line-height:1.4;">Padra-Jambusar Highway, Village Dabhasa,<br>Tal. Padra, Vadodara, Gujarat 391440</p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border-top:1px solid #4a5568; padding-top:24px; margin-top:24px;">
                            <p style="margin:0; text-align:center; color:#a0aec0; font-size:0.85rem; line-height:1.4;">
                                This is an automated notification. Please do not reply to this email.<br>
                                © ${new Date().getFullYear()} Apothecon Pharmaceuticals Pvt. Ltd. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>

    </table>

</body>
</html>
`;

  const requestId = request.requestNumber || request._id || "Unknown";
  const mailOptions = {
    from: process.env.EMAIL_USER,
    to: request.hodEmail, // 👈 can extend this to CC requestor, IT, HR, etc.
    cc: [...Array.from(ccList), "helpdesk.it@apotheconpharma.com"],
    subject: `✅ Asset Assigned: ${request.firstName} ${request.lastName} - ${requestId}`,
    html,
  };

  // ✅ Log email recipients
  console.log(`📧 sendAssetCompletionEmail recipients - TO: ${request.hodEmail}, CC: ${Array.from(ccList).join(", ")}`);

  // ✅ Keep email threading
  if (request.emailThreadId) {
    mailOptions.inReplyTo = request.emailThreadId;
    mailOptions.references = [request.emailThreadId];
  }

  try {
    const info = await transporter.sendMail(mailOptions);

    if (!request.emailThreadId) {
      request.emailThreadId = info.messageId;
      await request.save();
      console.log(
        `📩 Stored emailThreadId for request ${request._id}: ${info.messageId}`
      );
    }

    console.log(
      `Completion email sent for request ${request._id}: ${info.response}`
    );
  } catch (err) {
    console.error("Error sending completion email:", err);
  }
}
async function sendAssetHoldNotificationEmail(
  request,
  approverName,
  name,
  role,
  holdRemarks,
  remarks,
) {
  try {
    const url = `${process.env.APP_BASE_URL}/login2`;
    // Fetch audit history
    const logs = await AuditLog.find({ requestId: request._id }).sort({
      createdAt: 1,
    });

    // Validate email recipient
    const recipientEmail = request.hodEmail || request.requesterEmail;
    if (!recipientEmail || !/^\S+@\S+\.\S+$/.test(recipientEmail)) {
      console.warn(
        `Skipping asset hold notification: No valid email for request ${request._id}`
      );
      return;
    }

    // CC list
    const ccList = [];
    if (
      request.requesterEmail &&
      /^\S+@\S+\.\S+$/.test(request.requesterEmail)
    ) {
      ccList.push(request.requesterEmail.trim());
    }

    // Get asset list
    const assetList = [];
    if (request.assetRequest) {
      if (request.assetRequest.laptop) assetList.push("💻 Laptop");
      if (request.assetRequest.desktop) assetList.push("🖥 Desktop");
      if (request.assetRequest.printer) assetList.push("🖨 Printer");
      if (request.assetRequest.monitor) assetList.push("🖥 Monitor");
      if (request.assetRequest.storage) assetList.push("💾 Storage");
      if (request.assetRequest.other)
        assetList.push(`📦 Other: ${request.assetRequest.otherText || ""}`);
    }

    // Generate audit trail HTML
    const trailHtml = logs
      .map(
        (log) => `
          <tr style="border-bottom:1px solid #e2e8f0;">
            <td style="padding:12px 16px; font-size:0.95rem; color:#2d3748;">${log.approverName || "-"}</td>
            <td style="padding:12px 16px;">
              <span style="background:${log.action === "Approved"
            ? "#c6f6d5"
            : log.action === "Rejected" || log.action === "Declined"
              ? "#fed7d7"
              : log.action === "Hold"
                ? "#fed7d7"
                : "#e2e8f0"
          }; color:${log.action === "Approved"
            ? "#22543d"
            : log.action === "Rejected" || log.action === "Declined"
              ? "#742a2a"
              : log.action === "Hold"
                ? "#742a2a"
                : "#4a5568"
          }; padding:4px 10px; border-radius:12px; font-size:0.85rem; font-weight:500;">
                ${log.action}
              </span>
            </td>
            <td style="padding:12px 16px; font-size:0.95rem; color:#718096;">${new Date(
            log.createdAt
          ).toLocaleString()}</td>
          </tr>`
      )
      .join("");


    const approvalTrail = `
      <div style="background:#f8fafc; border-radius:14px; border:1px solid #e2e8f0; padding:24px; margin-bottom:28px;">
        <div style="display:flex; align-items:center; margin-bottom:20px;">
          <div style="background:#4c51bf; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
            <span style="font-size:1.1rem;">📜</span>
          </div>
          <div>
            <h3 style="margin:0; color:#2d3748; font-size:1.1rem; font-weight:600;">Approval History</h3>
            <p style="margin:4px 0 0; color:#718096; font-size:0.9rem;">Track of all actions taken on this request</p>
          </div>
        </div>
        
        <div style="overflow-x:auto;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse; min-width:400px;">
            <thead>
              <tr style="background:#edf2f7;">
                <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Approver</th>
                <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Action</th>
                <th style="text-align:left; padding:12px 16px; font-size:0.9rem; font-weight:600; color:#4a5568; border-bottom:2px solid #cbd5e0;">Date & Time</th>
              </tr>
            </thead>
            <tbody>
              ${logs.length > 0 ? trailHtml : `
                <tr>
                  <td colspan="3" style="padding:24px; text-align:center; color:#a0aec0; font-size:0.95rem;">
                    No approval actions recorded yet
                  </td>
                </tr>
              `}
            </tbody>
          </table>
        </div>
      </div>
    `;

    const html = `
    <!DOCTYPE html>
    <html>
    <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Assets Request On Hold</title>
    <style>
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap');
    </style>
</head>
    <body style="font-family: Arial, sans-serif; background:#f9f9f9; padding:20px;">
      <div style="max-width:650px; margin:auto; background:#fff; border-radius:12px; padding:20px; box-shadow:0 4px 10px rgba(0,0,0,0.1);">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:650px; margin:32px auto; background:#ffffff; border-radius:20px; box-shadow:0 12px 40px rgba(102,126,234,0.12); overflow:hidden;">
        <!-- Header Banner -->
        <tr>
            <td style="background:linear-gradient(90deg, #f59e0b 0%, #d97706 100%); padding:28px 32px; text-align:center;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td align="center">
                            <h1 style="color:#165283; margin:0; font-size:1.8rem; font-weight:700; letter-spacing:-0.3px;">Assets Request On Hold</h1>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
        <!-- Main Content -->
        <tr>
            <td style="padding:32px;">
        <!-- Greeting -->
                <div style="margin-bottom:24px;">
                    <p style="font-size:1.1rem; color:#4a5568; margin:0 0 8px;">Dear <strong style="color:#2d3748;">${name}</strong>,</p>
                    <p style="font-size:1rem; color:#4a5568; margin:0;">
                        An asset request has been put on hold by <strong style="color:#f59e0b;">${approverName} </strong>.
                    </p>
                </div>

                <!-- On Hold Badge -->
                <div style="background:#fffbeb; border:2px solid #f59e0b; border-radius:12px; padding:16px 20px; margin:24px 0 32px; display:flex; align-items:center; justify-content:center;">
                    <div style="display:flex; align-items:center;">
                        <div style="background:#f59e0b; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                            <span style="font-size:1.3rem;">⏸️</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#92400e; font-size:1.3rem; font-weight:600;">Request On Hold</h3>
                        </div>
                    </div>
                </div>
                <!-- Two Column Layout -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:32px;">
                    <tr>
                        <!-- Employee Details Card -->
                        <td width="50%" valign="top" style="padding-right:16px;">
                            <div style="background:#f7fafc; border-radius:16px; border:1px solid #e2e8f0; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#667eea; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">👤</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Employee Details</h3>
                                </div>
                                
                                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Name</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.firstName} ${request.secondName || ""} ${request.lastName}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Employee ID</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.employeeId}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0; border-bottom:1px solid #edf2f7;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Department</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.department}</div>
                                        </td>
                                    </tr>
                                    <tr>
                                        <td style="padding:10px 0;">
                                            <div style="color:#718096; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Designation</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${request.designation || "-"}</div>
                                        </td>
                                    </tr>
                                </table>
                            </div>
                        </td>

                        <!-- Hold Details Card -->
                        <td width="50%" valign="top" style="padding-left:16px;">
                            <div style="background:#fffbeb; border-radius:16px; border:1px solid #f59e0b; padding:24px; height:100%;">
                                <div style="display:flex; align-items:center; margin-bottom:20px;">
                                    <div style="background:#f59e0b; color:#fff; width:44px; height:44px; border-radius:12px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                                        <span style="font-size:1.3rem;">📋</span>
                                    </div>
                                    <h3 style="margin:0; color:#2d3748; font-size:1.2rem; font-weight:600;">Hold Details</h3>
                                </div>
                                
                                <div style="margin-bottom:24px;">
                                    <div style="background:#ffffff; border:1px solid #fde68a; border-radius:12px; padding:20px;">
                                        <div>
                                            <div style="color:#92400e; font-size:0.9rem; font-weight:500; margin-bottom:4px;">Remarks</div>
                                            <div style="color:#2d3748; font-size:1.1rem; font-weight:600;">${role || "No remarks provided"}</div>
                                        </div>
                                    </div>
                                </div>
                                
                                <div style="background:#fef3c7; border-radius:10px; padding:12px 16px; text-align:center;">
                                    <p style="margin:0; color:#92400e; font-size:0.9rem; font-weight:500;">
                                        <span style="margin-right:6px;">ℹ️</span> This request will remain on hold until further action
                                    </p>
                                </div>
                            </div>
                        </td>
                    </tr>
                </table>

                 <!-- Access Requirements Card -->
                <div style="background:#f0f9ff; border-radius:14px; border:1px solid #bee3f8; padding:24px; margin-bottom:28px;">
                    <div style="display:flex; align-items:center; margin-bottom:20px;">
                        <div style="background:#4299e1; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.1rem;">🔐</span>
                        </div>
                        <div>
                            <h3 style="margin:0; color:#2d3748; font-size:1.1rem; font-weight:600;">Asset Requirements</h3>
                            
                        </div>
                    </div>
                    
                    <div style="display:grid; grid-template-columns:1fr 1fr; gap:16px;">
                        <div>
                            <h4 style="margin:0 0 8px; color:#4a5568; font-size:1rem; font-weight:600;">Request Assets:</h4>
                            <div style="color:#2d3748; font-size:0.95rem; line-height:1.6;">
                               <b> ${assetList.length > 0 ? assetList.join(", ") : "None specified"}
                            </div>
                        </div>
                        
                    </div>
                </div>

                 <!-- Justification Card -->
                <div style="background:#fefcbf; border-radius:14px; border:1px solid #faf089; padding:24px; margin-bottom:28px;">
                    <div style="display:flex; align-items:flex-start; margin-bottom:16px;">
                        <div style="background:#d69e2e; color:#fff; width:40px; height:40px; border-radius:10px; display:flex; align-items:center; justify-content:center; margin-right:16px; flex-shrink:0;">
                            <span style="font-size:1.1rem;">💬</span>
                        </div>
                        <div>
                            <h3 style="margin:0 0 8px; color:#744210; font-size:1.1rem; font-weight:600;">Justification</h3>
                            <p style="margin:0; color:#975a16; font-size:0.95rem; line-height:1.6;">${(request.justification || "No justification provided")
        .toString()
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
      }</p>
                        </div>
                    </div>
                </div>

                <!-- Approval History -->
                ${approvalTrail}

                
            </td>
        </tr>

        <!-- Footer -->
        <tr>
            <td style="background:#2d3748; padding:32px;">
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                    <tr>
                        <td valign="top" style="padding-right:24px;">
                            <h4 style="margin:0 0 20px; color:#fff; font-size:1.2rem; font-weight:600;">IT Support Team</h4>
                            <div style="margin-bottom:16px;">
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">📞</span>
                                    </div>
                                    <span style="color:#e2e8f0; font-size:0.95rem;">Ext: 251 / 2510</span>
                                </div>
                                <div style="display:flex; align-items:center; margin-bottom:10px;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">✉️</span>
                                    </div>
                                    <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">helpdesk.it@apotheconpharma.com</a>
                                </div>
                                <div style="display:flex; align-items:center;">
                                    <div style="background:#4a5568; color:#a0aec0; width:32px; height:32px; border-radius:8px; display:flex; align-items:center; justify-content:center; margin-right:12px;">
                                        <span style="font-size:0.9rem;">🌐</span>
                                    </div>
                                    <a href="https://www.apotheconpharma.com" style="color:#e2e8f0; text-decoration:none; font-size:0.95rem;">www.apotheconpharma.com</a>
                                </div>
                            </div>
                        </td>
                        <td valign="top" style="text-align:right;">
                            <div style="margin-bottom:20px;">
                                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:50px; border-radius:10px; margin-bottom:12px;" />
                                <h4 style="margin:0 0 8px; color:#fff; font-size:1.2rem; font-weight:600;">Apothecon Pharmaceuticals</h4>
                                <p style="margin:0; color:#a0aec0; font-size:0.9rem; line-height:1.4;">Padra-Jambusar Highway, Village Dabhasa,<br>Tal. Padra, Vadodara, Gujarat 391440</p>
                            </div>
                        </td>
                    </tr>
                    <tr>
                        <td colspan="2" style="border-top:1px solid #4a5568; padding-top:24px; margin-top:24px;">
                            <p style="margin:0; text-align:center; color:#a0aec0; font-size:0.85rem; line-height:1.4;">
                                This is an automated notification. Please do not reply to this email.<br>
                                © ${new Date().getFullYear()} Apothecon Pharmaceuticals Pvt. Ltd. All rights reserved.
                            </p>
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
        
    </table>
      </div>
    </body>
    </html>
    `;

    const requestId = request.requestNumber || request._id || "Unknown";
    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: request.hodEmail,
      cc: ccList, // CC requester
      subject: `⚠️ Asset Request On Hold: ${request.firstName} ${request.lastName} - ${request.employeeId} - ${requestId}`,
      html,
    };

    // Maintain threading
    if (request.emailThreadId) {
      mailOptions.inReplyTo = request.emailThreadId;
      mailOptions.references = [request.emailThreadId];
    }

    await transporter.sendMail(mailOptions);
    console.log(
      `Asset hold notification email sent for request ${request._id}`
    );
  } catch (err) {
    console.error("Error sending asset hold email:", err);
  }
}
app.get("/api/asset-request/my", authenticateToken, async (req, res) => {
  try {
    const employeeId = req.user.employeeId;
    const list = await AssetRequest.find({ requesterEmpId: employeeId }).sort({
      createdAt: -1,
    });
    return res.json(list);
  } catch (err) {
    console.error(err);
    return res
      .status(500)
      .json({ error: "Failed to fetch your asset requests" });
  }
});

// Get pending AssetRequests for current approver
app.get(
  "/api/asset-request/pending-for-me",
  authenticateToken,
  async (req, res) => {
    try {
      const requests = await AssetRequest.find({
        "currentApprover.employeeId": req.user.employeeId,
        status: "pending",
      });
      res.json(requests);
    } catch (err) {
      res.status(500).json({ message: err.message });
    }
  }
);
// === ANNEXURE-2 (AssetRequest) APPROVAL FLOW (Multi-role Safe) ===
app.put(
  "/api/asset-request/:id/action",
  authenticateToken,
  async (req, res) => {
    try {
      const { action, remarks } = req.body;
      if (!["approve", "decline"].includes(action)) {
        return res.status(400).json({ error: "Invalid action" });
      }

      // ✅ Fetch the request first
      const reqDoc = await AssetRequest.findById(req.params.id);
      if (!reqDoc) return res.status(404).json({ error: "Request not found" });

      // ✅ Normalize roles (handle array or string)
      const userRoles = Array.isArray(req.user.userRoles)
        ? req.user.userRoles
        : [req.user.userRole || req.user.role];
      const employeeId = req.user.employeeId;
      const approverName = `${req.user.firstName || ""} ${req.user.lastName || ""
        }`.trim();

      // ✅ Allowed roles = currentStage OR Admin / IT Admin
      const allowedRoles = ["Admin", "IT Admin", reqDoc.currentStage];

      // Check if user has any allowed role
      const isAllowed = userRoles.some((r) => allowedRoles.includes(r));

      if (!isAllowed) {
        return res
          .status(403)
          .json({ error: "Not authorized for this action" });
      }

      let nextStage = null;

      if (action === "approve") {
        reqDoc.approvalHistory.push({
          stage: reqDoc.currentStage,
          approverEmployeeId: employeeId,
          approverName,
          approverRole: userRoles.join(", "),
          action: "Approved",
          remarks,
        });

        nextStage = getNextStage(
          reqDoc.department,
          reqDoc.currentStage,
          getApprovalFlowOptionsForRequest(reqDoc)
        );

        if (nextStage) {
          reqDoc.currentStage = nextStage;
          reqDoc.status = "pending";

          // 📧 Notify next approver(s)
          const isDeptHeadStage =
            nextStage.endsWith("Head") &&
            !["HR & ADMIN Head", "IT & SAP Head"].includes(nextStage);
          const nextApprovers = await Staff.find(
            isDeptHeadStage
              ? { userRoles: nextStage, departments: reqDoc.department, isActive: true }
              : { userRoles: { $in: [nextStage] }, isActive: true }
          );

          await Promise.all(
            nextApprovers.map((ap) =>
              sendAssetsApprovalEmail(
                {
                  name: `${ap.firstName} ${ap.lastName}`,
                  email: ap.email,
                  role: nextStage,
                },
                reqDoc
              )
            )
          );
        } else {
          // ✅ Final approval reached
          reqDoc.status = "approved";
          reqDoc.currentStage = null;

          reqDoc.approvalHistory.push({
            stage: "Completed",
            approverEmployeeId: employeeId,
            approverName,
            approverRole: userRoles.join(", "),
            action: "Completed",
            remarks: "All approvals done.",
          });

          await sendAssetCompletionEmail(reqDoc);
        }
      } else if (action === "decline") {
        reqDoc.status = "declined";
        reqDoc.currentStage = null;
        reqDoc.approvalHistory.push({
          stage: reqDoc.currentStage,
          approverEmployeeId: employeeId,
          approverName,
          approverRole: userRoles.join(", "),
          action: "Declined",
          remarks,
        });

        // 📧 Decline email
        await sendAssestsDeclineEmail(
          reqDoc,
          approverName,
          userRoles.join(", "),
          remarks
        );
      }

      await reqDoc.save();

      // 🧾 Audit log
      if (typeof logAudit === "function") {
        await logAudit(
          reqDoc._id,
          action === "approve" ? "Approved" : "Declined",
          reqDoc.currentStage || "Completed",
          employeeId,
          userRoles.join(", "),
          remarks,
          approverName
        );
      }

      res.json({
        message: `Asset request ${action}d successfully`,
        request: reqDoc,
      });
    } catch (err) {
      console.error("Error in asset-request action:", err);
      res.status(500).json({ error: "Failed to process action" });
    }
  }
);

app.patch(
  "/api/asset-requests/:id/resubmit-after-completion",
  authenticateToken,
  async (req, res) => {
    try {
      const { remarks } = req.body;
      const { id } = req.params;
      const empId = req.user.employeeId;
      const userRoles = req.user.userRoles || [];

      // Fetch the asset request
      const request = await AssetRequest.findById(id);
      if (!request)
        return res.status(404).json({ error: "Asset request not found" });

      // Only original requester, current user, or IT Admin can resubmit
      const isOriginalRequester =
        request.requesterEmpId?.toString() === empId.toString();
      const isCurrentUser = request.employeeId?.toString() === empId.toString();
      const isITAdmin = userRoles.includes("IT Admin");

      if (!isOriginalRequester && !isCurrentUser && !isITAdmin) {
        return res
          .status(403)
          .json({ error: "You cannot resubmit this asset request." });
      }

      // Only completed requests can be resubmitted
      if (request.status !== "completed" && request.status !== "resubmitted") {
        return res
          .status(400)
          .json({ error: "Only completed requests can be resubmitted." });
      }

      // Determine flow and first role (GM+ skips HOD)
      const isGm = isGeneralManagerOrAbove(request.designation);
      const flow = approvalFlowForDepartment(
        request.department,
        getApprovalFlowOptionsForRequest(request)
      );
      const firstRole = flow[0] || (isGm ? "HR & ADMIN Head" : (request.department ? `${request.department} Head` : "Department Head"));

      // Update request status and stage
      request.status = "resubmitted";
      request.currentStage = firstRole;

      // Get full name of the logged-in user
      const staff = await Staff.findOne({ employeeId: empId });
      const approverName = staff
        ? `${staff.firstName} ${staff.secondName || ""} ${staff.lastName}`.trim()
        : req.user.username || "User";

      // Add approval history
      request.approvalHistory.push({
        stage: "User",
        approverEmployeeId: empId,
        approverName,
        approverRole: isITAdmin ? "IT Admin" : "User",
        action: "Resubmitted",
        remarks: remarks || "Resubmitted after completion",
        date: new Date(),
      });

      // Save request
      await request.save();

      // ========================
      // ✅ Audit Trail Logging
      // ========================
      try {
        await logAudit(
          request._id,
          "Resubmitted",
          isITAdmin ? "IT Admin" : "User",
          empId,
          userRoles.join(", "),
          remarks || "Resubmitted after completion",
          approverName
        );
      } catch (auditErr) {
        console.error("Audit log failed:", auditErr);
      }

      // Notify approver
      if (isGm) {
        try {
          const hrApprovers = await Staff.find({
            userRoles: { $in: [firstRole] },
            isActive: true,
          });
          await Promise.all(
            hrApprovers.map((a) =>
              sendAssetsApprovalEmail(
                {
                  name: `${a.firstName} ${a.lastName}`,
                  email: a.email,
                  role: firstRole,
                  cc: request.requesterEmail || "",
                },
                request
              )
            )
          );
        } catch (err) {
          console.error("HR Head asset mail error after resubmit:", err);
        }
      } else {
        const deptHead = await Staff.findOne({
          userRoles: firstRole,
          isActive: true,
        });
        if (deptHead?.email) {
          await sendAssetHodNotificationEmail(deptHead.email, request);
        }
      }

      return res.json({
        message: "Asset request resubmitted successfully.",
        request,
      });
    } catch (err) {
      console.error("Asset resubmit error:", err);
      return res.status(500).json({ error: "Server error" });
    }
  }
);

// ===================================================
// ✅ ASSET REQUEST HOLD (IT & SAP Head Only)
// ===================================================
app.patch(
  "/api/asset-request/:id/hold",
  authenticateToken,
  async (req, res) => {
    try {
      const empId = req.user.employeeId;
      const userRoles = normalizeRoles(req.user?.userRoles);

      // Only IT & SAP Head can put asset requests on hold
      const isITHead = userRoles.includes("IT & SAP Head");
      const isAdmin =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");

      if (!isITHead && !isAdmin) {
        return res
          .status(403)
          .json({ error: "Only IT & SAP Head can put asset requests on hold" });
      }

      const { holdRemarks } = req.body;

      if (!holdRemarks) {
        return res
          .status(400)
          .json({ error: "Hold remarks and reason are required" });
      }

      const request = await AssetRequest.findById(req.params.id);
      if (!request)
        return res.status(404).json({ error: "Asset request not found" });

      // Check if request is in IT stage
      if (request.currentStage !== "IT & SAP Head" && !isAdmin) {
        return res
          .status(403)
          .json({ error: "Asset request is not at IT stage" });
      }

      // Update request
      request.status = "onhold";
      request.holdBy = empId;
      request.holdAt = new Date();
      request.holdRemarks = holdRemarks;

      // Log in approval history
      const approver = await Staff.findOne({ employeeId: empId });
      const approverName = approver
        ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
        : req.user.username || "User";

      request.approvalHistory.push({
        stage: "IT & SAP Head",
        approverEmployeeId: empId,
        approverName,
        approverRole: userRoles.join(", "),
        action: "Hold",
        remarks: ` Remarks: ${holdRemarks}`,
        date: new Date(),
      });

      await request.save();

      // Log audit
      await logAudit(
        request._id,
        "Hold",
        "IT & SAP Head",
        empId,
        userRoles.join(", "),
        `Asset Hold - Remarks: ${holdRemarks}`,
        approverName
      );

      // Send notification email
      await sendAssetHoldNotificationEmail(
        request,
        approverName,
        "IT & SAP Head",
        holdRemarks,
      );

      res.json({
        message: "Asset request put on hold successfully",
        request,
      });
    } catch (err) {
      console.error("Error putting asset request on hold:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// ===================================================
// ✅ ASSET REQUEST RESUME (IT & SAP Head Only)
// ===================================================
app.patch(
  "/api/asset-request/:id/resume",
  authenticateToken,
  async (req, res) => {
    try {
      const empId = req.user.employeeId;
      const userRoles = normalizeRoles(req.user?.userRoles);

      const isITHead = userRoles.includes("IT & SAP Head");
      const isAdmin =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");

      if (!isITHead && !isAdmin) {
        return res
          .status(403)
          .json({ error: "Only IT & SAP Head can resume held asset requests" });
      }

      const request = await AssetRequest.findById(req.params.id);
      if (!request)
        return res.status(404).json({ error: "Asset request not found" });

      if (request.status !== "onhold") {
        return res.status(400).json({ error: "Asset request is not on hold" });
      }

      // Resume the request
      request.status = "pending";
      request.holdBy = null;
      request.holdAt = null;
      request.holdRemarks = null;

      // Log in approval history
      const approver = await Staff.findOne({ employeeId: empId });
      const approverName = approver
        ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
        : req.user.username || "User";

      request.approvalHistory.push({
        stage: "IT & SAP Head",
        approverEmployeeId: empId,
        approverName,
        approverRole: userRoles.join(", "),
        action: "Resumed",
        remarks: "Asset request resumed from hold",
        date: new Date(),
      });

      await request.save();

      // Log audit
      await logAudit(
        request._id,
        "Resumed",
        "IT & SAP Head",
        empId,
        userRoles.join(", "),
        "Asset request resumed from hold",
        approverName
      );

      res.json({
        message: "Asset request resumed successfully",
        request,
      });
    } catch (err) {
      console.error("Error resuming asset request:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// ===================================================
// ✅ VIEW ALL HELD REQUESTS (HR + Asset)
// ===================================================
app.get("/api/requests/onhold", authenticateToken, async (req, res) => {
  try {
    const userRoles = normalizeRoles(req.user?.userRoles);
    const isITHead = userRoles.includes("IT & SAP Head");
    const isAdmin =
      userRoles.includes("Admin") || userRoles.includes("IT Admin");

    if (!isITHead && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Only IT & SAP Head can view held requests" });
    }

    // Fetch both HR and Asset requests on hold
    const [hrRequests, assetRequests] = await Promise.all([
      Request.find({
        status: "onhold",
        $or: [
          { currentStage: "IT & SAP Head" },
          { holdBy: req.user.employeeId },
        ],
      }).sort({ holdAt: -1 }),

      AssetRequest.find({
        status: "onhold",
        $or: [
          { currentStage: "IT & SAP Head" },
          { holdBy: req.user.employeeId },
        ],
      }).sort({ holdAt: -1 }),
    ]);

    res.json({
      hrRequests: hrRequests.map((req) => ({
        _id: req._id,
        type: "Annexure-1",
        status: req.status,
        firstName: req.firstName,
        lastName: req.lastName,
        employeeId: req.employeeId,
        department: req.department,
        designation: req.designation,
        holdBy: req.holdBy,
        holdAt: req.holdAt,
        holdRemarks: req.holdRemarks,
        currentStage: req.currentStage,
        submittedAt: req.submittedAt,
        requesterName: req.requesterName,
        // Add access details for HR requests
        windowId: req.windowId,
        internetId: req.internetId,
        emailId: req.emailId,
        internalAccess: req.internalAccess,
        otherDomainAccess: req.otherDomainAccess,
        folders: req.folders,
      })),

      assetRequests: assetRequests.map((req) => ({
        _id: req._id,
        type: "Annexure-2",
        status: req.status,
        firstName: req.firstName,
        lastName: req.lastName,
        employeeId: req.employeeId,
        department: req.department,
        designation: req.designation,
        holdBy: req.holdBy,
        holdAt: req.holdAt,
        holdRemarks: req.holdRemarks,
        currentStage: req.currentStage,
        submittedAt: req.submittedAt,
        requesterName: req.requesterName,
        // Add asset details
        assetRequest: req.assetRequest,
        justification: req.justification,
      })),
    });
  } catch (err) {
    console.error("Error fetching held requests:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ===================================================
// ✅ VIEW HELD REQUESTS BY DEPARTMENT (For Department Heads)
// ===================================================
app.get(
  "/api/requests/onhold/department",
  authenticateToken,
  async (req, res) => {
    try {
      const userRoles = normalizeRoles(req.user?.userRoles);
      const empId = req.user.employeeId;

      // Check if user is a Department Head
      const isDeptHead = userRoles.some((r) => typeof r === "string" && r.endsWith("Head"));
      if (!isDeptHead) {
        return res
          .status(403)
          .json({
            error: "Only Department Heads can view department held requests",
          });
      }

      // Find user's department
      const staff = await Staff.findOne({ employeeId: empId });
      if (!staff || !staff.departments || staff.departments.length === 0) {
        return res.status(400).json({ error: "User department not found" });
      }

      const userDepartments = Array.isArray(staff.departments)
        ? staff.departments
        : [staff.departments];

      // Fetch held requests for user's department
      const [hrRequests, assetRequests] = await Promise.all([
        Request.find({
          status: "onhold",
          department: { $in: userDepartments },
        }).sort({ holdAt: -1 }),

        AssetRequest.find({
          status: "onhold",
          department: { $in: userDepartments },
        }).sort({ holdAt: -1 }),
      ]);

      res.json({
        hrRequests,
        assetRequests,
      });
    } catch (err) {
      console.error("Error fetching department held requests:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// ===================================================
// ✅ VIEW MY HELD REQUESTS (Requests I put on hold)
// ===================================================
app.get("/api/requests/onhold/my", authenticateToken, async (req, res) => {
  try {
    const empId = req.user.employeeId;

    const [hrRequests, assetRequests] = await Promise.all([
      Request.find({
        status: "onhold",
        holdBy: empId,
      }).sort({ holdAt: -1 }),

      AssetRequest.find({
        status: "onhold",
        holdBy: empId,
      }).sort({ holdAt: -1 }),
    ]);

    res.json({
      hrRequests: hrRequests.map((req) => ({
        ...req.toObject(),
        type: "Annexure-1",
        daysOnHold: Math.floor(
          (new Date() - new Date(req.holdAt)) / (1000 * 60 * 60 * 24)
        ),
      })),
      assetRequests: assetRequests.map((req) => ({
        ...req.toObject(),
        type: "Annexure-2",
        daysOnHold: Math.floor(
          (new Date() - new Date(req.holdAt)) / (1000 * 60 * 60 * 24)
        ),
      })),
    });
  } catch (err) {
    console.error("Error fetching my held requests:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ===================================================
// ✅ VIEW RESUME HISTORY (For any request)
// ===================================================
app.get(
  "/api/requests/:id/hold-history",
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;
      const isAssetRequest = req.query.type === "asset";

      let request;
      if (isAssetRequest) {
        request = await AssetRequest.findById(id);
      } else {
        request = await Request.findById(id);
      }

      if (!request) {
        return res.status(404).json({ error: "Request not found" });
      }

      // Extract hold/resume history from approvalHistory
      const holdHistory = request.approvalHistory
        .filter((log) => log.action === "Hold" || log.action === "Resumed")
        .map((log) => ({
          action: log.action,
          remarks: log.remarks,
          date: log.date || log.timestamp,
          approverName: log.approverName,
          approverRole: log.approverRole,
        }));

      res.json({
        currentStatus: request.status,
        holdHistory,
        currentHoldInfo:
          request.status === "onhold"
            ? {
              holdBy: request.holdBy,
              holdAt: request.holdAt,
              holdRemarks: request.holdRemarks,
            }
            : null,
      });
    } catch (err) {
      console.error("Error fetching hold history:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// ===================================================
// ✅ GET HELD REQUEST STATISTICS
// ===================================================
app.get("/api/requests/onhold/stats", authenticateToken, async (req, res) => {
  try {
    const userRoles = normalizeRoles(req.user?.userRoles);
    const isITHead = userRoles.includes("IT & SAP Head");
    const isAdmin =
      userRoles.includes("Admin") || userRoles.includes("IT Admin");

    if (!isITHead && !isAdmin) {
      return res.status(403).json({ error: "Access denied" });
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    // Get hold statistics
    const [hrHoldStats, assetHoldStats] = await Promise.all([
      Request.aggregate([
        { $match: { status: "onhold" } },
        {
          $group: {
            _id: "$holdReason",
            count: { $sum: 1 },
            avgDays: {
              $avg: {
                $divide: [
                  { $subtract: [new Date(), "$holdAt"] },
                  1000 * 60 * 60 * 24,
                ],
              },
            },
          },
        },
        { $sort: { count: -1 } },
      ]),

      AssetRequest.aggregate([
        { $match: { status: "onhold" } },
        {
          $group: {
            _id: "$holdReason",
            count: { $sum: 1 },
            avgDays: {
              $avg: {
                $divide: [
                  { $subtract: [new Date(), "$holdAt"] },
                  1000 * 60 * 60 * 24,
                ],
              },
            },
          },
        },
        { $sort: { count: -1 } },
      ]),
    ]);

    // Get hold trends (last 30 days)
    const holdTrends = await Request.aggregate([
      {
        $match: {
          holdAt: { $gte: thirtyDaysAgo },
        },
      },
      {
        $group: {
          _id: {
            $dateToString: { format: "%Y-%m-%d", date: "$holdAt" },
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    res.json({
      hrHoldStats,
      assetHoldStats,
      holdTrends,
      summary: {
        totalHeldHR: hrHoldStats.reduce((sum, stat) => sum + stat.count, 0),
        totalHeldAsset: assetHoldStats.reduce(
          (sum, stat) => sum + stat.count,
          0
        ),
        totalHeld:
          hrHoldStats.reduce((sum, stat) => sum + stat.count, 0) +
          assetHoldStats.reduce((sum, stat) => sum + stat.count, 0),
      },
    });
  } catch (err) {
    console.error("Error fetching hold statistics:", err);
    res.status(500).json({ error: "Server error" });
  }
});
// ================================
// ✅ Fetch all requests approved by login user
// ================================
app.get("/api/my-approved-requests", authenticateToken, async (req, res) => {
  try {
    const empId = String(req.user.employeeId);

    // 1️⃣ Find all audit logs where this user approved a request
    const approvedLogs = await AuditLog.find({
      approverEmployeeId: empId,
      action: "Approved",
    }).populate("requestId"); // Annexure-1 requests

    // Filter out nulls and extract the populated requests
    const annexure1 = approvedLogs
      .filter((log) => log.requestId)
      .map((log) => ({
        type: "Annexure-1",
        employeeName: log.requestId.employeeName,
        department: log.requestId.department,
        designation: log.requestId.designation,
        stage: log.stage || "N/A",
        action: log.action,
        remarks: log.remarks || "—",
        currentStatus: log.requestId.status,
        actedOn: log.createdAt,
        logId: log._id,
        approvedAt: log.createdAt,
        ...log.requestId.toObject(),
      }));

    // 2️⃣ Fetch Annexure-2 (AssetRequest) approvals if you have a similar AuditLog or approvalHistory
    const assetRequests = await AssetRequest.find({
      "approvalHistory.approverEmployeeId": empId,
      "approvalHistory.action": "Approved",
    });

    const annexure2 = assetRequests.map((r) => ({
      type: "Annexure-2",
      ...r.toObject(),
    }));

    // 3️⃣ Combine both
    const all = [...annexure1, ...annexure2].sort(
      (a, b) =>
        new Date(b.approvedAt || b.updatedAt) -
        new Date(a.approvedAt || a.updatedAt)
    );

    res.json(all);
  } catch (err) {
    console.error("Error fetching approved requests:", err);
    res.status(500).json({ error: "Failed to fetch approved requests" });
  }
});

// ===================================================
// ✅ RESUME REQUEST (IT & SAP Head Only) - ANNEXURE-1
// ===================================================
app.patch("/api/requests/:id/resume", authenticateToken, async (req, res) => {
  try {
    const empId = req.user.employeeId;
    const userRoles = normalizeRoles(req.user?.userRoles);

    // Only IT & SAP Head can resume requests
    const isITHead = userRoles.includes("IT & SAP Head");
    const isAdmin =
      userRoles.includes("Admin") || userRoles.includes("IT Admin");

    if (!isITHead && !isAdmin) {
      return res
        .status(403)
        .json({ error: "Only IT & SAP Head can resume held requests" });
    }

    const request = await Request.findById(req.params.id);
    if (!request) return res.status(404).json({ error: "Request not found" });

    if (request.status !== "onhold") {
      return res.status(400).json({ error: "Request is not on hold" });
    }

    // Get approver details
    const approver = await Staff.findOne({ employeeId: empId });
    const approverName = approver
      ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
      : req.user.username || "User";

    // Resume the request - status goes back to pending
    request.status = "pending";
    request.currentStage = "IT & SAP Head"; // Stays at IT stage

    // Clear hold fields
    request.holdBy = null;
    request.holdAt = null;
    request.holdRemarks = null;

    // Log in approval history
    request.approvalHistory.push({
      stage: "IT & SAP Head",
      approverEmployeeId: empId,
      approverName,
      approverRole: userRoles.join(", "),
      action: "Resumed",
      remarks: "Request resumed from hold - back to pending status",
      timestamp: new Date(),
    });

    await request.save();

    // Log audit
    await logAudit(
      request._id,
      "Resumed",
      "IT & SAP Head",
      empId,
      userRoles.join(", "),
      "Request resumed from hold",
      approverName
    );

    // Send resume notification email
    await sendResumeNotificationEmail(request, approverName, "IT & SAP Head");

    res.json({
      message: "Request resumed successfully",
      request,
    });
  } catch (err) {
    console.error("Error resuming request:", err);
    res.status(500).json({ error: "Server error" });
  }
});

// ===================================================
// ✅ RESUME ASSET REQUEST (IT & SAP Head Only) - ANNEXURE-2
// ===================================================
app.patch(
  "/api/asset-request/:id/resume",
  authenticateToken,
  async (req, res) => {
    try {
      const empId = req.user.employeeId;
      const userRoles = normalizeRoles(req.user?.userRoles);

      const isITHead = userRoles.includes("IT & SAP Head");
      const isAdmin =
        userRoles.includes("Admin") || userRoles.includes("IT Admin");

      if (!isITHead && !isAdmin) {
        return res
          .status(403)
          .json({ error: "Only IT & SAP Head can resume held asset requests" });
      }

      const request = await AssetRequest.findById(req.params.id);
      if (!request)
        return res.status(404).json({ error: "Asset request not found" });

      if (request.status !== "onhold") {
        return res.status(400).json({ error: "Asset request is not on hold" });
      }

      // Get approver details
      const approver = await Staff.findOne({ employeeId: empId });
      const approverName = approver
        ? `${approver.firstName} ${approver.secondName || ""} ${approver.lastName}`.trim()
        : req.user.username || "User";

      // Resume the request
      request.status = "pending";
      request.currentStage = "IT & SAP Head"; // Stays at IT stage

      // Clear hold fields
      request.holdBy = null;
      request.holdAt = null;
      request.holdRemarks = null;

      // Log in approval history
      request.approvalHistory.push({
        stage: "IT & SAP Head",
        approverEmployeeId: empId,
        approverName,
        approverRole: userRoles.join(", "),
        action: "Resumed",
        remarks: "Asset request resumed from hold - back to pending status",
        date: new Date(),
      });

      await request.save();

      // Log audit
      await logAudit(
        request._id,
        "Resumed",
        "IT & SAP Head",
        empId,
        userRoles.join(", "),
        "Asset request resumed from hold",
        approverName
      );

      // Send resume notification email
      await sendAssetResumeNotificationEmail(
        request,
        approverName,
        "IT & SAP Head"
      );

      res.json({
        message: "Asset request resumed successfully",
        request,
      });
    } catch (err) {
      console.error("Error resuming asset request:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// Email function for resuming HR requests
async function sendResumeNotificationEmail(request, approverName, role) {
  try {
    const url = `${process.env.APP_BASE_URL}/login2`;

    // CC list
    const ccList = [];
    if (
      request.requesterEmail &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.requesterEmail)
    ) {
      ccList.push(request.requesterEmail.trim());
    }

    const html = `
    <!DOCTYPE html>
    <html>
    <body style="font-family: Arial, sans-serif; background:#f9f9f9; padding:20px;">
      <div style="max-width:650px; margin:auto; background:#fff; border-radius:12px; padding:20px; box-shadow:0 4px 10px rgba(0,0,0,0.1);">
        
        <h2 style="color:#27ae60;">▶️ Request Resumed</h2>
        
        <div style="background:#d4edda; border:1px solid #c3e6cb; border-radius:8px; padding:15px; margin:15px 0;">
          <h3 style="color:#155724; margin:0;">Request is now back in progress</h3>
          <p style="color:#155724; margin:5px 0 0;">Status changed to: <b>Pending</b></p>
        </div>
        
        <h3>Employee Details</h3>
        <ul>
          <li><b>Name:</b> ${request.firstName} ${request.lastName}</li>
          <li><b>Employee ID:</b> ${request.employeeId}</li>
          <li><b>Department:</b> ${request.department}</li>
          <li><b>Designation:</b> ${request.designation || "-"}</li>
        </ul>
        
        <h3>Resume Information</h3>
        <ul>
          <li><b>Resumed By:</b> ${approverName} (${role})</li>
          <li><b>Current Stage:</b> IT & SAP Head</li>
          <li><b>Date:</b> ${new Date().toLocaleString()}</li>
        </ul>
        
        <div style="background: #d4edda; border: 1px solid #c3e6cb; border-radius: 12px; padding: 20px; margin: 20px 0;">
          <h3 style="color: #155724; margin-top: 0;">✅ Request Back in Progress</h3>
          <p>The request has been resumed and is now back in the approval workflow.</p>
          <a href="${url}" style="display:inline-block; background:#27ae60; color:#fff; text-decoration:none; padding:12px 20px; border-radius:8px; font-weight:bold;">
            🔗 View Request
          </a>
        </div>
        
        <!-- Footer -->
        <div style="background: #f8fafd; font-size: 0.9rem; padding: 18px 24px; border-top: 1px solid #e0e7ff;">
          <table style="width:100%; font-family: Arial, sans-serif; font-size: 0.9rem; color:#333;">
            <tr>
              <td style="width:50%; vertical-align: top;">
                <p style="margin:0; font-weight:bold; font-size:1.5rem;">IT Team</p>
                <p style="margin:0; color:#555;">Ext:- 251/2510</p>
                <p style="margin:4px 0;">
                  <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#667eea; text-decoration:none;">helpdesk.it@apotheconpharma.com</a>
                </p>
              </td>
              <td style="width:50%; text-align:right; vertical-align: top;">
                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:60px;">
                <p style="margin:4px 0; font-weight:bold; color:#0073aa; font-size:1.2rem;">Apothecon Pharmaceuticals Pvt. Ltd.</p>
                <p style="margin:0; color:#555;">Padra-Jambusar Highway,<br>Village Dabhasa, Tal. Padra<br>Vadodara, Gujarat 391440</p>
              </td>
            </tr>
          </table>
        </div>
        
      </div>
    </body>
    </html>
    `;

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: request.hodEmail,
      cc: ccList,
      subject: `▶️ Request Resumed: ${request.firstName} ${request.lastName} - ${request.employeeId}`,
      html,
    };

    if (request.emailThreadId) {
      mailOptions.inReplyTo = request.emailThreadId;
      mailOptions.references = [request.emailThreadId];
    }

    await transporter.sendMail(mailOptions);
    console.log(`Resume notification email sent for request ${request._id}`);
  } catch (err) {
    console.error("Error sending resume email:", err);
  }
}

// Email function for resuming Asset requests
async function sendAssetResumeNotificationEmail(request, approverName, role) {
  try {
    const url = `${process.env.APP_BASE_URL}/login2`;

    // CC list
    const ccList = [];
    if (
      request.requesterEmail &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(request.requesterEmail)
    ) {
      ccList.push(request.requesterEmail.trim());
    }

    // Get asset list
    const assetList = [];
    if (request.assetRequest) {
      if (request.assetRequest.laptop) assetList.push("💻 Laptop");
      if (request.assetRequest.desktop) assetList.push("🖥 Desktop");
      if (request.assetRequest.printer) assetList.push("🖨 Printer");
      if (request.assetRequest.monitor) assetList.push("🖥 Monitor");
      if (request.assetRequest.storage) assetList.push("💾 Storage");
      if (request.assetRequest.other)
        assetList.push(`📦 Other: ${request.assetRequest.otherText || ""}`);
    }

    const html = `
    <!DOCTYPE html>
    <html>
    <body style="font-family: Arial, sans-serif; background:#f9f9f9; padding:20px;">
      <div style="max-width:650px; margin:auto; background:#fff; border-radius:12px; padding:20px; box-shadow:0 4px 10px rgba(0,0,0,0.1);">
        
        <h2 style="color:#27ae60;">▶️ Asset Request Resumed</h2>
        
        <div style="background:#d4edda; border:1px solid #c3e6cb; border-radius:8px; padding:15px; margin:15px 0;">
          <h3 style="color:#155724; margin:0;">Asset request is now back in progress</h3>
          <p style="color:#155724; margin:5px 0 0;">Status changed to: <b>Pending</b></p>
        </div>
        
        <h3>Employee Details</h3>
        <ul>
          <li><b>Name:</b> ${request.firstName} ${request.lastName}</li>
          <li><b>Employee ID:</b> ${request.employeeId}</li>
          <li><b>Department:</b> ${request.department}</li>
          <li><b>Designation:</b> ${request.designation || "-"}</li>
          <li><b>Requested Assets:</b> ${assetList.length > 0 ? assetList.join(", ") : "None specified"}</li>
        </ul>
        
        <h3>Resume Information</h3>
        <ul>
          <li><b>Resumed By:</b> ${approverName} (${role})</li>
          <li><b>Current Stage:</b> IT & SAP Head</li>
          <li><b>Date:</b> ${new Date().toLocaleString()}</li>
        </ul>
        
        <div style="background: #d4edda; border: 1px solid #c3e6cb; border-radius: 12px; padding: 20px; margin: 20px 0;">
          <h3 style="color: #155724; margin-top: 0;">✅ Asset Request Back in Progress</h3>
          <p>The asset request has been resumed and is now back in the approval workflow.</p>
          <a href="${url}" style="display:inline-block; background:#27ae60; color:#fff; text-decoration:none; padding:12px 20px; border-radius:8px; font-weight:bold;">
            🔗 View Asset Request
          </a>
        </div>
        
        <!-- Footer -->
        <div style="background: #f8fafd; font-size: 0.9rem; padding: 18px 24px; border-top: 1px solid #e0e7ff;">
          <table style="width:100%; font-family: Arial, sans-serif; font-size: 0.9rem; color:#333;">
            <tr>
              <td style="width:50%; vertical-align: top;">
                <p style="margin:0; font-weight:bold; font-size:1.5rem;">IT Team</p>
                <p style="margin:0; color:#555;">Ext:- 251/2510</p>
                <p style="margin:4px 0;">
                  <a href="mailto:helpdesk.it@apotheconpharma.com" style="color:#667eea; text-decoration:none;">helpdesk.it@apotheconpharma.com</a>
                </p>
              </td>
              <td style="width:50%; text-align:right; vertical-align: top;">
                <img src="https://192.168.0.150:5050/backend/logo/newwlogo.jpg" alt="Apothecon Logo" style="height:60px;">
                <p style="margin:0; font-weight:bold; color:#0073aa; font-size:1.2rem;">Apothecon Pharmaceuticals Pvt. Ltd.</p>
                <p style="margin:0; color:#555;">Padra-Jambusar Highway,<br>Village Dabhasa, Tal. Padra<br>Vadodara, Gujarat 391440</p>
              </td>
            </tr>
          </table>
        </div>
        
      </div>
    </body>
    </html>
    `;

    const mailOptions = {
      from: process.env.EMAIL_USER,
      to: request.hodEmail,
      cc: ccList,
      subject: `▶️ Asset Request Resumed: ${request.firstName} ${request.lastName} - ${request.employeeId}`,
      html,
    };

    if (request.emailThreadId) {
      mailOptions.inReplyTo = request.emailThreadId;
      mailOptions.references = [request.emailThreadId];
    }

    await transporter.sendMail(mailOptions);
    console.log(
      `Asset resume notification email sent for request ${request._id}`
    );
  } catch (err) {
    console.error("Error sending asset resume email:", err);
  }
}

app.get("/api/head/my-acted-requests", authenticateToken, async (req, res) => {
  try {
    const empId = String(req.user.employeeId);
    const logs = await AuditLog.find({ approverEmployeeId: empId })
      .populate("requestId")
      .sort({ createdAt: -1 });

    // Filter to only acted requests
    const actedRequests = logs
      .filter((log) => log.requestId)
      .map((log) => ({
        employeeName: log.requestId.employeeName,
        department: log.requestId.department,
        designation: log.requestId.designation,
        stage: log.stage || "N/A",
        action: log.action,
        remarks: log.remarks || "—",
        currentStatus: log.requestId.status,
        actedOn: log.createdAt,
      }));

    // ✅ Always respond with JSON (even if empty)
    return res.status(200).json(actedRequests);
  } catch (err) {
    console.error("Error fetching acted requests:", err);
    return res.status(500).json({ message: "Error fetching acted requests" });
  }
});
// ================================
// ✅ Fetch all requests approved by login user (FULL DETAILS)
// ================================
app.get("/api/my-approved-requests", authenticateToken, async (req, res) => {
  try {
    const empId = String(req.user.employeeId);

    // 1️⃣ Annexure-1 approvals from AuditLog
    const approvedLogs = await AuditLog.find({
      approverEmployeeId: empId,
      action: "Approved",
    })
      .populate({
        path: "requestId",
        model: "AccessRequest", // or your actual Mongoose model name
        populate: {
          path: "requesterId", // if you store who raised the request
          select: "firstName lastName employeeId department designation",
        },
      })
      .sort({ createdAt: -1 });

    const annexure1 = approvedLogs
      .filter((log) => log.requestId)
      .map((log) => {
        const r = log.requestId;
        return {
          _id: r._id,
          type: "Annexure-1",
          approvedAt: log.createdAt,
          status: r.status || "Approved",
          submittedAt: r.createdAt,
          firstName: r.firstName || r.requesterId?.firstName || "",
          lastName: r.lastName || r.requesterId?.lastName || "",
          employeeId: r.employeeId || r.requesterId?.employeeId || "",
          department: r.department || r.requesterId?.department || "",
          designation: r.designation || r.requesterId?.designation || "",
          requesterEmpId: r.requesterEmployeeId || "",
          requesterName: `${r.requesterName || ""}`.trim(),
          windowId: r.windowId,
          internetId: r.internetId,
          emailId: r.emailId,
          internalAccess: r.internalAccess,
          otherDomainAccess: r.otherDomainAccess,
          folders: r.folders || [],
          assignedWindowsId: r.assignedWindowsId || "",
          assignedEmailId: r.assignedEmailId || "",
          assignedInternetId: r.assignedInternetId || "",
        };
      });

    // 2️⃣ Annexure-2 (Asset requests)
    const assetRequests = await AssetRequest.find({
      "approvalHistory.approverEmployeeId": empId,
      "approvalHistory.action": "Approved",
    });

    const annexure2 = assetRequests.map((r) => ({
      _id: r._id,
      type: "Annexure-2",
      approvedAt:
        r.approvalHistory.find((h) => h.approverEmployeeId === empId)?.date ||
        r.updatedAt,
      status: r.status || "Approved",
      submittedAt: r.createdAt,
      firstName: r.firstName || "",
      lastName: r.lastName || "",
      employeeId: r.employeeId || "",
      department: r.department || "",
      designation: r.designation || "",
      requesterName: r.requesterName || "",
    }));

    // 3️⃣ Combine & sort
    const all = [...annexure1, ...annexure2].sort(
      (a, b) => new Date(b.approvedAt) - new Date(a.approvedAt)
    );

    if (!all.length) return res.status(204).send(); // No Content
    res.json(all);
  } catch (err) {
    console.error("Error fetching approved requests:", err);
    res.status(500).json({ error: "Failed to fetch approved requests" });
  }
});

///////////////////////////////////////////////////////////////////////////////
// /api/requests/analytics/summary
///////////////////////////////////////////////////////////////////////////////
app.get(
  "/api/requests/analytics/summary",
  authenticateToken,
  async (req, res) => {
    try {
      const hrCount = await Request.countDocuments();
      const assetCount = await AssetRequest.countDocuments();
      const mobileEmailCount = await Request.countDocuments({ mobileEmailAccess: true });

      res.json({
        totalRequests: hrCount + assetCount,
        hrRequests: hrCount,
        assetRequests: assetCount,
        mobileEmailRequests: mobileEmailCount,
      });
    } catch (err) {
      console.error("Analytics summary error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

///////////////////////////////////////////////////////////////////////////////
// /api/requests/analytics/filter
// Supports: type=hr|asset|all, status, role (currentStage), department, employeeId,
// accessType (for HR), asset (for AssetRequest), q (full-text / fuzzy across fields)
///////////////////////////////////////////////////////////////////////////////
app.get(
  "/api/requests/analytics/filter",
  authenticateToken,
  async (req, res) => {
    try {
      let { type, status, role, department, employeeId, accessType, asset, q } =
        req.query;

      // Normalize type
      type = type ? type.toLowerCase() : "all";

      // Build Mongo query object for the matched fields
      const buildQuery = (isAsset = false) => {
        const query = {};

        if (status) query.status = new RegExp(`^${status}$`, "i"); // exact but case-insensitive
        if (role) query.currentStage = new RegExp(`^${role}$`, "i");
        if (department) query.department = new RegExp(`^${department}$`, "i");
        if (employeeId) query.employeeId = new RegExp(`^${employeeId}$`, "i");

        if (accessType && !isAsset) {
          // accessType is a flag like 'internal', 'otherDomain', or a specific boolean field name
          // map friendly names to fields
          const map = {
            windows: "assignedWindowsId",
            email: "assignedEmailId",
            internet: "assignedInternetId",
            internal: "internalAccess",
            otherdomain: "otherDomainAccess",
            mobile: "mobileEmailAccess",
          };
          const field = map[accessType.toLowerCase()] || accessType;
          // treat boolean flags vs existence fields
          if (field === "internalAccess" || field === "otherDomainAccess" || field === "mobileEmailAccess")
            query[field] = true;
          else query[field] = { $exists: true, $ne: "" };
        }

        if (asset && isAsset) {
          const assetKey = `assetRequest.${asset.toLowerCase()}`;
          query[assetKey] = true;
        }

        // Full-text / fuzzy search across main fields (if q provided)
        if (q) {
          const re = new RegExp(q.trim(), "i");
          // search across common user fields
          query.$or = [
            { firstName: re },
            { lastName: re },
            { employeeId: re },
            { department: re },
            { designation: re },
            { requesterName: re },
            { requesterEmpId: re },
          ];
        }

        return query;
      };

      let results = [];
      if (type === "hr") {
        const qObj = buildQuery(false);
        results = await Request.find(qObj).lean();
      } else if (type === "asset") {
        const qObj = buildQuery(true);
        results = await AssetRequest.find(qObj).lean();
      } else {
        // all: query both collections with the same criteria transferred appropriately
        const hrQuery = buildQuery(false);
        const assetQuery = buildQuery(true);

        const [hrResults, assetResults] = await Promise.all([
          Request.find(hrQuery).lean(),
          AssetRequest.find(assetQuery).lean(),
        ]);

        results = [...hrResults, ...assetResults];
      }

      res.json({
        count: results.length,
        results,
      });
    } catch (err) {
      console.error("Analytics filter error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

///////////////////////////////////////////////////////////////////////////////
// /api/requests/analytics/assigned
// Returns grouped assigned counts for HR (access types) and Asset (asset types).
///////////////////////////////////////////////////////////////////////////////
app.get(
  "/api/requests/analytics/assigned",
  authenticateToken,
  async (req, res) => {
    try {
      // Annexure-1 assigned (access)
      const hrAssigned = await Request.aggregate([
        { $match: { status: { $regex: /^completed$/i } } },
        {
          $project: {
            items: [
              {
                k: "Windows Access",
                v: {
                  $cond: [{ $ifNull: ["$assignedWindowsId", false] }, 1, 0],
                },
              },
              {
                k: "Email ID",
                v: { $cond: [{ $ifNull: ["$assignedEmailId", false] }, 1, 0] },
              },
              {
                k: "Internet ID",
                v: {
                  $cond: [{ $ifNull: ["$assignedInternetId", false] }, 1, 0],
                },
              },
              { k: "Internal Domain", v: { $cond: ["$internalAccess", 1, 0] } },
              { k: "Other Domain", v: { $cond: ["$otherDomainAccess", 1, 0] } },
              { k: "Email on Mobile", v: { $cond: ["$mobileEmailAccess", 1, 0] } },
            ],
          },
        },
        { $unwind: "$items" },
        { $match: { "items.v": 1 } },
        { $group: { _id: "$items.k", count: { $sum: 1 } } },
      ]);

      // Annexure-2 assigned (assets)
      const assetAssigned = await AssetRequest.aggregate([
        { $match: { status: { $regex: /^completed$/i } } },
        {
          $project: {
            items: [
              { k: "Laptop", v: { $cond: ["$assetRequest.laptop", 1, 0] } },
              { k: "Desktop", v: { $cond: ["$assetRequest.desktop", 1, 0] } },
              { k: "Printer", v: { $cond: ["$assetRequest.printer", 1, 0] } },
              { k: "Monitor", v: { $cond: ["$assetRequest.monitor", 1, 0] } },
              { k: "Storage", v: { $cond: ["$assetRequest.storage", 1, 0] } },
              { k: "Other", v: { $cond: ["$assetRequest.other", 1, 0] } },
            ],
          },
        },
        { $unwind: "$items" },
        { $match: { "items.v": 1 } },
        { $group: { _id: "$items.k", count: { $sum: 1 } } },
      ]);

      // Internal domain by department (completed)
      const internalAssigned = await Request.aggregate([
        {
          $match: { internalAccess: true, status: { $regex: /^completed$/i } },
        },
        { $group: { _id: "$department", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]);

      // Other domain by department (completed)
      const otherAssigned = await Request.aggregate([
        {
          $match: {
            otherDomainAccess: true,
            status: { $regex: /^completed$/i },
          },
        },
        { $group: { _id: "$department", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]);

      res.json({ hrAssigned, assetAssigned, internalAssigned, otherAssigned });
    } catch (err) {
      console.error("Assigned stats error:", err);
      res.status(500).json({ error: "Failed to fetch assigned stats" });
    }
  }
);

///////////////////////////////////////////////////////////////////////////////
// Owners for Annexure-1 (access) - e.g. /api/requests/analytics/assigned/hr/:type
// type: windows | email | internet | internal | otherdomain
///////////////////////////////////////////////////////////////////////////////
app.get(
  "/api/requests/analytics/assigned/hr/:type",
  authenticateToken,
  async (req, res) => {
    try {
      const { type } = req.params;
      const t = (type || "").toLowerCase();

      const filter = { status: { $regex: /^completed$/i } };

      switch (t) {
        case "windows":
          filter.assignedWindowsId = { $exists: true, $ne: "" };
          break;
        case "email":
          filter.assignedEmailId = { $exists: true, $ne: "" };
          break;
        case "internet":
          filter.assignedInternetId = { $exists: true, $ne: "" };
          break;
        case "internal":
          filter.internalAccess = true;
          break;
        case "otherdomain":
          filter.otherDomainAccess = true;
          break;
        case "mobile":
          filter.mobileEmailAccess = true;
          break;
        default:
          return res.status(400).json({ error: "Invalid type" });
      }

      const owners = await Request.find(filter).select(
        "firstName lastName employeeId department designation assignedWindowsId assignedEmailId assignedInternetId internalAccess otherDomainAccess mobileEmailAccess"
      );

      res.json(owners);
    } catch (err) {
      console.error("HR owners fetch error:", err);
      res.status(500).json({ error: "Failed to fetch HR owners" });
    }
  }
);

// Owners for Annexure-2 (assets) - e.g. /api/requests/analytics/assigned/assets/:type
// type: laptop|desktop|printer|monitor|storage|other
///////////////////////////////////////////////////////////////////////////////
app.get(
  "/api/requests/analytics/assigned/assets/:type",
  authenticateToken,
  async (req, res) => {
    try {
      const { type } = req.params;
      const typeKey = (type || "").toLowerCase();

      if (!typeKey)
        return res.status(400).json({ error: "Invalid asset type" });

      const assetField = `assetRequest.${typeKey}`;
      const owners = await AssetRequest.find({
        status: { $regex: /^completed$/i },
        [assetField]: true,
      }).select(
        "firstName lastName employeeId department designation completionDetails assetRequest"
      );

      res.json(owners);
    } catch (err) {
      console.error("Asset owners fetch error:", err);
      res.status(500).json({ error: "Failed to fetch asset owners" });
    }
  }
);

///////////////////////////////////////////////////////////////////////////////
// /api/requests/access wrapper for frontend (Annexure-1)
// Query param: ?type=windows|email|internet|internal|otherdomain
// returns array of owners (completed) with assigned* fields
///////////////////////////////////////////////////////////////////////////////
app.get("/api/requests/access", async (req, res) => {
  try {
    let { type } = req.query;
    if (!type) return res.json([]);

    type = type.toLowerCase();
    const filter = { status: { $regex: /^completed$/i } };

    switch (type) {
      case "windows":
        filter.assignedWindowsId = { $exists: true, $ne: "" };
        break;
      case "email":
        filter.assignedEmailId = { $exists: true, $ne: "" };
        break;
      case "internet":
        filter.assignedInternetId = { $exists: true, $ne: "" };
        break;
      case "internal":
        filter.assignedInternalEmailId = { $exists: true, $ne: "" };
        break;
      case "otherdomain":
        filter.assignedOtherDomainId = { $exists: true, $ne: "" };
        break;
      case "mobileEmailAccess":
        filter.assignedmobileEmailAccess = { $exists: true, $ne: "" };
        break;
      default:
        return res.json([]);
    }

    const owners = await Request.find(filter).select(
      "firstName lastName employeeId department designation assignedWindowsId assignedEmailId assignedInternetId assignedInternalEmailId assignedOtherDomainId  "
    );

    res.json(Array.isArray(owners) ? owners : []);
  } catch (err) {
    console.error("Access owners fetch error:", err);
    res.status(500).json({ error: "Failed to fetch access owners" });
  }
});

// /api/requests/assets wrapper for frontend (Annexure-2)
// Query param: ?type=laptop|desktop|printer|monitor|storage|other
app.get("/api/requests/assets", async (req, res) => {
  try {
    const { type } = req.query;
    if (!type) return res.json([]);

    const typeKey = type.toLowerCase();
    const filter = { status: { $regex: /^completed$/i } };
    filter[`assetRequest.${typeKey}`] = true;

    const owners = await AssetRequest.find(filter).select(
      "firstName lastName employeeId department designation status assetRequest justification requestDate completionDetails"
    );

    res.json(Array.isArray(owners) ? owners : []);
  } catch (err) {
    console.error("Asset owners fetch error:", err);
    res.status(500).json({ error: "Failed to fetch asset owners" });
  }
});

// ========================================
// ✅ GET MOBILE EMAIL ACCESS LIST
// ========================================
app.get("/api/requests/mobile-email-access", async (req, res) => {
  try {
    const mobileEmailAccessRequests = await Request.find({
      status: ["completed", "pending"],
      mobileEmailAccess: true,
    }).select(
      "firstName secondName lastName employeeId department designation email assignedEmailId requestDate completedAt completedBy"
    );

    res.json({
      total: mobileEmailAccessRequests.length,
      data: mobileEmailAccessRequests,
    });
  } catch (err) {
    console.error("Mobile Email Access list fetch error:", err);
    res.status(500).json({ error: "Failed to fetch mobile email access list" });
  }
});

// /api/requests/analytics/trends (past 90 days)
app.get(
  "/api/requests/analytics/trends",
  authenticateToken,
  async (req, res) => {
    try {
      const last90days = new Date();
      last90days.setDate(last90days.getDate() - 90);

      const hrTrend = await Request.aggregate([
        { $match: { submittedAt: { $gte: last90days } } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$submittedAt" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]);

      const assetTrend = await AssetRequest.aggregate([
        { $match: { submittedAt: { $gte: last90days } } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$submittedAt" },
            },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]);

      res.json({ hrTrend, assetTrend });
    } catch (err) {
      console.error("Analytics trend error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// /api/requests/analytics/requesters (top 10)
app.get(
  "/api/requests/analytics/requesters",
  authenticateToken,
  async (req, res) => {
    try {
      const hrTop = await Request.aggregate([
        { $group: { _id: "$employeeId", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]);

      const assetTop = await AssetRequest.aggregate([
        { $group: { _id: "$employeeId", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]);

      res.json({ hrTop, assetTop });
    } catch (err) {
      console.error("Analytics requester error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// /api/requests/analytics/department (stats by department)
app.get(
  "/api/requests/analytics/department",
  authenticateToken,
  async (req, res) => {
    try {
      const hrStats = await Request.aggregate([
        { $group: { _id: "$department", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]);
      const assetStats = await AssetRequest.aggregate([
        { $group: { _id: "$department", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]);
      res.json({ hrStats, assetStats });
    } catch (err) {
      console.error("Analytics department error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// /api/requests/analytics/department/:deptId?annexure=1|2
app.get(
  "/api/requests/analytics/department/:deptId",
  authenticateToken,
  async (req, res) => {
    try {
      const { deptId } = req.params;
      const { annexure } = req.query;

      if (!annexure)
        return res.status(400).json({ error: "Annexure type is required" });

      if (annexure === "1") {
        const data = await Request.find({ department: deptId }).select(
          "firstName lastName employeeId department designation status assignedWindowsId assignedEmailId assignedInternetId justification requestDate"
        );
        return res.json(data);
      } else if (annexure === "2") {
        const data = await AssetRequest.find({ department: deptId }).select(
          "firstName lastName employeeId department designation status assetRequest justification requestDate completionDetails"
        );
        return res.json(data);
      } else {
        return res.status(400).json({ error: "Invalid annexure type" });
      }
    } catch (err) {
      console.error("Department request details error:", err);
      res.status(500).json({ error: "Server error" });
    }
  }
);

// /api/requests/analytics/hr/all
app.get(
  "/api/requests/analytics/hr/all",
  authenticateToken,
  async (req, res) => {
    try {
      const requests = await Request.find()
        .sort({ createdAt: -1 })
        .select(
          "firstName lastName employeeId department designation status assignedWindowsId assignedEmailId assignedInternetId justification requestDate"
        );
      res.json(requests);
    } catch (err) {
      console.error("Error fetching hr requests:", err);
      res.status(500).json({ error: "Failed to fetch Annexure-1 requests" });
    }
  }
);

// /api/requests/analytics/asset/all
app.get(
  "/api/requests/analytics/asset/all",
  authenticateToken,
  async (req, res) => {
    try {
      const requests = await AssetRequest.find()
        .sort({ createdAt: -1 })
        .select(
          "firstName lastName employeeId department designation status assetRequest justification requestDate completionDetails"
        );
      res.json(requests);
    } catch (err) {
      console.error("Error fetching asset requests:", err);
      res.status(500).json({ error: "Failed to fetch Annexure-2 requests" });
    }
  }
);

// /api/requests/analytics/all
app.get("/api/requests/analytics/all", authenticateToken, async (req, res) => {
  try {
    const hr = await Request.find()
      .sort({ createdAt: -1 })
      .select(
        "firstName lastName employeeId department designation status justification requestDate"
      );
    const asset = await AssetRequest.find()
      .sort({ createdAt: -1 })
      .select(
        "firstName lastName employeeId department designation status assetRequest justification requestDate"
      );
    res.json({ hr, asset });
  } catch (err) {
    console.error("Error fetching all requests:", err);
    res.status(500).json({ error: "Failed to fetch all requests" });
  }
});

///////////////////////////////////////////////////////////////////////////////
// NEW API: Get all requests approved by a specific employee (Annexure-1 + Annexure-2)
///////////////////////////////////////////////////////////////////////////////
app.get("/api/requests/analytics/approver/:employeeId", async (req, res) => {
  try {
    const approverId = String(req.params.employeeId);

    if (!approverId) {
      return res.status(400).json({ error: "Employee ID is required" });
    }

    // ============================================================
    // 1️⃣ ANNEXURE-1 → AuditLog (Access Requests)
    // ============================================================
    const auditLogs = await AuditLog.find({
      approverEmployeeId: approverId,
      action: "Approved",
    })
      .populate({
        path: "requestId",
        model: "Request",
        select: `
          firstName lastName employeeId department designation
          requesterEmpId requesterName requesterEmail
          windowId internetId emailId internalAccess otherDomainAccess
          folders assignedWindowsId assignedEmailId assignedInternetId
          status submittedAt createdAt
        `,
      })
      .sort({ createdAt: -1 });

    const annexure1 = auditLogs
      .filter((log) => log.requestId)
      .map((log) => {
        const r = log.requestId;

        return {
          _id: r._id.toString(),
          type: "Annexure-1",
          approvedAt: log.createdAt,
          status: r.status || "Approved",
          submittedAt: r.submittedAt || r.createdAt,

          firstName: r.firstName || "",
          lastName: r.lastName || "",
          employeeId: r.employeeId || "",

          requesterEmpId: r.requesterEmpId || "",
          requesterName: r.requesterName || "",
          requesterEmail: r.requesterEmail || "",

          department: r.department || "",
          designation: r.designation || "",

          windowId: r.windowId,
          internetId: r.internetId,
          emailId: r.emailId,
          internalAccess: r.internalAccess,
          otherDomainAccess: r.otherDomainAccess,
          folders: r.folders || [],

          assignedWindowsId: r.assignedWindowsId || "",
          assignedEmailId: r.assignedEmailId || "",
          assignedInternetId: r.assignedInternetId || "",
        };
      });

    // ============================================================
    // 2️⃣ ANNEXURE-2 → AssetRequest approvals
    // ============================================================
    const assetRequests = await AssetRequest.find({
      "approvalHistory.approverEmployeeId": approverId,
      "approvalHistory.action": "Approved",
    });

    const annexure2 = assetRequests.map((r) => {
      const myApprovalRecord = r.approvalHistory.find(
        (h) => h.approverEmployeeId === approverId && h.action === "Approved"
      );

      return {
        _id: r._id.toString(),
        type: "Annexure-2",
        approvedAt: myApprovalRecord?.date || r.updatedAt,
        status: r.status || "Approved",
        submittedAt: r.submittedAt || r.createdAt,

        firstName: r.firstName || "",
        lastName: r.lastName || "",
        employeeId: r.employeeId || "",
        requesterName: r.requesterName || "",
        department: r.department || "",
        designation: r.designation || "",
      };
    });

    // ============================================================
    // 3️⃣ MERGE + SORT + DEDUPLICATE
    // ============================================================
    const combined = [...annexure1, ...annexure2];

    const dedupedMap = new Map();
    combined.forEach((item) => {
      if (!dedupedMap.has(item._id)) {
        dedupedMap.set(item._id, item);
      } else {
        // Optional: track multiple approvals
        const existing = dedupedMap.get(item._id);
        existing.multipleApprovals = true;
      }
    });

    const all = Array.from(dedupedMap.values()).sort(
      (a, b) => new Date(b.approvedAt) - new Date(a.approvedAt)
    );

    res.json({
      approver: approverId,
      total: all.length,
      annexure1Count: annexure1.length,
      annexure2Count: annexure2.length,
      data: all,
    });
  } catch (err) {
    console.error("Approver fetch error:", err);
    res.status(500).json({ error: "Failed to fetch approver request history" });
  }
});

// Parse user agent string
function parseUserAgent(userAgent) {
  const ua = userAgent.toLowerCase();
  const browser = ua.includes("chrome")
    ? "Chrome"
    : ua.includes("firefox")
      ? "Firefox"
      : ua.includes("safari")
        ? "Safari"
        : ua.includes("edge")
          ? "Edge"
          : "Unknown";

  const os = ua.includes("windows")
    ? "Windows"
    : ua.includes("mac")
      ? "macOS"
      : ua.includes("linux")
        ? "Linux"
        : ua.includes("android")
          ? "Android"
          : ua.includes("ios")
            ? "iOS"
            : "Unknown";

  const isMobile =
    ua.includes("mobile") || ua.includes("android") || ua.includes("ios");

  return { browser, os, isMobile };
}
// Helper functions for timeline visualization
function getTimelineType(action) {
  const actionMap = {
    Submitted: "start",
    Approved: "success",
    Declined: "error",
    Completed: "success",
    Edited: "warning",
    Resubmitted: "warning",
    Modification: "info",
    "Stage Changed": "info",
    Forwarded: "forward",
    Returned: "backward",
  };
  return actionMap[action] || "default";
}

function getTimelineIcon(action) {
  const iconMap = {
    Submitted: "📤",
    Approved: "✅",
    Declined: "❌",
    Completed: "🏁",
    Edited: "✏️",
    Resubmitted: "🔄",
    Modification: "🔧",
    "Stage Changed": "🔄",
    Forwarded: "➡️",
    Returned: "⬅️",
  };
  return iconMap[action] || "📝";
}

function getTimelineColor(action) {
  const colorMap = {
    Submitted: "#667eea",
    Approved: "#38a169",
    Declined: "#e53e3e",
    Completed: "#3182ce",
    Edited: "#d69e2e",
    Resubmitted: "#ed8936",
    Modification: "#805ad5",
    "Stage Changed": "#4299e1",
  };
  return colorMap[action] || "#a0aec0";
}

function getStageDisplayName(stage) {
  const stageNames = {
    "HR & ADMIN Head": "HR & ADMIN Department Head",
    "IT & SAP Head": "IT & SAP Department Head",
    Management: "Management Approval",
    Admin: "System Administrator",
    "IT Admin": "IT Administrator",
  };
  return stageNames[stage] || stage;
}

function getAuditSummary(logs) {
  const summary = {
    totalActions: logs.length,
    approvals: logs.filter((l) => l.action === "Approved").length,
    declines: logs.filter((l) => l.action === "Declined").length,
    submissions: logs.filter((l) => l.action === "Submitted").length,
    modifications: logs.filter(
      (l) => l.action === "Edited" || l.action === "Modification"
    ).length,
    currentStage: logs.length > 0 ? logs[logs.length - 1].stage : "Not Started",
    totalDuration: logs.reduce((sum, log) => sum + (log.duration || 0), 0),
  };

  return summary;
}
// Helper functions for timeline
function getStageDisplayName(stage) {
  const stageNames = {
    Submitted: "Request Submitted",
    "HR & ADMIN Head": "HR & ADMIN Department Head",
    "IT & SAP Head": "IT & SAP Department Head",
    Management: "Management Approval",
    "IT Admin": "IT Administrator (Final)",
    Completed: "Request Completed",
  };

  // Handle department heads
  if (stage.endsWith("Head") && !stageNames[stage]) {
    return `${stage.replace(" Head", "")} Department Head`;
  }

  return stageNames[stage] || stage;
}

function getExpectedDuration(stage) {
  const durations = {
    "HR & ADMIN Head": "1-2 business days",
    "IT & SAP Head": "1-3 business days",
    Management: "2-5 business days",
    "IT Admin": "1 business day",
  };

  // Default for department heads
  if (stage.endsWith("Head") && !durations[stage]) {
    return "1-2 business days";
  }

  return durations[stage] || "1-3 business days";
}

function estimateCompletionTime(workflow, currentStageIndex) {
  if (currentStageIndex === -1) return "Not started";
  if (currentStageIndex >= workflow.length - 1) return "Completed";

  const remainingStages = workflow.length - currentStageIndex - 1;
  const avgDaysPerStage = 2; // Average 2 business days per stage

  const estimatedDays = remainingStages * avgDaysPerStage;
  const today = new Date();
  const completionDate = new Date(today);
  completionDate.setDate(today.getDate() + estimatedDays);

  // Skip weekends
  let businessDays = 0;
  let currentDate = new Date(today);
  while (businessDays < estimatedDays) {
    currentDate.setDate(currentDate.getDate() + 1);
    if (currentDate.getDay() !== 0 && currentDate.getDay() !== 6) {
      businessDays++;
    }
  }

  return completionDate.toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

// ================== CATEGORY SUMMARY ENDPOINTS ==================

// Summary endpoint for access request categories
app.get(
  "/api/requests/categories/access",
  authenticateToken,
  async (req, res) => {
    try {
      // Count by access type
      const counts = {
        windows: await Request.countDocuments({ windowId: true }),
        email: await Request.countDocuments({ emailId: true }),
        internet: await Request.countDocuments({ internetId: true }),
        internal: await Request.countDocuments({ internalAccess: true }),
        otherdomain: await Request.countDocuments({ otherDomainAccess: true }),
      };

      // Get status breakdown
      const statusBreakdown = await Request.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]);

      // Get department breakdown
      const departmentBreakdown = await Request.aggregate([
        {
          $group: {
            _id: "$department",
            count: { $sum: 1 },
          },
        },
      ]);

      res.json({
        success: true,
        counts,
        summary: {
          total: Object.values(counts).reduce((a, b) => a + b, 0),
          statusBreakdown: statusBreakdown.reduce((acc, curr) => {
            acc[curr._id || "unknown"] = curr.count;
            return acc;
          }, {}),
          departmentBreakdown: departmentBreakdown.reduce((acc, curr) => {
            acc[curr._id || "unknown"] = curr.count;
            return acc;
          }, {}),
          lastUpdated: new Date(),
        },
      });
    } catch (err) {
      console.error("Error fetching access categories:", err);
      res.status(500).json({ error: "Failed to fetch access categories" });
    }
  }
);

// Summary endpoint for asset request categories
app.get(
  "/api/requests/categories/asset",
  authenticateToken,
  async (req, res) => {
    try {
      // Count by asset type
      const counts = {
        laptop: await AssetRequest.countDocuments({
          "assetRequest.laptop": true,
        }),
        desktop: await AssetRequest.countDocuments({
          "assetRequest.desktop": true,
        }),
        printer: await AssetRequest.countDocuments({
          "assetRequest.printer": true,
        }),
        monitor: await AssetRequest.countDocuments({
          "assetRequest.monitor": true,
        }),
        storage: await AssetRequest.countDocuments({
          "assetRequest.storage": true,
        }),
        other: await AssetRequest.countDocuments({
          "assetRequest.other": true,
        }),
      };

      // Get status breakdown
      const statusBreakdown = await AssetRequest.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]);

      // Get department breakdown
      const departmentBreakdown = await AssetRequest.aggregate([
        {
          $group: {
            _id: "$department",
            count: { $sum: 1 },
          },
        },
      ]);

      res.json({
        success: true,
        counts,
        summary: {
          total: Object.values(counts).reduce((a, b) => a + b, 0),
          statusBreakdown: statusBreakdown.reduce((acc, curr) => {
            acc[curr._id || "unknown"] = curr.count;
            return acc;
          }, {}),
          departmentBreakdown: departmentBreakdown.reduce((acc, curr) => {
            acc[curr._id || "unknown"] = curr.count;
            return acc;
          }, {}),
          lastUpdated: new Date(),
        },
      });
    } catch (err) {
      console.error("Error fetching asset categories:", err);
      res.status(500).json({ error: "Failed to fetch asset categories" });
    }
  }
);

// ================== DETAILED LIST ENDPOINTS ==================

// Get detailed access requests by type
app.get("/api/requests/access", authenticateToken, async (req, res) => {
  try {
    const { type, status, department, page = 1, limit = 20 } = req.query;
    const query = {};

    // Build query based on type
    switch (type) {
      case "windows":
        query.windowId = true;
        break;
      case "email":
        query.emailId = true;
        break;
      case "internet":
        query.internetId = true;
        break;
      case "internal":
        query.internalAccess = true;
        break;
      case "otherdomain":
        query.otherDomainAccess = true;
        break;
    }

    // Additional filters
    if (status && status !== "all") {
      query.status = status;
    }

    if (department && department !== "all") {
      query.department = department;
    }

    // Calculate pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Get total count
    const total = await Request.countDocuments(query);

    // Get requests with pagination
    const requests = await Request.find(query)
      .select(
        "firstName lastName employeeId department designation status " +
        "windowId internetId emailId internalAccess otherDomainAccess " +
        "assignedWindowsId assignedEmailId assignedInternetId " +
        "justification folders requesterName requesterEmail " +
        "submittedAt completedAt remark"
      )
      .sort({ submittedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean();

    // Enhance with folder count
    const enhancedRequests = requests.map((req) => ({
      ...req,
      folderCount: req.folders ? req.folders.length : 0,
      hasFolderAccess: req.folders && req.folders.length > 0,
      accessTypes: {
        windows: req.windowId,
        email: req.emailId,
        internet: req.internetId,
        internal: req.internalAccess,
        otherdomain: req.otherDomainAccess,
      },
    }));

    res.json({
      success: true,
      data: enhancedRequests,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
      },
      filters: {
        type,
        status,
        department,
      },
    });
  } catch (err) {
    console.error("Error fetching access requests:", err);
    res.status(500).json({ error: "Failed to fetch access requests" });
  }
});

// Get detailed asset requests by type
app.get("/api/requests/assets", authenticateToken, async (req, res) => {
  try {
    const { type, status, department, page = 1, limit = 20 } = req.query;
    const query = {};

    // Build query based on asset type
    if (type && type !== "all") {
      switch (type) {
        case "laptop":
          query["assetRequest.laptop"] = true;
          break;
        case "desktop":
          query["assetRequest.desktop"] = true;
          break;
        case "printer":
          query["assetRequest.printer"] = true;
          break;
        case "monitor":
          query["assetRequest.monitor"] = true;
          break;
        case "storage":
          query["assetRequest.storage"] = true;
          break;
        case "other":
          query["assetRequest.other"] = true;
          break;
      }
    }

    // Additional filters
    if (status && status !== "all") {
      query.status = status;
    }

    if (department && department !== "all") {
      query.department = department;
    }

    // Calculate pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Get total count
    const total = await AssetRequest.countDocuments(query);

    // Get requests with pagination
    const requests = await AssetRequest.find(query)
      .select(
        "firstName lastName employeeId department designation status " +
        "assetRequest justification requesterName requesterEmail " +
        "completionDetails assignedAssetTag remark submittedAt completedAt"
      )
      .sort({ submittedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean();

    // Enhance with asset details
    const enhancedRequests = requests.map((req) => {
      const assetTypes = [];
      if (req.assetRequest) {
        if (req.assetRequest.laptop) assetTypes.push("Laptop");
        if (req.assetRequest.desktop) assetTypes.push("Desktop");
        if (req.assetRequest.printer) assetTypes.push("Printer");
        if (req.assetRequest.monitor) assetTypes.push("Monitor");
        if (req.assetRequest.storage) assetTypes.push("Storage");
        if (req.assetRequest.other)
          assetTypes.push(req.assetRequest.otherText || "Other");
      }

      return {
        ...req,
        assetTypes,
        assetCount: assetTypes.length,
        completionInfo: req.completionDetails
          ? {
            asset: req.completionDetails.asset,
            model: req.completionDetails.model,
            serialNumber: req.completionDetails.serialNumber,
          }
          : null,
      };
    });

    res.json({
      success: true,
      data: enhancedRequests,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum),
      },
      filters: {
        type,
        status,
        department,
      },
    });
  } catch (err) {
    console.error("Error fetching asset requests:", err);
    res.status(500).json({ error: "Failed to fetch asset requests" });
  }
});

// ================== ADVANCED ANALYTICS ENDPOINTS ==================

// Get dashboard statistics
app.get("/api/dashboard/stats", authenticateToken, async (req, res) => {
  try {
    // Access Request Stats
    const accessStats = await Request.aggregate([
      {
        $facet: {
          statusCounts: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          departmentStats: [
            { $group: { _id: "$department", count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 5 },
          ],
          monthlyTrend: [
            {
              $group: {
                _id: {
                  year: { $year: "$submittedAt" },
                  month: { $month: "$submittedAt" },
                },
                count: { $sum: 1 },
              },
            },
            { $sort: { "_id.year": 1, "_id.month": 1 } },
            { $limit: 6 },
          ],
          averageCompletionTime: [
            {
              $match: {
                completedAt: { $exists: true },
                submittedAt: { $exists: true },
              },
            },
            {
              $addFields: {
                durationDays: {
                  $divide: [
                    { $subtract: ["$completedAt", "$submittedAt"] },
                    1000 * 60 * 60 * 24,
                  ],
                },
              },
            },
            {
              $group: {
                _id: null,
                avgDays: { $avg: "$durationDays" },
                minDays: { $min: "$durationDays" },
                maxDays: { $max: "$durationDays" },
              },
            },
          ],
        },
      },
    ]);

    // Asset Request Stats
    const assetStats = await AssetRequest.aggregate([
      {
        $facet: {
          statusCounts: [{ $group: { _id: "$status", count: { $sum: 1 } } }],
          departmentStats: [
            { $group: { _id: "$department", count: { $sum: 1 } } },
            { $sort: { count: -1 } },
            { $limit: 5 },
          ],
          assetTypeStats: [
            {
              $project: {
                laptop: "$assetRequest.laptop",
                desktop: "$assetRequest.desktop",
                printer: "$assetRequest.printer",
                monitor: "$assetRequest.monitor",
                storage: "$assetRequest.storage",
                other: "$assetRequest.other",
              },
            },
            {
              $group: {
                _id: null,
                laptop: { $sum: { $cond: ["$laptop", 1, 0] } },
                desktop: { $sum: { $cond: ["$desktop", 1, 0] } },
                printer: { $sum: { $cond: ["$printer", 1, 0] } },
                monitor: { $sum: { $cond: ["$monitor", 1, 0] } },
                storage: { $sum: { $cond: ["$storage", 1, 0] } },
                other: { $sum: { $cond: ["$other", 1, 0] } },
              },
            },
          ],
        },
      },
    ]);

    // Recent Activity
    const recentAccess = await Request.find()
      .select(
        "firstName lastName employeeId department status currentStage submittedAt"
      )
      .sort({ submittedAt: -1 })
      .limit(5)
      .lean();

    const recentAssets = await AssetRequest.find()
      .select(
        "firstName lastName employeeId department status currentStage submittedAt"
      )
      .sort({ submittedAt: -1 })
      .limit(5)
      .lean();

    res.json({
      success: true,
      access: {
        total: await Request.countDocuments(),
        ...accessStats[0],
      },
      assets: {
        total: await AssetRequest.countDocuments(),
        ...assetStats[0],
      },
      recentActivity: {
        access: recentAccess,
        assets: recentAssets,
      },
      timestamp: new Date(),
    });
  } catch (err) {
    console.error("Error fetching dashboard stats:", err);
    res.status(500).json({ error: "Failed to fetch dashboard statistics" });
  }
});

// ================== HELPER FUNCTIONS ==================

// Helper function to get access type display name
function getAccessTypeDisplay(type) {
  const typeMap = {
    windows: "Windows ID",
    email: "Email ID",
    internet: "Internet ID",
    internal: "Internal Email",
    otherdomain: "Other Domain Email",
  };
  return typeMap[type] || type;
}

// Helper function to get asset type display name
function getAssetTypeDisplay(type) {
  const typeMap = {
    laptop: "Laptop",
    desktop: "Desktop",
    printer: "Printer",
    monitor: "Monitor",
    storage: "Storage",
    other: "Other",
  };
  return typeMap[type] || type;
}
// ================== ENHANCED TIMELINE VISUALIZATION ==================
app.get(
  "/api/requests/:requestId/timeline",

  async (req, res) => {
    try {
      const { requestId } = req.params;

      // Check which type of request
      let request = await Request.findById(requestId);
      let requestType = "Annexure-1";

      if (!request) {
        request = await AssetRequest.findById(requestId);
        if (request) requestType = "Annexure-2";
      }

      if (!request) {
        request = await SimplifiedITRequest.findById(requestId);
        if (request) requestType = "Annexure-3";
      }

      // Support requestNumber lookup for Annexure-3 (request ID might be requestNumber instead of Mongo _id)
      if (!request && typeof requestId === "string") {
        request = await SimplifiedITRequest.findOne({ requestNumber: requestId });
        if (request) requestType = "Annexure-3";
      }

      if (!request) {
        return res.status(404).json({ error: "Request not found" });
      }

      // Get audit logs
      const auditLogs = await AuditLog.find({ requestId })
        .sort({ createdAt: 1 })
        .lean();

      // Get approval history from request
      const approvalHistory = request.approvalHistory || [];

      // Get the complete approval flow
      const workflow = approvalFlowForDepartment(
        request.department,
        getApprovalFlowOptionsForRequest(request)
      );

      // Determine current stage index
      let currentStageIndex = -1;
      if (request.currentStage) {
        currentStageIndex = workflow.indexOf(request.currentStage);
      } else if (
        request.status === "completed" ||
        request.status === "approved"
      ) {
        currentStageIndex = workflow.length - 1; // Completed all stages
      }

      // Build workflow with status
      const workflowWithStatus = workflow.map((stage, index) => {
        const stageLogs = auditLogs.filter((log) => log.stage === stage);
        const approvedLog = stageLogs.find((log) => log.action === "Approved");
        const declinedLog = stageLogs.find((log) => log.action === "Declined");

        return {
          stage,
          displayName: getStageDisplayName(stage),
          sequence: index + 1,
          isCompleted: approvedLog !== undefined,
          isDeclined: declinedLog !== undefined,
          isCurrent: index === currentStageIndex,
          isPending:
            index === currentStageIndex && request.status === "pending",
          isUpcoming: index > currentStageIndex,
          completedAt: approvedLog?.createdAt,
          declinedAt: declinedLog?.createdAt,
          approver: approvedLog?.approverName || declinedLog?.approverName,
          duration: approvedLog?.duration,
        };
      });

      // Get current stage info
      let currentStageInfo = null;
      if (currentStageIndex >= 0 && currentStageIndex < workflow.length) {
        currentStageInfo = {
          name: workflow[currentStageIndex],
          displayName: getStageDisplayName(workflow[currentStageIndex]),
          sequence: currentStageIndex + 1,
          status: request.status,
          isFinalStage: currentStageIndex === workflow.length - 1,
        };
      }

      // Get next stage info
      let nextStageInfo = null;
      if (currentStageIndex >= 0 && currentStageIndex < workflow.length - 1) {
        const nextStage = workflow[currentStageIndex + 1];
        nextStageInfo = {
          name: nextStage,
          displayName: getStageDisplayName(nextStage),
          sequence: currentStageIndex + 2,
          expectedDuration: getExpectedDuration(nextStage),
        };

        // Find next approver
        const nextApprovers = await Staff.find({
          userRoles: { $in: [nextStage] },
          isActive: true,
        })
          .select("firstName lastName employeeId email departments")
          .lean();

        if (nextApprovers.length > 0) {
          nextStageInfo.approvers = nextApprovers.map((approver) => ({
            name: `${approver.firstName} ${approver.lastName}`,
            employeeId: approver.employeeId,
            email: approver.email,
            department: approver.departments?.[0] || "",
          }));
        }
      }

      // Calculate statistics
      const completedStages = workflowWithStatus.filter((s) => s.isCompleted);
      const totalDuration = completedStages.reduce(
        (sum, stage) => sum + (stage.duration || 0),
        0
      );
      const averageDuration =
        completedStages.length > 0
          ? Math.round(totalDuration / completedStages.length)
          : 0;

      // Build timeline events from audit logs
      const timelineEvents = auditLogs.map((log, index) => {
        return {
          id: log._id,
          type: getTimelineType(log.action),
          title: `${log.action} at ${getStageDisplayName(log.stage)}`,
          description: log.remarks || `${log.action} by ${log.approverName}`,
          icon: getTimelineIcon(log.action),
          color: getTimelineColor(log.action),
          timestamp: log.createdAt,
          stage: log.stage,
          stageDisplayName: getStageDisplayName(log.stage),
          user: {
            name: log.approverName,
            id: log.approverEmployeeId,
            role: Array.isArray(log.approverRole)
              ? log.approverRole.join(", ")
              : log.approverRole,
          },
          metadata: {
            duration: log.duration ? `${log.duration} minutes` : null,
            nextStage: log.nextStage,
            ipAddress: log.ipAddress,
            userAgent: log.userAgent ? parseUserAgent(log.userAgent) : null,
          },
          isCurrent: index === auditLogs.length - 1,
        };
      });

      // Add submission event if not already in audit logs
      if (!timelineEvents.some((event) => event.type === "start")) {
        timelineEvents.unshift({
          id: "submission",
          type: "start",
          title: "Request Submitted",
          description: `${requestType} request created by ${request.requesterName}`,
          icon: "📤",
          color: "#667eea",
          timestamp: request.submittedAt || request.createdAt,
          stage: "Submitted",
          stageDisplayName: "Submitted",
          user: {
            name: request.requesterName,
            id: request.requesterEmpId,
            role: "Requester",
          },
          metadata: {
            department: request.department,
            justification: request.justification?.substring(0, 100) + "...",
          },
        });
      }

      // Sort timeline by timestamp
      timelineEvents.sort(
        (a, b) => new Date(a.timestamp) - new Date(b.timestamp)
      );

      res.json({
        success: true,
        requestId,
        requestType,
        timeline: timelineEvents,
        workflow: workflowWithStatus,
        currentStage: currentStageInfo,
        nextStage: nextStageInfo,
        statistics: {
          totalStages: workflow.length,
          completedStages: completedStages.length,
          pendingStages: workflow.length - completedStages.length,
          totalDuration,
          averageDuration,
          currentStatus: request.status,
          submittedAt: request.submittedAt || request.createdAt,
          estimatedCompletion: estimateCompletionTime(
            workflowWithStatus,
            currentStageIndex
          ),
        },
        department: request.department,
        employeeInfo: {
          name: `${request.firstName} ${request.lastName}`,
          employeeId: request.employeeId,
          department: request.department,
          designation: request.designation,
        },
      });
    } catch (err) {
      console.error("Error fetching timeline:", err);
      res.status(500).json({ error: "Failed to fetch timeline" });
    }
  }
);

// Annexure 3 dedicated timeline endpoint
app.get("/api/annexure3/:requestId/timeline", async (req, res) => {
  try {
    const { requestId } = req.params;

    let request = await SimplifiedITRequest.findById(requestId);
    if (!request) {
      request = await SimplifiedITRequest.findOne({ requestNumber: requestId });
    }

    if (!request) {
      return res.status(404).json({ error: "Annexure-3 request not found" });
    }

    // Reuse existing timeline pipeline by redirecting to shared endpoint using _id
    return res.redirect(307, `/api/requests/${request._id}/timeline`);
  } catch (err) {
    console.error("Error fetching Annexure-3 timeline:", err);
    res.status(500).json({ error: "Failed to fetch Annexure-3 timeline" });
  }
});

// Annexure 3 dedicated status endpoint
app.get("/api/annexure3/:requestId/status", async (req, res) => {
  try {
    const { requestId } = req.params;

    let request = await SimplifiedITRequest.findById(requestId);
    if (!request) {
      request = await SimplifiedITRequest.findOne({ requestNumber: requestId });
    }

    if (!request) {
      return res.status(404).json({ error: "Annexure-3 request not found" });
    }

    // Annexure-3 audit uses requestNumber in ITRequestAudit
    return res.redirect(307, `/api/audit/${request.requestNumber}`);
  } catch (err) {
    console.error("Error fetching Annexure-3 status:", err);
    res.status(500).json({ error: "Failed to fetch Annexure-3 status" });
  }
});

// Get request count for specific access or asset type
app.get(
  "/api/requests/analytics/count/:category/:type",
  authenticateToken,
  async (req, res) => {
    try {
      const { category, type } = req.params;
      const { status, department, startDate, endDate } = req.query;

      let count = 0;

      if (category === "access") {
        const query = {};

        // Map type to field
        const typeMap = {
          windows: { windowId: true },
          email: { emailId: true },
          internet: { internetId: true },
          internal: { internalAccess: true },
          otherdomain: { otherDomainAccess: true },
        };

        if (typeMap[type]) {
          Object.assign(query, typeMap[type]);
        }

        // Add filters
        if (status && status !== "all") query.status = status;
        if (department && department !== "all") query.department = department;
        if (startDate || endDate) {
          query.submittedAt = {};
          if (startDate) query.submittedAt.$gte = new Date(startDate);
          if (endDate) query.submittedAt.$lte = new Date(endDate);
        }

        count = await Request.countDocuments(query);
      } else if (category === "asset") {
        const query = {};

        // Map type to field
        const typeField = `assetRequest.${type}`;
        query[typeField] = true;

        // Add filters
        if (status && status !== "all") query.status = status;
        if (department && department !== "all") query.department = department;
        if (startDate || endDate) {
          query.submittedAt = {};
          if (startDate) query.submittedAt.$gte = new Date(startDate);
          if (endDate) query.submittedAt.$lte = new Date(endDate);
        }

        count = await AssetRequest.countDocuments(query);
      }

      res.json({
        success: true,
        category,
        type,
        count,
        timestamp: new Date(),
      });
    } catch (err) {
      console.error("Count by type error:", err);
      res.status(500).json({ error: "Failed to fetch count" });
    }
  }
);

// Get trends for specific type over time
app.get(
  "/api/requests/analytics/trends/:category/:type",
  authenticateToken,
  async (req, res) => {
    try {
      const { category, type } = req.params;
      const { period = "90days" } = req.query; // 7days, 30days, 90days, 1year

      const daysMap = {
        "7days": 7,
        "30days": 30,
        "90days": 90,
        "1year": 365,
      };

      const days = daysMap[period] || 90;
      const startDate = new Date();
      startDate.setDate(startDate.getDate() - days);

      let pipeline = [];

      if (category === "access") {
        // Build match stage based on type
        const matchStage = {
          submittedAt: { $gte: startDate },
        };

        if (type !== "all") {
          const typeMap = {
            windows: "windowId",
            email: "emailId",
            internet: "internetId",
            internal: "internalAccess",
            otherdomain: "otherDomainAccess",
          };

          if (typeMap[type]) {
            matchStage[typeMap[type]] = true;
          }
        }

        pipeline = [
          { $match: matchStage },
          {
            $group: {
              _id: {
                $dateToString: { format: "%Y-%m-%d", date: "$submittedAt" },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ];

        const results = await Request.aggregate(pipeline);
        res.json({ success: true, category, type, period, trend: results });
      } else if (category === "asset") {
        const matchStage = {
          submittedAt: { $gte: startDate },
        };

        if (type !== "all") {
          const typeField = `assetRequest.${type}`;
          matchStage[typeField] = true;
        }

        pipeline = [
          { $match: matchStage },
          {
            $group: {
              _id: {
                $dateToString: { format: "%Y-%m-%d", date: "$submittedAt" },
              },
              count: { $sum: 1 },
            },
          },
          { $sort: { _id: 1 } },
        ];

        const results = await AssetRequest.aggregate(pipeline);
        res.json({ success: true, category, type, period, trend: results });
      }
    } catch (err) {
      console.error("Trend by type error:", err);
      res.status(500).json({ error: "Failed to fetch trend" });
    }
  }
);

// Get department distribution for specific type
app.get(
  "/api/requests/analytics/department/:category/:type",
  authenticateToken,
  async (req, res) => {
    try {
      const { category, type } = req.params;
      const { limit = 10 } = req.query;

      let pipeline = [];

      if (category === "access") {
        const matchStage = {};

        if (type !== "all") {
          const typeMap = {
            windows: "windowId",
            email: "emailId",
            internet: "internetId",
            internal: "internalAccess",
            otherdomain: "otherDomainAccess",
          };

          if (typeMap[type]) {
            matchStage[typeMap[type]] = true;
          }
        }

        pipeline = [
          { $match: matchStage },
          {
            $group: {
              _id: "$department",
              count: { $sum: 1 },
              employees: { $addToSet: "$employeeId" },
            },
          },
          {
            $project: {
              department: "$_id",
              count: 1,
              uniqueEmployees: { $size: "$employees" },
            },
          },
          { $sort: { count: -1 } },
          { $limit: parseInt(limit) },
        ];

        const results = await Request.aggregate(pipeline);
        res.json({ success: true, category, type, breakdown: results });
      } else if (category === "asset") {
        const matchStage = {};

        if (type !== "all") {
          const typeField = `assetRequest.${type}`;
          matchStage[typeField] = true;
        }

        pipeline = [
          { $match: matchStage },
          {
            $group: {
              _id: "$department",
              count: { $sum: 1 },
              employees: { $addToSet: "$employeeId" },
            },
          },
          {
            $project: {
              department: "$_id",
              count: 1,
              uniqueEmployees: { $size: "$employees" },
            },
          },
          { $sort: { count: -1 } },
          { $limit: parseInt(limit) },
        ];

        const results = await AssetRequest.aggregate(pipeline);
        res.json({ success: true, category, type, breakdown: results });
      }
    } catch (err) {
      console.error("Department breakdown error:", err);
      res.status(500).json({ error: "Failed to fetch department breakdown" });
    }
  }
);

// ====== MongoDB Schema ======
const chatSchema = new mongoose.Schema(
  {
    senderId: { type: String, required: true }, // employeeId of sender
    receiverId: { type: String, required: true }, // employeeId of receiver
    message: { type: String, required: true },
    status: {
      type: String,
      enum: ["sent", "delivered", "seen"],
      default: "sent",
    },
    deliveredAt: { type: Date, default: null },
    seenAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const Chat = mongoose.model("Chat", chatSchema);

// Send a message
app.post("/api/chat/send", authenticateToken, async (req, res) => {
  try {
    const { receiverId, message } = req.body;
    const senderId = req.user.employeeId;

    let chat = new Chat({ senderId, receiverId, message, status: "sent" });
    await chat.save();

    // If receiver is online, mark delivered
    if (onlineUsers.has(receiverId)) {
      chat.status = "delivered";
      chat.deliveredAt = new Date();
      await chat.save();

      io.to(receiverId).emit("newMessage", chat);
      io.to(senderId).emit("messageDelivered", { messageId: chat._id });
    }

    // Always echo back to sender (UI sync)
    io.to(senderId).emit("newMessage", chat);

    res.json(chat);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const { Server } = require("socket.io");
// Get conversation between two users
app.get("/api/chat/:otherId", authenticateToken, async (req, res) => {
  try {
    const { otherId } = req.params;
    const myId = req.user.employeeId;

    const chats = await Chat.find({
      $or: [
        { senderId: myId, receiverId: otherId },
        { senderId: otherId, receiverId: myId },
      ],
    }).sort({ createdAt: 1 });

    res.json(chats);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// API to check if a user is online
app.get("/api/online/:employeeId", (req, res) => {
  const { employeeId } = req.params;
  const isOnline = onlineUsers.has(employeeId);
  res.json({ employeeId, online: isOnline });
});

const httpsServer = https.createServer(
  { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) },
  app
);

const io = new Server(httpsServer, {
  cors: {
    origin: "*", // ⚠️ Replace with frontend URL in prod
    methods: ["GET", "POST"],
  },
});

// Track online users
const onlineUsers = new Map();

// ====== Socket.IO Events ======
io.on("connection", (socket) => {
  console.log("🟢 New client connected");

  // Join room = employeeId
  socket.on("join", (employeeId) => {
    socket.join(employeeId);
    onlineUsers.set(employeeId, socket.id);
    console.log(`👤 ${employeeId} is ONLINE`);

    io.emit("userStatus", { employeeId, status: "online" });
  });

  // Typing indicator
  socket.on("typing", ({ from, to }) => {
    io.to(to).emit("typing", { from });
  });

  socket.on("stopTyping", ({ from, to }) => {
    io.to(to).emit("stopTyping", { from });
  });

  // Seen receipts
  socket.on("messageSeen", async ({ messageIds, from, to }) => {
    try {
      const ids = Array.isArray(messageIds) ? messageIds : [messageIds];
      await Chat.updateMany(
        { _id: { $in: ids }, receiverId: to },
        { $set: { status: "seen", seenAt: new Date() } }
      );
      io.to(from).emit("messagesSeen", { messageIds: ids, by: to });
    } catch (err) {
      console.error("messageSeen error:", err.message);
    }
  });

  // Disconnect
  socket.on("disconnect", () => {
    let disconnectedUser;
    for (let [employeeId, id] of onlineUsers.entries()) {
      if (id === socket.id) {
        disconnectedUser = employeeId;
        onlineUsers.delete(employeeId);
        break;
      }
    }
    if (disconnectedUser) {
      console.log(`🔴 ${disconnectedUser} is OFFLINE`);
      io.emit("userStatus", {
        employeeId: disconnectedUser,
        status: "offline",
      });
    } else {
      console.log("🔴 Client disconnected");
    }
  });
});



const rateLimit = require("express-rate-limit");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");


app.use(cors({
  origin: "https://apodashboard:5050", // EXACT frontend origin
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

// Middleware
app.use(helmet({
  contentSecurityPolicy: false, // Configure properly for production
}));
app.use(compression());
app.use(
  morgan("dev", {
    skip: (req) => req.originalUrl.startsWith("/api/track/visit")
  })
);


// Rate limiting
const trackLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: "Too many tracking requests from this IP"
});

// CORS middleware specifically for tracking endpoint
const trackingCors = cors({
  origin: "*", // Allow all origins for tracking
  methods: ["GET", "POST", "OPTIONS"],
  allowedHeaders: ["Content-Type"],
  credentials: false
});

const pageVisitSchema = new mongoose.Schema({
  page: { type: String, required: true, index: true },
  ipAddress: String,
  userAgent: String,
  sessionId: String,
  referrer: String,
  deviceType: String,
  browser: String,
  os: String,
  visitedAt: { type: Date, default: Date.now },
});

const PageVisit = mongoose.model("PageVisit", pageVisitSchema);

const getClientIP = (req) =>
  req.headers["x-forwarded-for"]?.split(",")[0] || req.socket.remoteAddress;


app.options("/api/track/visit", trackingCors);

app.post("/api/track/visit", trackingCors, trackLimiter, async (req, res) => {
  try {
    if (!req.body.page) {
      return res.sendStatus(204);
    }

    const uaInfo = parseUserAgent(req.headers["user-agent"] || "");

    await PageVisit.create({
      page: req.body.page,
      ipAddress: getClientIP(req),
      userAgent: req.headers["user-agent"] || "Unknown",
      sessionId: req.cookies?.sessionId || req.body.sessionId || null,
      referrer: req.headers.referer || null,
      deviceType: uaInfo.isMobile ? "Mobile" : "Desktop",
      browser: uaInfo.browser,
      os: uaInfo.os,
      visitedAt: new Date()
    });

    // 🔕 No logs, no payload
    return res.sendStatus(204);

  } catch {
    // 🔕 Fail silently
    return res.sendStatus(204);
  }
});

// Analytics endpoints with caching
const cache = new Map();

const clearAnalyticsCache = () => {
  cache.clear();
};

// Clear cache every 5 minutes
setInterval(clearAnalyticsCache, 5 * 60 * 1000);

// ANALYTICS DASHBOARD DATA (All in one endpoint for efficiency)
app.get("/api/admin/analytics/dashboard", async (req, res) => {
  try {
    const cacheKey = 'dashboard';
    const cached = cache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < 60000) { // 1 minute cache
      return res.json(cached.data);
    }

    const [totalVisits, uniqueVisitors, pageWise, dailyVisits, recentVisits] = await Promise.all([
      PageVisit.countDocuments(),
      PageVisit.distinct("ipAddress").then(ips => ips.length),
      PageVisit.aggregate([
        {
          $group: {
            _id: "$page",
            count: { $sum: 1 },
            uniqueVisitors: { $addToSet: "$ipAddress" }
          }
        },
        {
          $project: {
            page: "$_id",
            count: 1,
            uniqueVisitors: { $size: "$uniqueVisitors" },
            _id: 0
          }
        },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]),
      PageVisit.aggregate([
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$visitedAt" } },
            count: { $sum: 1 },
            date: { $first: "$visitedAt" }
          }
        },
        { $sort: { _id: 1 } },
        { $limit: 30 } // Last 30 days
      ]),
      PageVisit.find()
        .select("ipAddress page visitedAt deviceType browser")
        .sort({ visitedAt: -1 })
        .limit(20)
    ]);

    const hourlyVisits = await PageVisit.aggregate([
      {
        $match: {
          visitedAt: {
            $gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
          }
        }
      },
      {
        $group: {
          _id: {
            hour: { $hour: "$visitedAt" },
            date: { $dateToString: { format: "%Y-%m-%d", date: "$visitedAt" } }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id.date": 1, "_id.hour": 1 } }
    ]);

    const deviceStats = await PageVisit.aggregate([
      {
        $group: {
          _id: "$deviceType",
          count: { $sum: 1 }
        }
      }
    ]);

    const response = {
      totalVisits,
      uniqueVisitors,
      pageWise,
      dailyVisits,
      recentVisits,
      hourlyVisits,
      deviceStats,
      timestamp: new Date().toISOString()
    };

    cache.set(cacheKey, { data: response, timestamp: Date.now() });

    res.json(response);
  } catch (err) {
    console.error("Analytics error:", err);
    res.status(500).json({ error: "Failed to fetch analytics" });
  }
});

// TIME RANGE FILTER
app.get("/api/admin/analytics/time-range", async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    const filter = {};

    if (startDate || endDate) {
      filter.visitedAt = {};
      if (startDate) filter.visitedAt.$gte = new Date(startDate);
      if (endDate) filter.visitedAt.$lte = new Date(endDate);
    }

    const [visits, unique, pages] = await Promise.all([
      PageVisit.countDocuments(filter),
      PageVisit.distinct("ipAddress", filter).then(ips => ips.length),
      PageVisit.aggregate([
        { $match: filter },
        { $group: { _id: "$page", count: { $sum: 1 } } },
        { $sort: { count: -1 } }
      ])
    ]);

    res.json({ visits, uniqueVisitors: unique, pages });
  } catch (err) {
    res.status(500).json({ error: "Failed to filter data" });
  }
});

// REAL-TIME VISITS (WebSocket would be better, but here's a polling version)
app.get("/api/admin/analytics/realtime", async (req, res) => {
  const last5Minutes = new Date(Date.now() - 5 * 60 * 1000);
  const visits = await PageVisit.countDocuments({ visitedAt: { $gte: last5Minutes } });

  res.json({
    visitsLast5Min: visits,
    timestamp: new Date().toISOString()
  });
});

// Get list of all unique IP addresses
app.get("/api/admin/analytics/unique-ips", async (req, res) => {
  try {
    const { page = 1, limit = 50, search, sortBy = "lastVisit", sortOrder = "desc" } = req.query;
    const pageNum = Math.max(parseInt(page), 1);
    const limitNum = Math.max(parseInt(limit), 1);
    const skip = (pageNum - 1) * limitNum;

    const ipFilter = { $exists: true, $ne: null };
    if (search && String(search).trim() !== "") {
      ipFilter.$regex = String(search).trim();
      ipFilter.$options = "i";
    }

    const sortStage =
      sortBy === "lastVisit" ? { $sort: { lastVisit: sortOrder === "asc" ? 1 : -1 } } :
        sortBy === "totalVisits" ? { $sort: { totalVisits: sortOrder === "asc" ? 1 : -1 } } :
          sortBy === "firstVisit" ? { $sort: { firstVisit: sortOrder === "asc" ? 1 : -1 } } :
            { $sort: { ipAddress: 1 } };

    const [result] = await PageVisit.aggregate([
      { $match: { ipAddress: ipFilter } },
      {
        $group: {
          _id: "$ipAddress",
          totalVisits: { $sum: 1 },
          firstVisit: { $min: "$visitedAt" },
          lastVisit: { $max: "$visitedAt" },
          pagesVisited: { $addToSet: "$page" },
          devices: { $addToSet: "$deviceType" },
          browsers: { $addToSet: "$browser" },
          sessions: { $addToSet: "$sessionId" },
          userAgents: { $addToSet: "$userAgent" }
        }
      },
      {
        $project: {
          ipAddress: "$_id",
          _id: 0,
          totalVisits: 1,
          firstVisit: 1,
          lastVisit: 1,
          uniquePagesVisited: { $size: "$pagesVisited" },
          devices: { $size: "$devices" },
          browsers: { $size: "$browsers" },
          uniqueSessions: { $size: "$sessions" },
          userAgents: { $size: "$userAgents" }
        }
      },
      {
        $facet: {
          data: [sortStage, { $skip: skip }, { $limit: limitNum }],
          totalCount: [{ $count: "count" }]
        }
      }
    ]);

    const paginatedIPs = result?.data || [];
    const total = result?.totalCount?.[0]?.count || 0;

    res.json({
      success: true,
      data: paginatedIPs,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum)
      },
      filters: {
        search: search || null,
        sortBy,
        sortOrder
      }
    });
  } catch (err) {
    console.error("Error fetching unique IPs:", err);
    res.status(500).json({ error: "Failed to fetch unique IPs" });
  }
});

// Get detailed activity for a specific IP
app.get("/api/admin/analytics/ip/:ip/activity", async (req, res) => {
  try {
    const { ip } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    // Get all visits for this IP
    const visits = await PageVisit.find({ ipAddress: ip })
      .select("page visitedAt deviceType browser os referrer sessionId userAgent")
      .sort({ visitedAt: -1 })
      .skip(skip)
      .limit(limitNum)
      .lean();

    // Get total count
    const total = await PageVisit.countDocuments({ ipAddress: ip });

    // Get summary statistics for this IP
    const summary = await PageVisit.aggregate([
      { $match: { ipAddress: ip } },
      {
        $group: {
          _id: null,
          totalVisits: { $sum: 1 },
          firstVisit: { $min: "$visitedAt" },
          lastVisit: { $max: "$visitedAt" },
          uniquePages: { $addToSet: "$page" },
          devicesUsed: { $addToSet: "$deviceType" },
          browsersUsed: { $addToSet: "$browser" },
          sessionsUsed: { $addToSet: "$sessionId" }
        }
      },
      {
        $project: {
          _id: 0,
          totalVisits: 1,
          firstVisit: 1,
          lastVisit: 1,
          uniquePagesCount: { $size: "$uniquePages" },
          devicesUsed: { $size: "$devicesUsed" },
          browsersUsed: { $size: "$browsersUsed" },
          sessionsUsed: { $size: "$sessionsUsed" }
        }
      }
    ]);

    // Get most visited pages for this IP
    const topPages = await PageVisit.aggregate([
      { $match: { ipAddress: ip } },
      { $group: { _id: "$page", count: { $sum: 1 } } },
      { $sort: { count: -1 } },
      { $limit: 10 }
    ]);

    res.json({
      success: true,
      ipAddress: ip,
      summary: summary[0] || null,
      topPages,
      visits,
      pagination: {
        total,
        page: pageNum,
        limit: limitNum,
        pages: Math.ceil(total / limitNum)
      }
    });
  } catch (err) {
    console.error("Error fetching IP activity:", err);
    res.status(500).json({ error: "Failed to fetch IP activity" });
  }
});

// Export all unique IPs (for admin purposes)
app.get("/api/admin/analytics/export-ips", async (req, res) => {
  try {
    const uniqueIPs = await PageVisit.distinct("ipAddress");

    res.json({
      success: true,
      totalUniqueIPs: uniqueIPs.length,
      ipAddresses: uniqueIPs,
      exportDate: new Date().toISOString()
    });
  } catch (err) {
    console.error("Error exporting IPs:", err);
    res.status(500).json({ error: "Failed to export IPs" });
  }
});

// ANALYTICS DASHBOARD DATA (with IP statistics)
app.get("/api/admin/analytics/dashboard", async (req, res) => {
  try {
    const cacheKey = 'dashboard';
    const cached = cache.get(cacheKey);

    if (cached && Date.now() - cached.timestamp < 60000) { // 1 minute cache
      return res.json(cached.data);
    }

    const [totalVisits, uniqueVisitors, pageWise, dailyVisits, recentVisits] = await Promise.all([
      PageVisit.countDocuments(),
      PageVisit.distinct("ipAddress").then(ips => ips.length),
      PageVisit.aggregate([
        {
          $group: {
            _id: "$page",
            count: { $sum: 1 },
            uniqueVisitors: { $addToSet: "$ipAddress" }
          }
        },
        {
          $project: {
            page: "$_id",
            count: 1,
            uniqueVisitors: { $size: "$uniqueVisitors" },
            _id: 0
          }
        },
        { $sort: { count: -1 } },
        { $limit: 10 }
      ]),
      PageVisit.aggregate([
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$visitedAt" } },
            count: { $sum: 1 },
            date: { $first: "$visitedAt" }
          }
        },
        { $sort: { _id: 1 } },
        { $limit: 30 } // Last 30 days
      ]),
      PageVisit.find()
        .select("ipAddress page visitedAt deviceType browser")
        .sort({ visitedAt: -1 })
        .limit(20)
    ]);

    const hourlyVisits = await PageVisit.aggregate([
      {
        $match: {
          visitedAt: {
            $gte: new Date(Date.now() - 24 * 60 * 60 * 1000)
          }
        }
      },
      {
        $group: {
          _id: {
            hour: { $hour: "$visitedAt" },
            date: { $dateToString: { format: "%Y-%m-%d", date: "$visitedAt" } }
          },
          count: { $sum: 1 }
        }
      },
      { $sort: { "_id.date": 1, "_id.hour": 1 } }
    ]);

    const deviceStats = await PageVisit.aggregate([
      {
        $group: {
          _id: "$deviceType",
          count: { $sum: 1 }
        }
      }
    ]);

    // NEW: Get top IPs by visit count
    const topIPs = await PageVisit.aggregate([
      {
        $group: {
          _id: "$ipAddress",
          totalVisits: { $sum: 1 },
          firstVisit: { $min: "$visitedAt" },
          lastVisit: { $max: "$visitedAt" }
        }
      },
      { $sort: { totalVisits: -1 } },
      { $limit: 10 }
    ]);

    const response = {
      totalVisits,
      uniqueVisitors,
      pageWise,
      dailyVisits,
      recentVisits,
      hourlyVisits,
      deviceStats,
      topIPs, // Added top IPs
      timestamp: new Date().toISOString()
    };

    cache.set(cacheKey, { data: response, timestamp: Date.now() });

    res.json(response);
  } catch (err) {
    console.error("Analytics error:", err);
    res.status(500).json({ error: "Failed to fetch analytics" });
  }
});




























// ================== STATUS CONSTANT ==================
const REQUEST_STATUS = {
  PENDING_HOD: "pending_hod",
  HOD_APPROVED: "hod_approved",
  HOD_REJECTED: "hod_rejected",
  HOD_MODIFIED: "hod_modified",
  IT_PENDING: "it_pending",
  IT_COMPLETED: "it_completed",
  IT_REJECTED: "it_rejected",
  IT_MODIFIED: "it_modified",
  CANCELLED: "cancelled",
  COMPLETED: "completed",
  APPROVED: "approved",
  DECLINED: "declined",
  ON_HOLD: "on_hold",
};

const REQUEST_TYPES = {
  NEW: "new",
  REPLACEMENT: "replacement",
  ASSET_DEACTIVATION: "assetDeactivation",
  EMAIL_DEACTIVATION: "emailDeactivation",
  TRANSFER: "transfer",
};

// ================== ENHANCED SIMPLIFIED SCHEMA ==================
const simplifiedITRequestSchema = new mongoose.Schema(
  {
    // Request Identification
    requestNumber: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },

    // Employee Details (Requester)
    employeeId: {
      type: String,
      required: true,
      index: true,
    },
    firstName: {
      type: String,
      required: true,
    },
    secondName: String,
    lastName: {
      type: String,
      required: true,
    },
    department: {
      type: String,
      required: true,
      index: true,
    },
    designation: {
      type: String,
      required: true,
    },
    employeeEmail: {
      type: String,
      required: true,
      validate: {
        validator: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
        message: "Please enter a valid email address",
      },
    },

    // Request Details
    assetRequestType: {
      type: String,
      enum: Object.values(REQUEST_TYPES),
      required: true,
      index: true,
    },
    justification: {
      type: String,
      required: function () {
        return this.assetRequestType !== REQUEST_TYPES.EMAIL_DEACTIVATION;
      },
    },
    urgency: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },
    expectedDate: Date,
    priority: {
      type: String,
      enum: ["low", "medium", "high"],
      default: "medium",
    },

    // Assets Array - Enhanced to support all request types
    selectedAssets: [
      {
        assetType: {
          type: String,
          enum: [
            "monitor",
            "cpu",
            "keyboard",
            "mouse",
            "telephone",
            "pendrive",
            "other",
            "desktop",
            "laptop",
          ],
          required: true,
        },
        assetName: {
          type: String,
          required: true,
        },
        quantity: {
          type: Number,
          default: 1,
          min: 1,
        },
        status: {
          type: String,
          enum: ["pending", "completed", "rejected"],
          default: "pending",
        },

        // Conditional fields based on request type
        description: String, // For replacement
        oldAssetId: String, // For replacement

        // For new assets
        specifications: {
          brand: String,
          model: String,
          configuration: String,
          additionalSpecs: String,
        },

        // For pendrive allocation details
        pendriveDetails: {
          allocationType: {
            type: String,
            enum: ["permanent", "temporary"],
          },
          startDate: Date,
          endDate: Date,
          returnDate: Date,
        },

        // For asset deactivation (including desktop/laptop)
        deactivationDetails: {
          assetId: String,
          userName: String,
          employeeCode: String,
          remark: String,
          deactivationDate: Date,
        },

        // For transfer
        transferDetails: {
          assetId: String,
          fromUser: {
            name: String,
            employeeCode: String,
            emailId: String,
            userId: String,
          },
          toUser: {
            name: String,
            employeeCode: String,
            emailId: String,
            userId: String,
          },
          remark: String,
          transferDate: Date,
        },

        // Tracking
        processedAt: Date,
        processedBy: String,
        completionNotes: String,
      },
    ],

    // Email Deactivation Details (separate for clarity)
    emailDeactivationDetails: {
      userName: {
        type: String,
        required: function () {
          return this.assetRequestType === REQUEST_TYPES.EMAIL_DEACTIVATION;
        },
      },
      employeeCode: {
        type: String,
        required: function () {
          return this.assetRequestType === REQUEST_TYPES.EMAIL_DEACTIVATION;
        },
      },
      emailId: {
        type: String,
        required: function () {
          return this.assetRequestType === REQUEST_TYPES.EMAIL_DEACTIVATION;
        },
        validate: {
          validator: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
          message: "Please enter a valid email address",
        },
      },
      remark: {
        type: String,
        required: function () {
          return this.assetRequestType === REQUEST_TYPES.EMAIL_DEACTIVATION;
        },
      },
      deactivatedAt: Date,
      deactivatedBy: String,
    },

    // Requester Details (may differ from employee)
    requesterEmpId: {
      type: String,
      required: true,
    },
    requesterName: {
      type: String,
      required: true,
    },
    requesterEmail: {
      type: String,
      required: true,
      validate: {
        validator: (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v),
        message: "Please enter a valid email address",
      },
    },
    requesterDepartment: String,
    requesterDesignation: String,

    // HOD Details
    hodDetails: {
      employeeId: String,
      name: String,
      email: String,
      department: String,
      actionAt: Date,
      comments: String,
      modificationComments: String,
    },

    // IT Department Details
    itDetails: {
      assignedTo: {
        employeeId: String,
        name: String,
        email: String,
      },
      assignedAt: Date,
      actionAt: Date,
      comments: String,
      modificationComments: String,
      rejectionReason: String,
      completionNotes: String,
      estimatedCompletionDate: Date,
    },

    // Workflow Status
    status: {
      type: String,
      enum: Object.values(REQUEST_STATUS),
      default: REQUEST_STATUS.PENDING_HOD,
      index: true,
    },
    currentStage: {
      type: String,
      enum: ["HOD", "IT", "Completed", "Cancelled"],
      default: "HOD",
    },

    // Approval History
    approvalHistory: [
      {
        stage: {
          type: String,
          enum: ["Requester", "HOD", "IT", "System", "Completed"],
          required: true,
        },
        approverEmployeeId: String,
        approverName: String,
        approverRole: {
          type: [String],
          default: [],
        },
        action: {
          type: String,
          enum: [
            "Submitted",
            "Approved",
            "Rejected",
            "Modified",
            "Completed",
            "Assigned",
            "On Hold",
          ],
          required: true,
        },
        remarks: String,
        date: {
          type: Date,
          default: Date.now,
        },
        metadata: mongoose.Schema.Types.Mixed, // For additional data like ip address, user agent
      },
    ],

    // Timestamps
    submittedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    hodActionAt: Date,
    itActionAt: Date,
    completedAt: Date,
    closedAt: Date,
    lastModifiedAt: Date,
    lastModifiedBy: String,

    // SLA & Performance
    slaDueDate: Date,
    slaBreached: {
      type: Boolean,
      default: false,
    },
    turnaroundTimeInHours: Number,
    responseTimeInHours: Number, // Time to first response

    // Modification Tracking
    modificationCount: {
      type: Number,
      default: 0,
    },
    modificationHistory: [
      {
        modifiedBy: String,
        modifiedAt: Date,
        modifiedFields: [String],
        reason: String,
      },
    ],

    // System fields
    workLocation: {
      type: String,
      default: "head_office",
    },
    businessImpact: String,
    source: {
      type: String,
      enum: ["web", "mobile", "email", "system"],
      default: "web",
    },

    // Soft Delete
    isDeleted: {
      type: Boolean,
      default: false,
      index: true,
    },
    deletedAt: Date,
    deletedBy: String,

    // Additional Metadata
    metadata: mongoose.Schema.Types.Mixed,
    tags: [String],

    // Version
    __v: {
      type: Number,
      select: false,
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  },
);

// ================== INDEXES ==================
// Compound indexes for common queries
simplifiedITRequestSchema.index({ employeeId: 1, status: 1 });
simplifiedITRequestSchema.index({ department: 1, status: 1 });
simplifiedITRequestSchema.index({ "hodDetails.employeeId": 1, status: 1 });
simplifiedITRequestSchema.index({
  "itDetails.assignedTo.employeeId": 1,
  status: 1,
});
simplifiedITRequestSchema.index({ submittedAt: -1 });
simplifiedITRequestSchema.index({ slaDueDate: 1, status: 1 });
simplifiedITRequestSchema.index({ createdAt: -1 });
simplifiedITRequestSchema.index({ requestNumber: 1 });

// Text index for search
simplifiedITRequestSchema.index({
  requestNumber: "text",
  employeeId: "text",
  firstName: "text",
  lastName: "text",
  department: "text",
  justification: "text",
});

// ================== VIRTUALS ==================
// Full name virtual
simplifiedITRequestSchema.virtual("fullName").get(function () {
  return `${this.firstName} ${this.secondName || ""} ${this.lastName}`.replace(
    /\s+/g,
    " ",
  );
});

// Requester full name virtual
simplifiedITRequestSchema.virtual("requesterFullName").get(function () {
  return this.requesterName;
});

// Asset count virtual
simplifiedITRequestSchema.virtual("assetCount").get(function () {
  return this.selectedAssets?.length || 0;
});

// Is overdue virtual
simplifiedITRequestSchema.virtual("isOverdue").get(function () {
  return (
    this.slaDueDate &&
    this.slaDueDate < new Date() &&
    ![REQUEST_STATUS.COMPLETED, REQUEST_STATUS.IT_COMPLETED].includes(
      this.status,
    )
  );
});

// ================== PRE-SAVE HOOKS ==================
// Generate request number if not exists
simplifiedITRequestSchema.pre("save", async function (next) {
  try {
    // Generate request number if not present
    if (!this.requestNumber) {
      const year = new Date().getFullYear();

      const count = await mongoose
        .model("SimplifiedITRequest")
        .countDocuments();
      this.requestNumber = `IT-${year}-${String(count + 1).padStart(6, "0")}`;
    }

    // Update employee email if not set
    if (!this.employeeEmail && this.employeeId) {
      this.employeeEmail = `${this.employeeId.toLowerCase()}@apotheconpharma.com`;
    }

    // Calculate SLA based on priority
    if (this.isNew || this.isModified("priority")) {
      const slaHours =
        this.priority === "high" ? 24 : this.priority === "medium" ? 48 : 72;
      this.slaDueDate = new Date(Date.now() + slaHours * 60 * 60 * 1000);
    }

    // Update timestamps based on status
    if (this.isModified("status")) {
      const now = new Date();

      if (
        this.status === REQUEST_STATUS.HOD_APPROVED ||
        this.status === REQUEST_STATUS.HOD_REJECTED ||
        this.status === REQUEST_STATUS.HOD_MODIFIED
      ) {
        this.hodActionAt = now;
        this.currentStage = "IT";
      }

      if (
        this.status === REQUEST_STATUS.IT_COMPLETED ||
        this.status === REQUEST_STATUS.COMPLETED
      ) {
        this.completedAt = now;
        this.closedAt = now;
        this.currentStage = "Completed";

        // Calculate turnaround time
        if (this.submittedAt) {
          this.turnaroundTimeInHours =
            (now - this.submittedAt) / (1000 * 60 * 60);
        }
      }

      if (this.status === REQUEST_STATUS.CANCELLED) {
        this.currentStage = "Cancelled";
      }

      // Check SLA breach
      if (
        this.slaDueDate &&
        now > this.slaDueDate &&
        ![REQUEST_STATUS.COMPLETED, REQUEST_STATUS.IT_COMPLETED].includes(
          this.status,
        )
      ) {
        this.slaBreached = true;
      }
    }

    // Update last modified
    if (this.isModified() && !this.isNew) {
      this.lastModifiedAt = new Date();
    }

    next();
  } catch (error) {
    next(error);
  }
});

// ================== METHODS ==================
// Check if request can be modified
simplifiedITRequestSchema.methods.canBeModified = function (user) {
  const allowedStatuses = [
    REQUEST_STATUS.PENDING_HOD,
    REQUEST_STATUS.HOD_MODIFIED,
    REQUEST_STATUS.IT_MODIFIED,
  ];

  if (!allowedStatuses.includes(this.status)) {
    return false;
  }

  // HOD can modify when pending_hod
  if (
    user?.roles?.includes("hod") &&
    this.hodDetails?.employeeId === user.employeeId &&
    this.status === REQUEST_STATUS.PENDING_HOD
  ) {
    return true;
  }

  // IT can modify when it_pending
  if (
    user?.roles?.includes("it_admin") &&
    this.status === REQUEST_STATUS.IT_PENDING
  ) {
    return true;
  }

  // Requester can modify when returned for modification
  if (
    user?.employeeId === this.employeeId &&
    [REQUEST_STATUS.HOD_MODIFIED, REQUEST_STATUS.IT_MODIFIED].includes(
      this.status,
    )
  ) {
    return true;
  }

  return false;
};

// Get display status
simplifiedITRequestSchema.methods.getDisplayStatus = function () {
  const statusMap = {
    [REQUEST_STATUS.PENDING_HOD]: "Pending HOD Approval",
    [REQUEST_STATUS.HOD_APPROVED]: "Approved by HOD",
    [REQUEST_STATUS.HOD_REJECTED]: "Rejected by HOD",
    [REQUEST_STATUS.HOD_MODIFIED]: "Modification Requested by HOD",
    [REQUEST_STATUS.IT_PENDING]: "HOD Approved",
    [REQUEST_STATUS.IT_COMPLETED]: "Completed by IT",
    [REQUEST_STATUS.IT_REJECTED]: "Rejected by IT",
    [REQUEST_STATUS.IT_MODIFIED]: "Modification Requested by IT",
    [REQUEST_STATUS.CANCELLED]: "Cancelled",
    [REQUEST_STATUS.COMPLETED]: "Completed",
    [REQUEST_STATUS.ON_HOLD]: "On Hold",
  };
  return statusMap[this.status] || this.status;
};

// Add to approval history
simplifiedITRequestSchema.methods.addToHistory = function (actionData) {
  this.approvalHistory.push({
    ...actionData,
    date: new Date(),
  });
};

// ================== STATICS ==================
// Find requests by employee (any role)
simplifiedITRequestSchema.statics.findByEmployee = function (employeeId) {
  return this.find({
    $or: [
      { employeeId },
      { requesterEmpId: employeeId },
      { "hodDetails.employeeId": employeeId },
      { "itDetails.assignedTo.employeeId": employeeId },
    ],
  }).sort({ submittedAt: -1 });
};

// Get dashboard stats
simplifiedITRequestSchema.statics.getDashboardStats = async function () {
  const stats = await this.aggregate([
    { $match: { isDeleted: false } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
      },
    },
  ]);

  const overdue = await this.countDocuments({
    slaDueDate: { $lt: new Date() },
    status: { $nin: [REQUEST_STATUS.COMPLETED, REQUEST_STATUS.IT_COMPLETED] },
    isDeleted: false,
  });

  return { stats, overdue };
};

// Get department wise stats
simplifiedITRequestSchema.statics.getDepartmentStats = function (department) {
  return this.aggregate([
    { $match: { department, isDeleted: false } },
    {
      $group: {
        _id: "$status",
        count: { $sum: 1 },
        avgTurnaround: { $avg: "$turnaroundTimeInHours" },
      },
    },
  ]);
};

// ================== CREATE SIMPLIFIED IT REQUEST MODEL ==================
const SimplifiedITRequest = mongoose.model(
  "SimplifiedITRequest",
  simplifiedITRequestSchema,
);

// ================== ENHANCED CREATE REQUEST ==================
app.post("/api/simplified-it-request", async (req, res) => {
  try {
    const data = req.body;

    // Enhanced validation
    const validationErrors = [];

    if (!data.employeeId) validationErrors.push("Employee ID is required");
    if (!data.department) validationErrors.push("Department is required");
    if (!data.assetRequestType)
      validationErrors.push("Request type is required");

    // Validate based on request type
    if (data.assetRequestType === "emailDeactivation") {
      if (!data.emailDeactivationDetails?.userName)
        validationErrors.push("User name is required for email deactivation");
      if (!data.emailDeactivationDetails?.employeeCode)
        validationErrors.push(
          "Employee code is required for email deactivation",
        );
      if (!data.emailDeactivationDetails?.emailId)
        validationErrors.push("Email ID is required for email deactivation");
      if (!data.emailDeactivationDetails?.remark)
        validationErrors.push("Remark is required for email deactivation");
    } else {
      if (!data.selectedAssets || data.selectedAssets.length === 0) {
        validationErrors.push("At least one asset is required");
      }

      // Validate each asset based on request type
      data.selectedAssets?.forEach((asset, index) => {
        // For 'replacement' we don't require a description or oldAssetId.
        if (
          data.assetRequestType === "new" &&
          asset.assetType === "pendrive"
        ) {
          if (!asset.pendriveDetails?.allocationType) {
            validationErrors.push(
              `Asset ${index + 1}: Pendrive allocation type is required`,
            );
          }
          if (asset.pendriveDetails?.allocationType === "temporary") {
            if (!asset.pendriveDetails?.startDate) {
              validationErrors.push(
                `Asset ${index + 1}: Pendrive start date is required for temporary allocation`,
              );
            }
            if (!asset.pendriveDetails?.endDate) {
              validationErrors.push(
                `Asset ${index + 1}: Pendrive end date is required for temporary allocation`,
              );
            }
          }
        } else if (data.assetRequestType === "assetDeactivation") {
          if (!asset.deactivationDetails?.assetId)
            validationErrors.push(
              `Asset ${index + 1}: Asset ID required for deactivation`,
            );
          if (!asset.deactivationDetails?.remark)
            validationErrors.push(
              `Asset ${index + 1}: Remark required for deactivation`,
            );
        } else if (data.assetRequestType === "transfer") {
          if (!asset.transferDetails?.assetId)
            validationErrors.push(
              `Asset ${index + 1}: Asset ID required for transfer`,
            );
          if (!asset.transferDetails?.toUser?.name)
            validationErrors.push(
              `Asset ${index + 1}: New user name required for transfer`,
            );
        }
      });
    }

    if (validationErrors.length > 0) {
      return res.status(400).json({
        error: "Validation failed",
        details: validationErrors,
      });
    }

    // Auto-generate employee email if not provided
    if (!data.employeeEmail && data.employeeId) {
      data.employeeEmail = `${data.employeeId.toLowerCase()}@apotheconpharma.com`;
    }

    // Sanitize selected assets: remove empty replacement/oldAssetId fields
    if (Array.isArray(data.selectedAssets)) {
      data.selectedAssets = data.selectedAssets.map((asset) => {
        const sanitized = { ...asset };
        if (sanitized.description && typeof sanitized.description === "string") {
          sanitized.description = sanitized.description.trim();
          if (!sanitized.description) delete sanitized.description;
        }
        if (sanitized.oldAssetId && typeof sanitized.oldAssetId === "string") {
          sanitized.oldAssetId = sanitized.oldAssetId.trim();
          if (!sanitized.oldAssetId) delete sanitized.oldAssetId;
        }
        return sanitized;
      });
    }

    // Create new request
    const newRequest = new SimplifiedITRequest({
      ...data,
      requestNumber: await generateRequestNumber("A3"), // Use enhanced generator
      status: REQUEST_STATUS.PENDING_HOD,
      currentStage: "HOD",
      approvalHistory: [
        {
          stage: "Requester",
          approverEmployeeId: data.requesterEmpId || data.employeeId,
          approverName: data.requesterName,
          approverRole: "Employee",
          action: "Submitted",
          remarks: "Request Submitted",
          metadata: {
            ipAddress: req.ip,
            userAgent: req.get("user-agent"),
          },
        },
      ],
    });

    await newRequest.save();

    // Create audit log
    await ITRequestAudit.create({
      action: "REQUEST_CREATE",
      requestId: newRequest.requestNumber,
      targetEmployeeId: newRequest.employeeId,
      targetName: `${newRequest.firstName} ${newRequest.lastName}`,
      targetDepartment: newRequest.department,
      performedByEmployeeId: data.requesterEmpId || data.employeeId,
      performedByName: data.requesterName,
      performedByRole: ["Employee"],
      requestSnapshot: {
        assetRequestType: newRequest.assetRequestType,
        currentStatus: newRequest.status,
        department: newRequest.department,
      },
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    // Send emails asynchronously (don't await)
    sendNotificationEmails(newRequest).catch(console.error);

    res.status(201).json({
      success: true,
      message: "Request created successfully",
      requestNumber: newRequest.requestNumber,
      request: newRequest,
    });
  } catch (err) {
    console.error("Error creating request:", err);
    res.status(500).json({
      error: "Failed to create request",
      message: err.message,
    });
  }
});

// ================== ENHANCED REQUEST NUMBER GENERATOR ==================
async function generateRequestNumber(prefix = "REQ") {
  const date = new Date();
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, "0");

  const startOfMonth = new Date(year, date.getMonth(), 1);
  const endOfMonth = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59, 999);

  const normalizedPrefix = (() => {
    const p = String(prefix || "").trim().toUpperCase();
    if (p === "ACC" || p === "A1") return "A1";
    if (p === "AST" || p === "A2") return "A2";
    if (p === "REQ" || p === "A3" || p === "IT") return "A3";
    return p;
  })();

  let count = 0;
  if (normalizedPrefix === "A1") {
    count = await Request.countDocuments({ createdAt: { $gte: startOfMonth, $lte: endOfMonth } });
  } else if (normalizedPrefix === "A2") {
    count = await AssetRequest.countDocuments({ createdAt: { $gte: startOfMonth, $lte: endOfMonth } });
  } else if (normalizedPrefix === "A3") {
    count = await SimplifiedITRequest.countDocuments({ createdAt: { $gte: startOfMonth, $lte: endOfMonth } });
  } else {
    const [accessCount, assetCount, itCount] = await Promise.all([
      Request.countDocuments({ createdAt: { $gte: startOfMonth, $lte: endOfMonth } }),
      AssetRequest.countDocuments({ createdAt: { $gte: startOfMonth, $lte: endOfMonth } }),
      SimplifiedITRequest.countDocuments({ createdAt: { $gte: startOfMonth, $lte: endOfMonth } }),
    ]);
    count = accessCount + assetCount + itCount;
  }

  return `${normalizedPrefix}-${year}${month}-${String(count).padStart(5, "0")}`;
}

app.post(
  "/api/simplified-it-request/:id/approve",
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;
      const {
        approverEmployeeId: bodyApproverEmployeeId,
        approverName: bodyApproverName,
        comments,
        assignedEmail,
      } = req.body;

      const approverEmployeeId = req.user?.employeeId || bodyApproverEmployeeId;
      if (!approverEmployeeId) {
        return res.status(403).json({ error: "Approver employeeId missing" });
      }

      const request = await SimplifiedITRequest.findOne({ requestNumber: id });
      if (!request) {
        return res.status(404).json({ error: "Request not found" });
      }

      // 🔐 Get staff from DB (DO NOT trust frontend role)
      const staff = await Staff.findOne({ employeeId: approverEmployeeId });

      if (!staff) {
        return res.status(403).json({
          error:
            "Approver not found. Ensure you are logged in with an account that exists in Staff/User Management.",
        });
      }
      if (!staff.isActive) {
        return res.status(403).json({
          error: "Your account is deactivated. Contact administrator.",
        });
      }

      const roles = (
        Array.isArray(staff.userRoles) ? staff.userRoles : [staff.userRoles]
      )
        .filter(Boolean)
        .map((r) => String(r));
      const roleMatches = (pattern) => roles.some((r) => pattern.test(r));
      const isAdmin = roleMatches(/admin/i);
      const canApproveHOD = isAdmin || roleMatches(/head|hod/i);
      const canApproveIT =
        isAdmin || roleMatches(/\bit\b|it\s*admin|it\s*team|it\s*&\s*sap/i);

      const resolvedApproverName =
        [staff.firstName, staff.secondName, staff.lastName]
          .filter(Boolean)
          .join(" ")
          .trim() ||
        req.user?.name ||
        req.user?.userName ||
        bodyApproverName ||
        approverEmployeeId;

      // ✅ HOD Stage Validation (Admin can approve at any stage)
      if (request.currentStage === "HOD" && !canApproveHOD) {
        return res.status(403).json({
          error: "Only Department Heads or Admin can approve at this stage",
        });
      }

      // ✅ IT Stage Validation (Admin can approve at any stage)
      if (request.currentStage === "IT" && !canApproveIT) {
        return res
          .status(403)
          .json({ error: "Only IT team or Admin can approve at this stage" });
      }

      // ===== Update Based on Stage =====
      if (request.currentStage === "HOD") {
        request.status = REQUEST_STATUS.HOD_APPROVED;
        request.currentStage = "IT";

        request.hodDetails = {
          ...request.hodDetails,
          actionAt: new Date(),
          comments,
        };
      }

      // ===== Approval History =====
      request.approvalHistory.push({
        stage: request.currentStage,
        approverEmployeeId,
        approverName: resolvedApproverName,
        approverRole: Array.isArray(staff.userRoles)
          ? staff.userRoles.join(", ")
          : String(staff.userRoles || ""),
        action: "Approved",
        remarks: comments,
        metadata: {
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        },
      });

      await request.save();

      // ===== Audit Log =====
      await ITRequestAudit.create({
        action: request.currentStage === "IT" ? "HOD_APPROVE" : "IT_ASSIGN",
        requestId: request.requestNumber,
        targetEmployeeId: request.employeeId,
        targetName: `${request.firstName} ${request.lastName}`,
        performedByEmployeeId: approverEmployeeId,
        performedByName: resolvedApproverName,
        performedByRole: staff.userRoles,
        comments,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      });

      sendNotificationEmails(request).catch(console.error);

      res.json({
        success: true,
        message: "Request approved successfully",
        request,
      });
    } catch (err) {
      console.error("Error approving request:", err);
      res.status(500).json({ error: err.message });
    }
  },
);
app.post(
  "/api/simplified-it-request/:id/decline",
  authenticateToken,
  async (req, res) => {
    try {
      const { id } = req.params;
      const {
        reason,
        approverEmployeeId: bodyApproverEmployeeId,
        approverName: bodyApproverName,
      } = req.body;

      const approverEmployeeId = req.user?.employeeId || bodyApproverEmployeeId;
      if (!approverEmployeeId) {
        return res.status(403).json({ error: "Approver employeeId missing" });
      }

      if (!reason || reason.trim().length < 10) {
        return res.status(400).json({
          error: "Decline reason must be at least 10 characters",
        });
      }

      const request = await SimplifiedITRequest.findOne({ requestNumber: id });
      if (!request) {
        return res.status(404).json({ error: "Request not found" });
      }

      const staff = await Staff.findOne({ employeeId: approverEmployeeId });

      if (!staff) {
        return res.status(403).json({
          error:
            "Approver not found. Ensure you are logged in with an account that exists in Staff/User Management.",
        });
      }
      if (!staff.isActive) {
        return res.status(403).json({
          error: "Your account is deactivated. Contact administrator.",
        });
      }

      const resolvedApproverName =
        [staff.firstName, staff.secondName, staff.lastName]
          .filter(Boolean)
          .join(" ")
          .trim() ||
        req.user?.name ||
        req.user?.userName ||
        bodyApproverName ||
        approverEmployeeId;

      request.status = REQUEST_STATUS.DECLINED;
      request.currentStage = "Completed";
      request.closedAt = new Date();
      request.rejectionReason = reason;

      request.approvalHistory.push({
        stage: request.currentStage,
        approverEmployeeId,
        approverName: resolvedApproverName,
        approverRole: Array.isArray(staff.userRoles)
          ? staff.userRoles.join(", ")
          : String(staff.userRoles || ""),
        action: "Rejected",
        remarks: reason,
        metadata: {
          ipAddress: req.ip,
          userAgent: req.get("user-agent"),
        },
      });

      await request.save();

      await ITRequestAudit.create({
        action: "IT_REJECT",
        requestId: request.requestNumber,
        targetEmployeeId: request.employeeId,
        targetName: `${request.firstName} ${request.lastName}`,
        performedByEmployeeId: approverEmployeeId,
        performedByName: resolvedApproverName,
        performedByRole: staff.userRoles,
        reason,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      });

      sendRejectionEmail(request, reason).catch(console.error);

      res.json({
        success: true,
        message: "Request declined successfully",
        request,
      });
    } catch (err) {
      console.error("Error declining request:", err);
      res.status(500).json({ error: err.message });
    }
  },
);


app.post("/api/simplified-it-request/:id/complete", async (req, res) => {
  try {
    const { id } = req.params;
    const { completionNotes, completedByEmployeeId, completedByName } =
      req.body;

    const request = await SimplifiedITRequest.findOne({ requestNumber: id });
    if (!request) {
      return res.status(404).json({ error: "Request not found" });
    }

    const staff = await Staff.findOne({ employeeId: completedByEmployeeId });

    if (
      !staff ||
      !staff.userRoles ||
      !staff.userRoles.some((role) =>
        ["IT", "IT Admin", "Admin"].includes(role),
      )
    ) {
      return res.status(403).json({
        error: "Only IT, IT Admin, or Admin can complete the request",
      });
    }

    request.status = REQUEST_STATUS.IT_COMPLETED;
    request.currentStage = "Completed";
    request.closedAt = new Date();
    request.completedAt = new Date();

    request.itDetails = {
      ...request.itDetails,
      actionAt: new Date(),
      completionNotes,
    };

    request.selectedAssets = request.selectedAssets.map((asset) => ({
      ...asset,
      status: "completed",
      processedAt: new Date(),
      processedBy: completedByEmployeeId,
      completionNotes,
    }));

    if (request.submittedAt) {
      request.turnaroundTimeInHours =
        (new Date() - request.submittedAt) / (1000 * 60 * 60);
    }

    request.approvalHistory.push({
      stage: "IT",
      approverEmployeeId: completedByEmployeeId,
      approverName: completedByName,
      approverRole: staff.userRoles,
      action: "Completed",
      remarks: completionNotes,
      metadata: {
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      },
    });

    await request.save();

    await ITRequestAudit.create({
      action: "IT_COMPLETE",
      requestId: request.requestNumber,
      targetEmployeeId: request.employeeId,
      targetName: `${request.firstName} ${request.lastName}`,
      performedByEmployeeId: completedByEmployeeId,
      performedByName: completedByName,
      performedByRole: staff.userRoles,
      comments: completionNotes,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    sendITCompletionEmail(request).catch(console.error);

    res.json({
      success: true,
      message: "Request completed successfully",
      request,
    });
  } catch (err) {
    console.error("Error completing request:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== GET REQUESTS WITH FILTERS ==================
const parseDepartmentFilter = (value) => {
  if (!value) return [];
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  return String(value)
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
};

app.get("/api/simplified-it-requests", async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      status,
      department,
      employeeId,
      fromDate,
      toDate,
      search,
      sortBy = "submittedAt",
      sortOrder = "desc",
    } = req.query;

    // Build filter
    const filter = { isDeleted: false };

    if (status) filter.status = status;
    if (department && department !== "all") {
      const departments = parseDepartmentFilter(department);
      if (departments.length === 1) filter.department = departments[0];
      else if (departments.length > 1) filter.department = { $in: departments };
    }
    if (employeeId) filter.employeeId = employeeId;

    if (fromDate || toDate) {
      filter.submittedAt = {};
      if (fromDate) filter.submittedAt.$gte = new Date(fromDate);
      if (toDate) filter.submittedAt.$lte = new Date(toDate);
    }

    // Text search
    if (search) {
      filter.$text = { $search: search };
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Build sort
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    // Execute queries
    const [requests, total] = await Promise.all([
      SimplifiedITRequest.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .populate("approvalHistory"),
      SimplifiedITRequest.countDocuments(filter),
    ]);

    // Format response to match frontend expectations
    const formattedRequests = requests.map((req) => ({
      _id: req._id,
      requestId: req.requestNumber,
      requestNumber: req.requestNumber,
      employeeId: req.employeeId,
      firstName: req.firstName,
      lastName: req.lastName,
      department: req.department,
      assetRequestType: req.assetRequestType,
      currentStatus: req.status,
      status: req.status,
      priority: req.priority,
      urgency: req.urgency,
      submittedAt: req.submittedAt,
      selectedAssets: req.selectedAssets,
      approvalHistory: req.approvalHistory,
      headOfDepartment: req.hodDetails,
    }));

    res.json({
      success: true,
      data: formattedRequests,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    console.error("Error fetching requests:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== GET DASHBOARD STATS ==================
app.get("/api/simplified-it-requests/stats/dashboard", async (req, res) => {
  try {
    const stats = await SimplifiedITRequest.getDashboardStats();

    // Format the stats for the frontend
    const formattedStats = {
      total: 0,
      byStatus: {},
    };

    if (stats.stats && Array.isArray(stats.stats)) {
      stats.stats.forEach((item) => {
        formattedStats.byStatus[item._id] = item.count;
        formattedStats.total += item.count;
      });
    }

    formattedStats.overdue = stats.overdue || 0;

    res.json({
      success: true,
      data: formattedStats,
    });
  } catch (err) {
    console.error("Error fetching stats:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== EXPORT REQUESTS ==================
app.post("/api/simplified-it-requests/export", async (req, res) => {
  try {
    const { filters } = req.body;

    // Build filter (same as GET endpoint)
    const filterQuery = { isDeleted: false };
    if (filters?.status && filters.status !== "all")
      filterQuery.status = filters.status;
    if (filters?.department && filters.department !== "all") {
      const departments = parseDepartmentFilter(filters.department);
      if (departments.length === 1) filterQuery.department = departments[0];
      else if (departments.length > 1)
        filterQuery.department = { $in: departments };
    }
    if (filters?.requestType && filters.requestType !== "all")
      filterQuery.assetRequestType = filters.requestType;

    const requests = await SimplifiedITRequest.find(filterQuery).sort({
      submittedAt: -1,
    });

    // Format response for frontend
    const formattedRequests = requests.map((req) => ({
      requestId: req.requestNumber,
      employeeId: req.employeeId,
      firstName: req.firstName,
      lastName: req.lastName,
      department: req.department,
      assetRequestType: req.assetRequestType,
      currentStatus: req.status,
      assetsCount: req.selectedAssets?.length || 0,
      submittedAt: req.submittedAt,
      priority: req.priority,
      urgency: req.urgency,
    }));

    res.json({
      success: true,
      count: formattedRequests.length,
      data: formattedRequests,
    });
  } catch (err) {
    console.error("Error exporting requests:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== GET REQUEST BY ID ==================
app.get("/api/simplified-it-request/:id", async (req, res) => {
  try {
    const request = await SimplifiedITRequest.findOne({
      requestNumber: req.params.id,
    });

    if (!request) {
      return res.status(404).json({ error: "Request not found" });
    }

    // Create view audit
    await ITRequestAudit.create({
      action: "REQUEST_VIEW",
      requestId: request.requestNumber,
      targetEmployeeId: request.employeeId,
      targetName: `${request.firstName} ${request.lastName}`,
      performedByEmployeeId: req.query.viewerId || "system",
      performedByName: req.query.viewerName || "System",
      performedByRole: ["Viewer"],
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.json({
      success: true,
      data: request,
    });
  } catch (err) {
    console.error("Error fetching request:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== UPDATE REQUEST ==================
app.put("/api/simplified-it-request/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const updates = req.body;
    const { modifiedByEmployeeId, modifiedByName, modifiedByRole, reason } =
      req.body;

    const request = await SimplifiedITRequest.findOne({ requestNumber: id });

    if (!request) {
      return res.status(404).json({ error: "Request not found" });
    }

    // Check if modification is allowed
    if (
      !request.canBeModified({
        employeeId: modifiedByEmployeeId,
        roles: [modifiedByRole],
      })
    ) {
      return res
        .status(403)
        .json({ error: "Request cannot be modified in current status" });
    }

    // If selectedAssets is provided in updates, sanitize replacement fields
    if (Array.isArray(updates.selectedAssets)) {
      updates.selectedAssets = updates.selectedAssets.map((asset) => {
        const sanitized = { ...asset };
        if (sanitized.description && typeof sanitized.description === "string") {
          sanitized.description = sanitized.description.trim();
          if (!sanitized.description) delete sanitized.description;
        }
        if (sanitized.oldAssetId && typeof sanitized.oldAssetId === "string") {
          sanitized.oldAssetId = sanitized.oldAssetId.trim();
          if (!sanitized.oldAssetId) delete sanitized.oldAssetId;
        }
        return sanitized;
      });
    }

    // Track modified fields
    const modifiedFields = Object.keys(updates).filter(
      (key) => JSON.stringify(request[key]) !== JSON.stringify(updates[key]),
    );

    // Apply updates
    Object.assign(request, updates);

    request.modificationCount += 1;
    request.lastModifiedAt = new Date();
    request.lastModifiedBy = modifiedByEmployeeId;

    request.modificationHistory.push({
      modifiedBy: modifiedByEmployeeId,
      modifiedAt: new Date(),
      modifiedFields,
      reason,
    });

    request.approvalHistory.push({
      stage: request.currentStage,
      approverEmployeeId: modifiedByEmployeeId,
      approverName: modifiedByName,
      approverRole: modifiedByRole,
      action: "Modified",
      remarks: reason,
      metadata: {
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        modifiedFields,
      },
    });

    await request.save();

    // Create audit log
    await ITRequestAudit.create({
      action: "REQUEST_UPDATE",
      requestId: request.requestNumber,
      targetEmployeeId: request.employeeId,
      targetName: `${request.firstName} ${request.lastName}`,
      performedByEmployeeId: modifiedByEmployeeId,
      performedByName: modifiedByName,
      performedByRole: [modifiedByRole],
      changes: modifiedFields,
      reason,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.json({
      success: true,
      message: "Request updated successfully",
      request,
    });
  } catch (err) {
    console.error("Error updating request:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== SOFT DELETE REQUEST ==================
app.delete("/api/simplified-it-request/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const { deletedByEmployeeId, deletedByName, reason } = req.body;

    const request = await SimplifiedITRequest.findOne({ requestNumber: id });

    if (!request) {
      return res.status(404).json({ error: "Request not found" });
    }

    request.isDeleted = true;
    request.deletedAt = new Date();
    request.deletedBy = deletedByEmployeeId;

    request.approvalHistory.push({
      stage: request.currentStage,
      approverEmployeeId: deletedByEmployeeId,
      approverName: deletedByName,
      approverRole: "System",
      action: "Deleted",
      remarks: reason,
      metadata: {
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
      },
    });

    await request.save();

    // Create audit log
    await ITRequestAudit.create({
      action: "REQUEST_CANCEL",
      requestId: request.requestNumber,
      targetEmployeeId: request.employeeId,
      targetName: `${request.firstName} ${request.lastName}`,
      performedByEmployeeId: deletedByEmployeeId,
      performedByName: deletedByName,
      performedByRole: ["System"],
      reason,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.json({
      success: true,
      message: "Request deleted successfully",
    });
  } catch (err) {
    console.error("Error deleting request:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== BULK OPERATIONS ==================
app.post("/api/simplified-it-requests/bulk/status", async (req, res) => {
  try {
    const { requestIds, status, reason, updatedBy } = req.body;

    const result = await SimplifiedITRequest.updateMany(
      { _id: { $in: requestIds } },
      {
        $set: {
          status,
          lastModifiedAt: new Date(),
          lastModifiedBy: updatedBy,
        },
      },
    );

    // Create audit logs
    const audits = requestIds.map((requestId) => ({
      action: "BULK_UPDATE",
      requestId,
      targetEmployeeId: "bulk",
      targetName: "Bulk Operation",
      performedByEmployeeId: updatedBy,
      performedByName: "System",
      performedByRole: ["Admin"],
      changes: { status },
      reason,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    }));

    await ITRequestAudit.insertMany(audits);

    res.json({
      success: true,
      message: `Updated ${result.modifiedCount} requests`,
      result,
    });
  } catch (err) {
    console.error("Error in bulk operation:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== EXPORT REQUESTS ==================
app.get("/api/simplified-it-requests/export", async (req, res) => {
  try {
    const { format = "json", ...filters } = req.query;

    // Build filter (same as GET endpoint)
    const filter = { isDeleted: false };
    if (filters.status) filter.status = filters.status;
    if (filters.department) filter.department = filters.department;
    // ... other filters

    const requests = await SimplifiedITRequest.find(filter).sort({
      submittedAt: -1,
    });

    if (format === "csv") {
      // Convert to CSV
      const csv = convertToCSV(requests);
      res.header("Content-Type", "text/csv");
      res.attachment(`it-requests-${new Date().toISOString()}.csv`);
      return res.send(csv);
    }

    res.json({
      success: true,
      count: requests.length,
      data: requests,
    });
  } catch (err) {
    console.error("Error exporting requests:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== DASHBOARD STATS ==================
app.get("/api/simplified-it-requests/stats/dashboard", async (req, res) => {
  try {
    const stats = await SimplifiedITRequest.getDashboardStats();

    const monthlyTrends = await SimplifiedITRequest.aggregate([
      {
        $match: {
          submittedAt: {
            $gte: new Date(new Date().setMonth(new Date().getMonth() - 6)),
          },
        },
      },
      {
        $group: {
          _id: {
            year: { $year: "$submittedAt" },
            month: { $month: "$submittedAt" },
            status: "$status",
          },
          count: { $sum: 1 },
        },
      },
      { $sort: { "_id.year": 1, "_id.month": 1 } },
    ]);

    res.json({
      success: true,
      data: {
        ...stats,
        monthlyTrends,
      },
    });
  } catch (err) {
    console.error("Error fetching dashboard stats:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== HELPER FUNCTIONS ==================
function convertToCSV(requests) {
  // Implementation for CSV conversion
  const headers = [
    "Request Number",
    "Employee",
    "Department",
    "Type",
    "Status",
    "Submitted",
  ];
  const rows = requests.map((r) => [
    r.requestNumber,
    `${r.firstName} ${r.lastName}`,
    r.department,
    r.assetRequestType,
    r.status,
    r.submittedAt,
  ]);

  return [headers, ...rows].map((row) => row.join(",")).join("\n");
}


async function sendNotificationEmails(request) {
  try {
    const to = request.requesterEmail || request.employeeEmail;
    const ccList = [];
    if (request.hodDetails && request.hodDetails.email)
      ccList.push(request.hodDetails.email);
    if (
      request.itDetails &&
      request.itDetails.assignedTo &&
      request.itDetails.assignedTo.email
    )
      ccList.push(request.itDetails.assignedTo.email);

    const subject = ` 🖥️ [IT AssetRequest #${request.requestNumber}] `;

    // Status configuration with modern colors and icons
    const statusConfig = {
      pending: {
        color: "#f59e0b",
        bg: "#fffbeb",
        border: "#fcd34d",
        icon: "⏳",
        label: "Pending Review"
      },
      approved: {
        color: "#059669",
        bg: "#ecfdf5",
        border: "#a7f3d0",
        icon: "✅",
        label: "Approved"
      },
      in_progress: {
        color: "#3b82f6",
        bg: "#eff6ff",
        border: "#bfdbfe",
        icon: "⚙️",
        label: "In Progress"
      },
      rejected: {
        color: "#dc2626",
        bg: "#fef2f2",
        border: "#fecaca",
        icon: "❌",
        label: "Rejected"
      },
      completed: {
        color: "#059669",
        bg: "#ecfdf5",
        border: "#a7f3d0",
        icon: "✨",
        label: "Completed"
      },
    };

    const status = request.status?.toLowerCase() || "pending";
    const currentStatus = statusConfig[status] || statusConfig.pending;

    // Generate assets table HTML
    const assetsHtml = (request.selectedAssets || []).length > 0
      ? (request.selectedAssets || [])
        .map((a, index) => {
          const assetStatus = a.status?.toLowerCase() || "pending";
          const assetStatusConfig = statusConfig[assetStatus] || statusConfig.pending;

          return `
            <tr style="border-bottom: 1px solid #e5e7eb;">
              <td style="padding: 16px 12px; color: #374151;">${a.assetName || ''}</td>
              <td style="padding: 16px 12px; text-align: center; color: #374151;">
                <span style="background: #f3f4f6; padding: 4px 10px; border-radius: 20px; font-weight: 500;">${a.quantity || '1'}</span>
              </td>
              <td style="padding: 16px 12px;">
                <span style="display: inline-block; padding: 6px 12px; border-radius: 20px; font-size: 13px; font-weight: 500; background: ${assetStatusConfig.bg}; color: ${assetStatusConfig.color}; border: 1px solid ${assetStatusConfig.border};">${assetStatusConfig.label}</span>
              </td>
            </tr>
          `})
        .join("")
      : `<tr><td colspan="4" style="padding: 40px 20px; text-align: center; background: #f9fafb; border-radius: 12px;">
          <span style="font-size: 40px; display: block; margin-bottom: 12px;">📦</span>
          <p style="margin: 0; color: #6b7280; font-size: 16px;">No assets selected for this request</p>
         </td></tr>`;

    // Format date nicely
    const formatDate = (dateString) => {
      if (!dateString) return "N/A";
      const date = new Date(dateString);
      return date.toLocaleString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });
    };

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    @media only screen and (max-width: 600px) {
      .container { width: 100% !important; }
      .content { padding: 24px 20px !important; }
      .asset-table td { 
        display: block; 
        width: 100% !important; 
        box-sizing: border-box; 
        padding: 12px !important;
      }
      .asset-table tr { 
        display: block; 
        margin-bottom: 16px; 
        border: 1px solid #e5e7eb; 
        border-radius: 12px; 
      }
      .grid-2 { 
        display: block !important; 
      }
      .grid-2 td { 
        display: block !important; 
        width: 100% !important; 
        padding: 8px 0 !important;
      }
      .header-gradient { 
        padding: 32px 20px !important; 
      }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.5;">
  
  <!-- Main Container -->
  <table width="100%" cellpadding="0" cellspacing="0" style="background: transparent; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table class="container" width="650" cellpadding="0" cellspacing="0" style="background: #ffffff; border-radius: 24px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25); overflow: hidden;">
          
          <!-- Content Area -->
          <tr>
            <td class="content" style="padding: 40px;">
              
              <!-- Status Banner -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="background: ${currentStatus.bg}; border: 1px solid ${currentStatus.border}; border-radius: 16px; padding: 20px;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="50" style="vertical-align: middle;">
                          <span style="font-size: 40px; line-height: 1;">${currentStatus.icon}</span>
                        </td>
                        <td style="vertical-align: middle;">
                          <p style="margin: 0; color: ${currentStatus.color}; font-size: 14px; font-weight: 500; text-transform: uppercase; letter-spacing: 0.5px;">Current Status</p>
                          <h2 style="margin: 4px 0 0 0; color: ${currentStatus.color}; font-size: 24px; font-weight: 600;">${currentStatus.label}</h2>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Key Information Grid -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td colspan="2" style="padding-bottom: 16px;">
                    <h2 style="margin: 0; color: #111827; font-size: 18px; font-weight: 600;">Request Overview</h2>
                  </td>
                </tr>
                <tr>
                  <td width="50%" style="padding: 8px 16px 8px 0;">
                    <div style="background: #f9fafb; border-radius: 12px; padding: 16px;">
                      <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px;">Request Type</span>
                      <span style="color: #111827; font-size: 18px; font-weight: 600;">${request.assetRequestType || 'N/A'}</span>
                    </div>
                  </td>
                  <td width="50%" style="padding: 8px 0 8px 8px;">
                    <div style="background: #f9fafb; border-radius: 12px; padding: 16px;">
                      <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px;">Submitted</span>
                      <span style="color: #111827; font-size: 16px; font-weight: 500;">${formatDate(request.submittedAt)}</span>
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Requester Details -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px; background: #f8fafc; border-radius: 16px; padding: 24px;">
                <tr>
                  <td colspan="2" style="padding-bottom: 16px;">
                    <h3 style="margin: 0; color: #111827; font-size: 16px; font-weight: 600;">👤 Requester Information</h3>
                  </td>
                </tr>
                <tr>
                  <td width="50%" style="padding: 4px 16px 4px 0;">
                    <span style="color: #6b7280; font-size: 14px;">Name</span>
                    <p style="margin: 4px 0 0; color: #111827; font-weight: 500; font-size: 16px;">${request.requesterName || request.firstName || ''}</p>
                  </td>
                  <td width="50%" style="padding: 4px 0;">
                    <span style="color: #6b7280; font-size: 14px;">Employee ID</span>
                    <p style="margin: 4px 0 0; color: #111827; font-weight: 500;">${request.requesterEmpId || request.employeeId || ''}</p>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 4px 16px 4px 0;">
                    <span style="color: #6b7280; font-size: 14px;">Department</span>
                    <p style="margin: 4px 0 0; color: #111827; font-weight: 500;">${request.department || ''}</p>
                  </td>
                  <td style="padding: 4px 0;">
                    <span style="color: #6b7280; font-size: 14px;">Email</span>
                    <p style="margin: 4px 0 0; color: #111827; font-weight: 500;">${request.requesterEmail || request.employeeEmail || ''}</p>
                  </td>
                </tr>
              </table>

              <!-- Justification Card -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="background: linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%); border-radius: 16px; padding: 24px; border-left: 6px solid #667eea;">
                    <span style="color: #6b7280; font-size: 14px; display: block; margin-bottom: 8px;">📝 Justification</span>
                    <p style="margin: 0; color: #1f2937; font-size: 16px; line-height: 1.7;">${request.justification || request.emailDeactivationDetails?.remark || "No justification provided"}</p>
                  </td>
                </tr>
              </table>

              <!-- Assets Section -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="padding-bottom: 16px;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td>
                          <h2 style="margin: 0; color: #111827; font-size: 18px; font-weight: 600;">📦 Requested Assets</h2>
                          <p style="margin: 4px 0 0; color: #6b7280; font-size: 14px;">${request.selectedAssets?.length || 0} item(s) in this request</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="background: #ffffff; border: 1px solid #e5e7eb; border-radius: 16px; overflow: hidden;">
                    <table class="asset-table" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
                      <thead>
                        <tr style="background: #f9fafb;">
                          <th style="padding: 16px 12px; text-align: left; color: #374151; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Asset Name</th>
                          <th style="padding: 16px 12px; text-align: center; color: #374151; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Quantity</th>
                          <th style="padding: 16px 12px; text-align: left; color: #374151; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${assetsHtml}
                      </tbody>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Action Required Section (if pending) -->
              ${status === 'pending' ? `
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                <tr>
                  <td style="background: #eff6ff; border: 1px solid #bfdbfe; border-radius: 12px; padding: 20px;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="40" style="vertical-align: top;">
                          <span style="font-size: 24px;">🔔</span>
                        </td>
                        <td>
                          <p style="margin: 0 0 4px 0; color: #1e40af; font-weight: 600;">Action Required</p>
                          <p style="margin: 0; color: #1e3a8a; font-size: 14px;">This request requires your review and approval. Please visit the IT Requests portal to take action.</p>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>
              ` : ''}

            
              <!-- Divider -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding: 24px 0 0 0;">
                    <div style="border-top: 2px solid #e5e7eb;"></div>
                  </td>
                </tr>
              </table>

              <!-- Footer -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding-top: 24px;">
                    <p style="margin: 0 0 8px 0; color: #9ca3af; font-size: 13px;">
                      This is an automated message from the IT Requests Management System.
                    </p>
                    <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                      © ${new Date().getFullYear()} IT Department • All rights reserved
                    </p>
                  </td>
                </tr>
              </table>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    // Enhanced plain text version
    const text = `  
═══════════════════════════════════════════════════════════
IT ASSET REQUEST #${request.requestNumber}
═══════════════════════════════════════════════════════════

📊 STATUS: ${currentStatus.label} (${request.status || "Updated"})
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

📋 REQUEST OVERVIEW
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Type:          ${request.assetRequestType || "N/A"}
Submitted:     ${formatDate(request.submittedAt)}

👤 REQUESTER DETAILS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Name:          ${request.requesterName || request.firstName || ""}
ID:            ${request.requesterEmpId || request.employeeId || ""}
Department:    ${request.department || ""}
Email:         ${request.requesterEmail || request.employeeEmail || ""}

📝 JUSTIFICATION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${request.justification || request.emailDeactivationDetails?.remark || "No justification provided"}

📦 REQUESTED ASSETS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${(request.selectedAssets || []).map(a =>
      `• ${a.assetType || ''} - ${a.assetName || ''}
  Quantity: ${a.quantity || 1} | Status: ${a.status || 'pending'}`
    ).join('\n\n') || 'No assets selected'}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
To view this request online, visit:
${process.env.APP_URL || '#'}/requests/${request.requestNumber}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

This is an automated message from the IT Requests Management System.
Please do not reply directly to this email.

© ${new Date().getFullYear()} IT Department
    `;

    const mailOptions = {
      from: {
        name: "IT Requests System",
        address: process.env.EMAIL_USER
      },
      to,
      cc: ccList.join(", "),
      subject,
      html,
      text,
    };

    // Send email with promise wrapper for better error handling
    await new Promise((resolve, reject) => {
      transporter.sendMail(mailOptions, (err, info) => {
        if (err) {
          console.error(`❌ Error sending notification email for ${request.requestNumber}:`, err);
          reject(err);
        } else {
          console.log(`✅ Notification email sent for ${request.requestNumber}`, info?.messageId);
          resolve(info);
        }
      });
    });

  } catch (err) {
    console.error("❌ sendNotificationEmails error:", err);
    // Don't throw - we don't want to break the main flow if email fails
  }
}

async function sendRejectionEmail(request, reason) {
  try {
    const to = request.requesterEmail || request.employeeEmail;
    const ccList = [];
    if (request.hodDetails && request.hodDetails.email)
      ccList.push(request.hodDetails.email);
    if (
      request.itDetails &&
      request.itDetails.assignedTo &&
      request.itDetails.assignedTo.email
    )
      ccList.push(request.itDetails.assignedTo.email);

    const subject = `📋 [IT Request #${request.requestNumber}] - Request Status Update`;

    // Format date nicely
    const formatDate = (dateString) => {
      if (!dateString) return "N/A";
      const date = new Date(dateString);
      return date.toLocaleString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });
    };

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    @media only screen and (max-width: 600px) {
      .container { width: 100% !important; }
      .content { padding: 24px 20px !important; }
      .grid-2 { 
        display: block !important; 
      }
      .grid-2 td { 
        display: block !important; 
        width: 100% !important; 
        padding: 8px 0 !important;
      }
      .header-gradient { 
        padding: 32px 20px !important; 
      }
      .reason-card {
        padding: 20px !important;
      }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.5;">
  
  <!-- Main Container -->
  <table width="100%" cellpadding="0" cellspacing="0" style="background: transparent; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table class="container" width="650" cellpadding="0" cellspacing="0" style="background: #ffffff; border-radius: 24px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25); overflow: hidden;">
          
          <!-- Content Area -->
          <tr>
            <td class="content" style="padding: 40px;">
              
              <!-- Greeting -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 24px;">
                <tr>
                  <td>
                    <p style="font-size: 18px; color: #1f2937; margin: 0 0 4px 0; font-weight: 500;">Dear ${request.requesterName || request.firstName || "Valued Employee"},</p>
                    <p style="font-size: 16px; color: #4b5563; margin: 0;">We've carefully reviewed your IT asset request. Unfortunately, we were unable to approve it at this time.</p>
                  </td>
                </tr>
              </table>

              <!-- Rejection Reason Card - Enhanced Design -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="background: linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%); border-radius: 20px; padding: 28px; border: 1px solid #fecaca; box-shadow: 0 4px 6px -2px rgba(220, 38, 38, 0.1);">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="60" style="vertical-align: top;">
                          <span style="font-size: 32px; display: inline-block; background: #dc2626; width: 48px; height: 48px; line-height: 48px; text-align: center; border-radius: 16px; color: white; box-shadow: 0 4px 8px rgba(220, 38, 38, 0.2);">⚠️</span>
                        </td>
                        <td style="vertical-align: top;">
                          <h3 style="margin: 0 0 12px 0; color: #991b1b; font-size: 20px; font-weight: 600;">Reason for Decision</h3>
                          <div style="background: white; border-radius: 16px; padding: 20px; border-left: 4px solid #dc2626;">
                            <p style="margin: 0; color: #1f2937; font-size: 16px; line-height: 1.7; font-style: italic;">"${reason}"</p>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Request Summary Section -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td colspan="2" style="padding-bottom: 16px;">
                    <h2 style="margin: 0; color: #111827; font-size: 20px; font-weight: 600;">📋 Request Summary</h2>
                  </td>
                </tr>
                <tr>
                  <td style="background: #f8fafc; border-radius: 16px; padding: 24px;">
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <!-- Request Type & Department -->
                      <tr>
                        <td width="50%" style="padding: 8px 16px 8px 0;">
                          <div style="background: white; border-radius: 12px; padding: 16px; border: 1px solid #e5e7eb;">
                            <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px;">Request Type</span>
                            <span style="color: #111827; font-size: 18px; font-weight: 600;">${request.assetRequestType || 'N/A'}</span>
                          </div>
                        </td>
                        <td width="50%" style="padding: 8px 0 8px 8px;">
                          <div style="background: white; border-radius: 12px; padding: 16px; border: 1px solid #e5e7eb;">
                            <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px;">Department</span>
                            <span style="color: #111827; font-size: 18px; font-weight: 600;">${request.department || 'N/A'}</span>
                          </div>
                        </td>
                      </tr>
                      <!-- Submitted Date -->
                      <tr>
                        <td colspan="2" style="padding: 8px 0 0 0;">
                          <div style="background: white; border-radius: 12px; padding: 16px; border: 1px solid #e5e7eb;">
                            <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px;">Submitted On</span>
                            <span style="color: #111827; font-size: 16px; font-weight: 500;">${formatDate(request.submittedAt)}</span>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Requested Items (if any) -->
              ${(request.selectedAssets || []).length > 0 ? `
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="padding-bottom: 12px;">
                    <h3 style="margin: 0; color: #111827; font-size: 16px; font-weight: 600;">📦 Requested Items</h3>
                  </td>
                </tr>
                <tr>
                  <td>
                    <table width="100%" cellpadding="0" cellspacing="0" style="background: #f8fafc; border-radius: 12px; padding: 16px;">
                      ${(request.selectedAssets || []).map(a => `
                      <tr>
                        <td style="padding: 8px 0; border-bottom: 1px solid #e5e7eb;">
                          <table width="100%" cellpadding="0" cellspacing="0">
                            <tr>
                              <td>
                               
                                <span style="color: #6b7280; margin-left: 8px;">${a.assetName || ''}</span>
                              </td>
                              <td align="right">
                                <span style="background: #e5e7eb; padding: 4px 12px; border-radius: 20px; font-size: 13px; color: #374151;">Qty: ${a.quantity || 1}</span>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>
                      `).join('')}
                    </table>
                  </td>
                </tr>
              </table>
              ` : ''}

              <!-- Justification (if available) -->
              ${request.justification ? `
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="background: #f8fafc; border-radius: 16px; padding: 24px;">
                    <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px;">Justification</span>
                    <p style="margin: 0; color: #1f2937; font-size: 15px; line-height: 1.7;">${request.justification}</p>
                  </td>
                </tr>
              </table>
              ` : ''}


              <!-- Divider -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding: 24px 0 0 0;">
                    <div style="border-top: 2px solid #e5e7eb;"></div>
                  </td>
                </tr>
              </table>

              <!-- Footer -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding-top: 24px;">
                    <p style="margin: 0 0 8px 0; color: #9ca3af; font-size: 13px;">
                      This is an automated message from the IT Requests Management System.
                    </p>
                    <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                      © ${new Date().getFullYear()} IT Department • All rights reserved
                    </p>
                  </td>
                </tr>
              </table>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    // Enhanced plain text version
    const text = `
═══════════════════════════════════════════════════════════
IT ASSET REQUEST UPDATE - #${request.requestNumber}
═══════════════════════════════════════════════════════════

Dear ${request.requesterName || request.firstName || "Valued Employee"},

We've carefully reviewed your IT asset request. Unfortunately, we 
were unable to approve it at this time.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📋 REASON FOR DECISION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
"${reason}"

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📋 REQUEST SUMMARY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Type:          ${request.assetRequestType || "N/A"}
Department:    ${request.department || "N/A"}
Submitted:     ${formatDate(request.submittedAt)}

${(request.selectedAssets || []).length > 0 ? `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📦 REQUESTED ITEMS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${(request.selectedAssets || []).map(a => `• ${a.assetType || ''} - ${a.assetName || ''} (Qty: ${a.quantity || 1})`).join('\n')}
` : ''}

${request.justification ? `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📝 YOUR JUSTIFICATION
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${request.justification}
` : ''}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💡 NEXT STEPS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
If you'd like to discuss this decision or need guidance:
• Contact your HOD for clarification
• Reach out to IT Support for assistance
• Submit a new request with additional information

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
View this request online:
${process.env.APP_URL || '#'}/requests/${request.requestNumber}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

This is an automated message from the IT Requests Management System.
© ${new Date().getFullYear()} IT Department
    `;

    const mailOptions = {
      from: {
        name: "IT Requests System",
        address: process.env.EMAIL_USER
      },
      to,
      cc: ccList.join(", "),
      subject,
      html,
      text,
    };

    // Send email with promise wrapper for better error handling
    await new Promise((resolve, reject) => {
      transporter.sendMail(mailOptions, (err, info) => {
        if (err) {
          console.error(`❌ Error sending rejection email for ${request.requestNumber}:`, err);
          reject(err);
        } else {
          console.log(`✅ Rejection email sent for ${request.requestNumber}`, info?.messageId);
          resolve(info);
        }
      });
    });

  } catch (err) {
    console.error("❌ sendRejectionEmail error:", err);
    // Don't throw - we don't want to break the main flow if email fails
  }
}
async function sendITCompletionEmail(request) {
  try {
    const to = request.requesterEmail || request.employeeEmail;
    const ccList = [];
    if (request.hodDetails && request.hodDetails.email)
      ccList.push(request.hodDetails.email);
    if (
      request.itDetails &&
      request.itDetails.assignedTo &&
      request.itDetails.assignedTo.email
    )
      ccList.push(request.itDetails.assignedTo.email);

    const subject = `✨ [IT Request #${request.requestNumber}] - Successfully Completed 🎉`;

    // Format date nicely
    const formatDate = (dateString) => {
      if (!dateString) return "N/A";
      const date = new Date(dateString);
      return date.toLocaleString("en-US", {
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
      });
    };

    // Calculate completion metrics
    const totalAssets = request.selectedAssets?.length || 0;
    const uniqueTypes = [...new Set(request.selectedAssets?.map(a => a.assetType) || [])].length;

    // Generate assets table HTML with modern design
    const assetsHtml = (request.selectedAssets || []).length > 0
      ? (request.selectedAssets || [])
        .map((a, index) => `
          <tr style="${index % 2 === 0 ? 'background: #ffffff;' : 'background: #fafafa;'}">
            <td style="padding: 16px 12px; border-bottom: 1px solid #e5e7eb;">
              <div style="display: flex; align-items: center;">
                <span style="display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #10b981; margin-right: 12px;"></span>
                <div>
                  <span style="color: #6b7280; font-size: 13px;">${a.assetName || ''}</span>
                </div>
              </div>
            </td>
            <td style="padding: 16px 12px; text-align: center; border-bottom: 1px solid #e5e7eb;">
              <span style="background: #e5e7eb; padding: 4px 12px; border-radius: 20px; font-size: 14px; font-weight: 500; color: #374151;">${a.quantity || 1}</span>
            </td>
            
          </tr>
        `)
        .join("")
      : `<tr><td colspan="3" style="padding: 40px 20px; text-align: center; background: #f9fafb; border-radius: 12px;">
          <span style="font-size: 40px; display: block; margin-bottom: 12px;">📦</span>
          <p style="margin: 0; color: #6b7280; font-size: 16px;">No assets were processed in this request</p>
         </td></tr>`;

    const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    @media only screen and (max-width: 600px) {
      .container { width: 100% !important; }
      .content { padding: 24px 20px !important; }
      .stats-grid { 
        display: block !important; 
      }
      .stats-grid td { 
        display: block !important; 
        width: 100% !important; 
        padding: 8px 0 !important;
      }
      .asset-table td { 
        display: block; 
        width: 100% !important; 
        box-sizing: border-box; 
        text-align: left !important;
        padding: 12px !important;
        border-bottom: none !important;
      }
      .asset-table tr { 
        display: block; 
        margin-bottom: 16px; 
        border: 1px solid #e5e7eb; 
        border-radius: 12px; 
        padding: 8px;
      }
      .header-gradient { 
        padding: 32px 20px !important; 
      }
      .badge {
        display: inline-block !important;
        margin-top: 8px !important;
      }
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; line-height: 1.5;">
  
  <!-- Main Container -->
  <table width="100%" cellpadding="0" cellspacing="0" style="background: transparent; padding: 40px 20px;">
    <tr>
      <td align="center">
        <table class="container" width="650" cellpadding="0" cellspacing="0" style="background: #ffffff; border-radius: 24px; box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25); overflow: hidden;">

          <!-- Content Area -->
          <tr>
            <td class="content" style="padding: 40px;">
              
              <!-- Success Message -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <p style="font-size: 18px; color: #1f2937; margin: 0 0 8px 0; font-weight: 500;">Dear ${request.requesterName || request.firstName || "Valued Employee"},</p>
                    <p style="font-size: 16px; color: #4b5563; margin: 0; line-height: 1.6;">Your IT asset request has been successfully completed. </p>
                  </td>
                </tr>
              </table>

              <!-- Stats Cards -->
              <table width="100%" cellpadding="0" cellspacing="0" class="stats-grid" style="margin-bottom: 32px;">
                <tr>
                  <td width="33.33%" style="padding-right: 8px;">
                    <div style="background: linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%); border-radius: 16px; padding: 20px; text-align: center; border: 1px solid #e5e7eb;">
                      <span style="font-size: 32px; display: block; margin-bottom: 8px;">📋</span>
                      <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px;">Request Type</span>
                      <span style="color: #111827; font-size: 16px; font-weight: 600;">${request.assetRequestType || 'N/A'}</span>
                    </div>
                  </td>
                  <td width="33.33%" style="padding: 0 4px;">
                    <div style="background: linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%); border-radius: 16px; padding: 20px; text-align: center; border: 1px solid #e5e7eb;">
                      <span style="font-size: 32px; display: block; margin-bottom: 8px;">📦</span>
                      <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px;">Total Items</span>
                      <span style="color: #111827; font-size: 16px; font-weight: 600;">${totalAssets}</span>
                    </div>
                  </td>
                  <td width="33.33%" style="padding-left: 8px;">
                    <div style="background: linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%); border-radius: 16px; padding: 20px; text-align: center; border: 1px solid #e5e7eb;">
                      <span style="font-size: 32px; display: block; margin-bottom: 8px;">🔧</span>
                      <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px;">Asset Types</span>
                      <span style="color: #111827; font-size: 16px; font-weight: 600;">${uniqueTypes}</span>
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Completion Timeline Card -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="background: #ffffff; border: 1px solid #e5e7eb; border-radius: 20px; padding: 24px; box-shadow: 0 4px 6px -2px rgba(0,0,0,0.05);">
                    <h3 style="margin: 0 0 20px 0; color: #111827; font-size: 18px; font-weight: 600; display: flex; align-items: center;">
                      <span style="background: #10b981; width: 24px; height: 24px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: white; font-size: 14px; margin-right: 10px;">✓</span>
                      Completion Timeline
                    </h3>
                    
                    <table width="100%" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="50%" style="padding: 8px 16px 8px 0;">
                          <div style="background: #f9fafb; border-radius: 12px; padding: 16px;">
                            <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px;">📅 Completed On</span>
                            <span style="color: #111827; font-size: 16px; font-weight: 600;">${formatDate(request.completedAt)}</span>
                          </div>
                        </td>
                        <td width="50%" style="padding: 8px 0 8px 8px;">
                          <div style="background: #f9fafb; border-radius: 12px; padding: 16px;">
                            <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 4px;">🏢 Department</span>
                            <span style="color: #111827; font-size: 16px; font-weight: 600;">${request.department || 'N/A'}</span>
                          </div>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Assets Delivered Section -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td style="padding-bottom: 16px;">
                    <h2 style="margin: 0; color: #111827; font-size: 20px; font-weight: 600;">Assets Details</h2>
    
                  </td>
                </tr>
                <tr>
                  <td style="background: #ffffff; border: 1px solid #e5e7eb; border-radius: 20px; overflow: hidden;">
                    <table class="asset-table" width="100%" cellpadding="0" cellspacing="0" style="border-collapse: collapse;">
                      <thead>
                        <tr style="background: #f9fafb; border-bottom: 2px solid #e5e7eb;">
                          <th style="padding: 16px 12px; text-align: left; color: #374151; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Asset Details</th>
                          <th style="padding: 16px 12px; text-align: center; color: #374151; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">Quantity</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${assetsHtml}
                      </tbody>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Completion Notes (if available) -->
              ${request.itDetails?.completionNotes ? `
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom: 32px;">
                <tr>
                  <td>
                    <div style="background: linear-gradient(135deg, #f9fafb 0%, #f3f4f6 100%); border-radius: 20px; padding: 24px; border-left: 6px solid #10b981;">
                      <span style="color: #6b7280; font-size: 13px; display: block; margin-bottom: 8px; text-transform: uppercase; letter-spacing: 0.5px;">📝 Additional Notes from IT</span>
                      <p style="margin: 0; color: #1f2937; font-size: 16px; line-height: 1.7;">${request.itDetails.completionNotes}</p>
                    </div>
                  </td>
                </tr>
              </table>
              ` : ''}

              

              

              <!-- Divider -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding: 24px 0 0 0;">
                    <div style="border-top: 2px solid #e5e7eb;"></div>
                  </td>
                </tr>
              </table>

              <!-- Footer -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td align="center" style="padding-top: 24px;">
                    <p style="margin: 0 0 8px 0; color: #9ca3af; font-size: 13px;">
                      This is an automated message from the IT Requests Management System.
                    </p>
                    <p style="margin: 0; color: #9ca3af; font-size: 12px;">
                      For support, please contact the IT help desk • © ${new Date().getFullYear()} IT Department
                    </p>
                  </td>
                </tr>
              </table>

            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
    `;

    // Enhanced plain text version
    const text = `
═══════════════════════════════════════════════════════════
🎉 REQUEST COMPLETED - #${request.requestNumber}
═══════════════════════════════════════════════════════════

Dear ${request.requesterName || request.firstName || "Valued Employee"},

Great news! Your IT asset request has been successfully completed.
All requested items have been processed and are ready for you.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📋 COMPLETION SUMMARY
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Request Type:    ${request.assetRequestType || "N/A"}
Department:      ${request.department || "N/A"}
Completed On:    ${formatDate(request.completedAt)}
Total Items:     ${totalAssets}
Asset Types:     ${uniqueTypes}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📦 DELIVERED ASSETS
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${(request.selectedAssets || []).map(a =>
      `• ${a.assetType || ''} - ${a.assetName || ''}
  Quantity: ${a.quantity || 1} | Status: ✓ Delivered`
    ).join('\n\n') || 'No assets were processed'}

${request.itDetails?.completionNotes ? `
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📝 ADDITIONAL NOTES
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
${request.itDetails.completionNotes}
` : ''}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
💬 WE VALUE YOUR FEEDBACK
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Your experience matters to us. Please share your feedback:
${process.env.APP_URL || '#'}/feedback/${request.requestNumber}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
View your request online:
${process.env.APP_URL || '#'}/requests/${request.requestNumber}
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

For support, please contact the IT help desk.
This is an automated message from the IT Requests Management System.
© ${new Date().getFullYear()} IT Department
    `;

    const mailOptions = {
      from: {
        name: "IT Requests System",
        address: process.env.EMAIL_USER
      },
      to,
      cc: ccList.join(", "),
      subject,
      html,
      text,
    };

    // Send email with promise wrapper for better error handling
    await new Promise((resolve, reject) => {
      transporter.sendMail(mailOptions, (err, info) => {
        if (err) {
          console.error(`❌ Error sending completion email for ${request.requestNumber}:`, err);
          reject(err);
        } else {
          console.log(`✅ Completion email sent for ${request.requestNumber}`, info?.messageId);
          resolve(info);
        }
      });
    });

  } catch (err) {
    console.error("❌ sendITCompletionEmail error:", err);
    // Don't throw - we don't want to break the main flow if email fails
  }
}
// ================== AUDIT SCHEMA (Keep as is but enhance) ==================
const itRequestAuditSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        "REQUEST_CREATE",
        "REQUEST_UPDATE",
        "REQUEST_VIEW",
        "REQUEST_CANCEL",
        "HOD_APPROVE",
        "HOD_REJECT",
        "HOD_MODIFY",
        "IT_ASSIGN",
        "IT_PROCESS",
        "IT_COMPLETE",
        "IT_REJECT",
        "IT_MODIFY",
        "EMAIL_SENT",
        "BULK_UPDATE",
        "EXPORT",
        "SYSTEM_ACTION",
      ],
      required: true,
      index: true,
    },
    requestId: {
      type: String,
      required: true,
      index: true,
    },

    targetEmployeeId: {
      type: String,
      required: true,
    },
    targetName: {
      type: String,
      required: true,
    },
    targetDepartment: String,

    performedByEmployeeId: {
      type: String,
      required: true,
      index: true,
    },
    performedByName: {
      type: String,
      required: true,
    },
    performedByRole: [String],
    performedByDepartment: String,

    requestSnapshot: mongoose.Schema.Types.Mixed,
    changes: mongoose.Schema.Types.Mixed,

    reason: String,
    comments: String,

    ipAddress: String,
    userAgent: String,

    status: {
      type: String,
      enum: ["SUCCESS", "FAILED", "PENDING"],
      default: "SUCCESS",
    },
    errorMessage: String,

    emailInfo: {
      sentTo: String,
      emailType: String,
      emailStatus: String,
      sentAt: Date,
    },

    metadata: mongoose.Schema.Types.Mixed,

    duration: Number, // Time taken for action in ms
  },
  {
    timestamps: true,
    expires: "1y", // Auto-delete after 1 year
  },
);

// Compound indexes
itRequestAuditSchema.index({ requestId: 1, createdAt: -1 });
itRequestAuditSchema.index({ performedByEmployeeId: 1, createdAt: -1 });
itRequestAuditSchema.index({ action: 1, createdAt: -1 });
itRequestAuditSchema.index({ targetEmployeeId: 1, createdAt: -1 });
itRequestAuditSchema.index({ createdAt: 1 }, { expireAfterSeconds: 31536000 }); // 1 year TTL

const ITRequestAudit = mongoose.model("ITRequestAudit", itRequestAuditSchema);










// ================== GET APPROVED REQUESTS ==================
app.get("/api/simplified-it-requests/approved", authenticateToken, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      department,
      fromDate,
      toDate,
      search,
      sortBy = "submittedAt",
      sortOrder = "desc"
    } = req.query;

    // Build filter for approved requests
    const filter = {
      isDeleted: false,
      status: {
        $in: [
          REQUEST_STATUS.HOD_APPROVED,
          REQUEST_STATUS.IT_PENDING,
          REQUEST_STATUS.IT_COMPLETED,
          REQUEST_STATUS.COMPLETED,
          REQUEST_STATUS.APPROVED
        ]
      }
    };

    // Add department filter if provided
    if (department && department !== "all") {
      const departments = parseDepartmentFilter(department);
      if (departments.length === 1) filter.department = departments[0];
      else if (departments.length > 1) filter.department = { $in: departments };
    }

    // Date range filter
    if (fromDate || toDate) {
      filter.submittedAt = {};
      if (fromDate) filter.submittedAt.$gte = new Date(fromDate);
      if (toDate) filter.submittedAt.$lte = new Date(toDate);
    }

    // Text search
    if (search) {
      filter.$text = { $search: search };
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Build sort
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    // Execute queries
    const [requests, total] = await Promise.all([
      SimplifiedITRequest.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .populate("approvalHistory"),
      SimplifiedITRequest.countDocuments(filter)
    ]);

    // Format response
    const formattedRequests = requests.map((req) => ({
      _id: req._id,
      requestId: req.requestNumber,
      requestNumber: req.requestNumber,
      employeeId: req.employeeId,
      firstName: req.firstName,
      lastName: req.lastName,
      department: req.department,
      assetRequestType: req.assetRequestType,
      currentStatus: req.status,
      status: req.status,
      priority: req.priority,
      urgency: req.urgency,
      submittedAt: req.submittedAt,
      approvedAt: req.hodActionAt || req.itActionAt,
      selectedAssets: req.selectedAssets,
      approvalHistory: req.approvalHistory,
      hodDetails: req.hodDetails,
      itDetails: req.itDetails
    }));

    res.json({
      success: true,
      data: formattedRequests,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });

  } catch (err) {
    console.error("Error fetching approved requests:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== GET REQUESTS RAISED BY USER ==================
app.get("/api/simplified-it-requests/user/:employeeId", authenticateToken, async (req, res) => {
  try {
    const { employeeId } = req.params;
    const {
      page = 1,
      limit = 10,
      status,
      fromDate,
      toDate,
      sortBy = "submittedAt",
      sortOrder = "desc"
    } = req.query;

    // Verify that the requesting user has permission to view these requests
    // Either the user is viewing their own requests, or is an admin/HOD
    const requestingUser = req.user;
    const isOwnRequests = requestingUser.employeeId === employeeId;
    const isAdminOrHOD = requestingUser.roles?.some(role =>
      /admin|head|hod/i.test(role)
    );

    if (!isOwnRequests && !isAdminOrHOD) {
      return res.status(403).json({
        error: "You don't have permission to view these requests"
      });
    }

    // Build filter for user's requests
    const filter = {
      isDeleted: false,
      $or: [
        { employeeId: employeeId },
        { requesterEmpId: employeeId }
      ]
    };

    // Add status filter if provided
    if (status && status !== "all") {
      filter.status = status;
    }

    // Date range filter
    if (fromDate || toDate) {
      filter.submittedAt = {};
      if (fromDate) filter.submittedAt.$gte = new Date(fromDate);
      if (toDate) filter.submittedAt.$lte = new Date(toDate);
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Build sort
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    // Execute queries
    const [requests, total] = await Promise.all([
      SimplifiedITRequest.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .populate("approvalHistory"),
      SimplifiedITRequest.countDocuments(filter)
    ]);

    // Get statistics for user's requests
    const stats = await SimplifiedITRequest.aggregate([
      {
        $match: {
          $or: [
            { employeeId: employeeId },
            { requesterEmpId: employeeId }
          ],
          isDeleted: false
        }
      },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 }
        }
      }
    ]);

    // Format statistics
    const statsByStatus = {};
    stats.forEach(stat => {
      statsByStatus[stat._id] = stat.count;
    });

    // Format response
    const formattedRequests = requests.map((req) => ({
      _id: req._id,
      requestId: req.requestNumber,
      requestNumber: req.requestNumber,
      employeeId: req.employeeId,
      firstName: req.firstName,
      lastName: req.lastName,
      department: req.department,
      assetRequestType: req.assetRequestType,
      currentStatus: req.status,
      status: req.status,
      statusDisplay: req.getDisplayStatus ? req.getDisplayStatus() : req.status,
      priority: req.priority,
      urgency: req.urgency,
      justification: req.justification,
      submittedAt: req.submittedAt,
      selectedAssets: req.selectedAssets,
      assetCount: req.selectedAssets?.length || 0,
      approvalHistory: req.approvalHistory,
      hodDetails: req.hodDetails,
      itDetails: req.itDetails,
      canBeModified: req.canBeModified ? req.canBeModified(requestingUser) : false,
      isOverdue: req.isOverdue,
      slaDueDate: req.slaDueDate,
      completedAt: req.completedAt,
      closedAt: req.closedAt
    }));

    res.json({
      success: true,
      data: formattedRequests,
      stats: {
        total,
        byStatus: statsByStatus,
        pending: statsByStatus[REQUEST_STATUS.PENDING_HOD] || 0,
        approved: (statsByStatus[REQUEST_STATUS.HOD_APPROVED] || 0) +
          (statsByStatus[REQUEST_STATUS.IT_PENDING] || 0),
        completed: (statsByStatus[REQUEST_STATUS.IT_COMPLETED] || 0) +
          (statsByStatus[REQUEST_STATUS.COMPLETED] || 0),
        rejected: (statsByStatus[REQUEST_STATUS.HOD_REJECTED] || 0) +
          (statsByStatus[REQUEST_STATUS.IT_REJECTED] || 0) +
          (statsByStatus[REQUEST_STATUS.DECLINED] || 0)
      },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });

  } catch (err) {
    console.error("Error fetching user requests:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== GET CURRENT USER'S REQUESTS ==================
app.get("/api/simplified-it-requests/my-requests", authenticateToken, async (req, res) => {
  try {
    const user = req.user;

    if (!user || !user.employeeId) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    // Redirect to the user-specific endpoint
    req.params.employeeId = user.employeeId;

    // Call the function or forward to the existing endpoint
    // Option 1: Forward to the existing endpoint
    const response = await new Promise((resolve, reject) => {
      const mockRes = {
        json: resolve,
        status: (code) => ({
          json: (data) => reject({ status: code, data })
        })
      };

      // You can either duplicate the logic here or use the function
      // For simplicity, I'll include the logic directly
    });

    // Alternative: Use the same logic as the user endpoint
    const {
      page = 1,
      limit = 10,
      status,
      fromDate,
      toDate,
      sortBy = "submittedAt",
      sortOrder = "desc"
    } = req.query;

    const filter = {
      isDeleted: false,
      $or: [
        { employeeId: user.employeeId },
        { requesterEmpId: user.employeeId }
      ]
    };

    if (status && status !== "all") {
      filter.status = status;
    }

    if (fromDate || toDate) {
      filter.submittedAt = {};
      if (fromDate) filter.submittedAt.$gte = new Date(fromDate);
      if (toDate) filter.submittedAt.$lte = new Date(toDate);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    const [requests, total] = await Promise.all([
      SimplifiedITRequest.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .populate("approvalHistory"),
      SimplifiedITRequest.countDocuments(filter)
    ]);

    // Get counts for quick stats
    const pendingCount = await SimplifiedITRequest.countDocuments({
      $or: [
        { employeeId: user.employeeId },
        { requesterEmpId: user.employeeId }
      ],
      status: REQUEST_STATUS.PENDING_HOD,
      isDeleted: false
    });

    const inProgressCount = await SimplifiedITRequest.countDocuments({
      $or: [
        { employeeId: user.employeeId },
        { requesterEmpId: user.employeeId }
      ],
      status: { $in: [REQUEST_STATUS.HOD_APPROVED, REQUEST_STATUS.IT_PENDING] },
      isDeleted: false
    });

    const completedCount = await SimplifiedITRequest.countDocuments({
      $or: [
        { employeeId: user.employeeId },
        { requesterEmpId: user.employeeId }
      ],
      status: { $in: [REQUEST_STATUS.IT_COMPLETED, REQUEST_STATUS.COMPLETED] },
      isDeleted: false
    });

    const formattedRequests = requests.map((req) => ({
      _id: req._id,
      requestId: req.requestNumber,
      requestNumber: req.requestNumber,
      employeeId: req.employeeId,
      firstName: req.firstName,
      lastName: req.lastName,
      department: req.department,
      assetRequestType: req.assetRequestType,
      currentStatus: req.status,
      status: req.status,
      statusDisplay: req.getDisplayStatus ? req.getDisplayStatus() : req.status,
      priority: req.priority,
      urgency: req.urgency,
      justification: req.justification,
      submittedAt: req.submittedAt,
      selectedAssets: req.selectedAssets,
      assetCount: req.selectedAssets?.length || 0,
      approvalHistory: req.approvalHistory,
      hodDetails: req.hodDetails,
      itDetails: req.itDetails,
      canBeModified: req.canBeModified ? req.canBeModified(user) : false,
      isOverdue: req.isOverdue,
      slaDueDate: req.slaDueDate
    }));

    res.json({
      success: true,
      data: formattedRequests,
      summary: {
        total,
        pending: pendingCount,
        inProgress: inProgressCount,
        completed: completedCount
      },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });

  } catch (err) {
    console.error("Error fetching current user's requests:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== GET APPROVED REQUESTS BY USER ==================
app.get("/api/simplified-it-requests/user/:employeeId/approved", authenticateToken, async (req, res) => {
  try {
    const { employeeId } = req.params;
    const {
      page = 1,
      limit = 10,
      fromDate,
      toDate,
      sortBy = "hodActionAt",
      sortOrder = "desc"
    } = req.query;

    // Verify permissions
    const requestingUser = req.user;
    const isOwnRequests = requestingUser.employeeId === employeeId;
    const isAdminOrHOD = requestingUser.roles?.some(role =>
      /admin|head|hod/i.test(role)
    );

    if (!isOwnRequests && !isAdminOrHOD) {
      return res.status(403).json({
        error: "You don't have permission to view these requests"
      });
    }

    // Build filter for user's approved requests
    const filter = {
      isDeleted: false,
      $or: [
        { employeeId: employeeId },
        { requesterEmpId: employeeId }
      ],
      status: {
        $in: [
          REQUEST_STATUS.HOD_APPROVED,
          REQUEST_STATUS.IT_PENDING,
          REQUEST_STATUS.IT_COMPLETED,
          REQUEST_STATUS.COMPLETED,
          REQUEST_STATUS.APPROVED
        ]
      }
    };

    if (fromDate || toDate) {
      filter.hodActionAt = {};
      if (fromDate) filter.hodActionAt.$gte = new Date(fromDate);
      if (toDate) filter.hodActionAt.$lte = new Date(toDate);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    const [requests, total] = await Promise.all([
      SimplifiedITRequest.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit)),
      SimplifiedITRequest.countDocuments(filter)
    ]);

    res.json({
      success: true,
      data: requests,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });

  } catch (err) {
    console.error("Error fetching user's approved requests:", err);
    res.status(500).json({ error: err.message });
  }
});


// ================== GET CURRENT USER'S APPROVED REQUESTS ==================
app.get("/api/simplified-it-requests/my-approved-requests", authenticateToken, async (req, res) => {
  try {
    const user = req.user;

    if (!user || !user.employeeId) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const {
      page = 1,
      limit = 10,
      fromDate,
      toDate,
      requestType,
      sortBy = "hodActionAt",
      sortOrder = "desc"
    } = req.query;

    // Build filter for current user's approved requests
    const filter = {
      isDeleted: false,
      $or: [
        { employeeId: user.employeeId },
        { requesterEmpId: user.employeeId }
      ],
      status: {
        $in: [
          REQUEST_STATUS.HOD_APPROVED,
          REQUEST_STATUS.IT_PENDING,
          REQUEST_STATUS.IT_COMPLETED,
          REQUEST_STATUS.COMPLETED,
          REQUEST_STATUS.APPROVED
        ]
      }
    };

    // Filter by request type if specified
    if (requestType && requestType !== "all") {
      filter.assetRequestType = requestType;
    }

    // Date range filter (using approval date)
    if (fromDate || toDate) {
      filter.hodActionAt = {};
      if (fromDate) filter.hodActionAt.$gte = new Date(fromDate);
      if (toDate) filter.hodActionAt.$lte = new Date(toDate);
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    // Build sort
    const sort = {};
    sort[sortBy] = sortOrder === "desc" ? -1 : 1;

    // Execute queries
    const [requests, total] = await Promise.all([
      SimplifiedITRequest.find(filter)
        .sort(sort)
        .skip(skip)
        .limit(parseInt(limit))
        .populate("approvalHistory"),
      SimplifiedITRequest.countDocuments(filter)
    ]);

    // Get statistics for user's approved requests
    const stats = await SimplifiedITRequest.aggregate([
      {
        $match: {
          $or: [
            { employeeId: user.employeeId },
            { requesterEmpId: user.employeeId }
          ],
          status: {
            $in: [
              REQUEST_STATUS.HOD_APPROVED,
              REQUEST_STATUS.IT_PENDING,
              REQUEST_STATUS.IT_COMPLETED,
              REQUEST_STATUS.COMPLETED,
              REQUEST_STATUS.APPROVED
            ]
          },
          isDeleted: false
        }
      },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 }
        }
      }
    ]);

    // Get request type distribution
    const typeStats = await SimplifiedITRequest.aggregate([
      {
        $match: {
          $or: [
            { employeeId: user.employeeId },
            { requesterEmpId: user.employeeId }
          ],
          status: {
            $in: [
              REQUEST_STATUS.HOD_APPROVED,
              REQUEST_STATUS.IT_PENDING,
              REQUEST_STATUS.IT_COMPLETED,
              REQUEST_STATUS.COMPLETED,
              REQUEST_STATUS.APPROVED
            ]
          },
          isDeleted: false
        }
      },
      {
        $group: {
          _id: "$assetRequestType",
          count: { $sum: 1 }
        }
      }
    ]);

    // Format statistics
    const statsByStatus = {};
    stats.forEach(stat => {
      statsByStatus[stat._id] = stat.count;
    });

    const statsByType = {};
    typeStats.forEach(stat => {
      statsByType[stat._id] = stat.count;
    });

    // Format the response
    const formattedRequests = requests.map((req) => ({
      _id: req._id,
      requestId: req.requestNumber,
      requestNumber: req.requestNumber,
      employeeId: req.employeeId,
      firstName: req.firstName,
      lastName: req.lastName,
      fullName: req.fullName,
      department: req.department,
      designation: req.designation,
      assetRequestType: req.assetRequestType,
      requestTypeDisplay: getRequestTypeDisplay(req.assetRequestType),
      currentStatus: req.status,
      status: req.status,
      statusDisplay: req.getDisplayStatus ? req.getDisplayStatus() : req.status,
      priority: req.priority,
      urgency: req.urgency,
      justification: req.justification,
      submittedAt: req.submittedAt,
      approvedAt: req.hodActionAt || req.itActionAt,
      selectedAssets: req.selectedAssets,
      assetCount: req.selectedAssets?.length || 0,

      // Approval details
      approvedBy: req.hodDetails?.name || "HOD",
      hodComments: req.hodDetails?.comments,
      hodActionAt: req.hodDetails?.actionAt,

      // IT details if processed
      itDetails: req.itDetails ? {
        assignedTo: req.itDetails.assignedTo?.name,
        assignedAt: req.itDetails.assignedAt,
        actionAt: req.itDetails.actionAt,
        estimatedCompletionDate: req.itDetails.estimatedCompletionDate,
        completionNotes: req.itDetails.completionNotes
      } : null,

      // Status flags
      isCompleted: [REQUEST_STATUS.IT_COMPLETED, REQUEST_STATUS.COMPLETED].includes(req.status),
      isInProgress: req.status === REQUEST_STATUS.IT_PENDING,
      isOverdue: req.isOverdue,

      // Timelines
      slaDueDate: req.slaDueDate,
      completedAt: req.completedAt,
      turnaroundTime: req.turnaroundTimeInHours ?
        `${Math.round(req.turnaroundTimeInHours * 10) / 10} hours` : null,

      // History
      approvalHistory: req.approvalHistory?.slice(-3) // Last 3 history items
    }));

    // Calculate summary metrics
    const totalApproved = total;
    const completedCount = (statsByStatus[REQUEST_STATUS.IT_COMPLETED] || 0) +
      (statsByStatus[REQUEST_STATUS.COMPLETED] || 0);
    const inProgressCount = statsByStatus[REQUEST_STATUS.IT_PENDING] || 0;
    const pendingITCount = statsByStatus[REQUEST_STATUS.HOD_APPROVED] || 0;

    res.json({
      success: true,
      data: formattedRequests,
      summary: {
        totalApproved,
        completed: completedCount,
        inProgress: inProgressCount,
        pendingIT: pendingITCount,
        completionRate: totalApproved > 0 ?
          Math.round((completedCount / totalApproved) * 100) : 0
      },
      stats: {
        byStatus: statsByStatus,
        byRequestType: statsByType
      },
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit))
      }
    });

  } catch (err) {
    console.error("Error fetching current user's approved requests:", err);
    res.status(500).json({ error: err.message });
  }
});

// ================== GET CURRENT USER'S APPROVED REQUESTS SUMMARY ==================
app.get("/api/simplified-it-requests/my-approved-requests/summary", authenticateToken, async (req, res) => {
  try {
    const user = req.user;

    if (!user || !user.employeeId) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    // Get quick counts for dashboard/widget
    const [totalApproved, completedCount, inProgressCount, recentApprovals] = await Promise.all([
      // Total approved requests
      SimplifiedITRequest.countDocuments({
        $or: [
          { employeeId: user.employeeId },
          { requesterEmpId: user.employeeId }
        ],
        status: {
          $in: [
            REQUEST_STATUS.HOD_APPROVED,
            REQUEST_STATUS.IT_PENDING,
            REQUEST_STATUS.IT_COMPLETED,
            REQUEST_STATUS.COMPLETED,
            REQUEST_STATUS.APPROVED
          ]
        },
        isDeleted: false
      }),

      // Completed requests
      SimplifiedITRequest.countDocuments({
        $or: [
          { employeeId: user.employeeId },
          { requesterEmpId: user.employeeId }
        ],
        status: { $in: [REQUEST_STATUS.IT_COMPLETED, REQUEST_STATUS.COMPLETED] },
        isDeleted: false
      }),

      // In progress requests
      SimplifiedITRequest.countDocuments({
        $or: [
          { employeeId: user.employeeId },
          { requesterEmpId: user.employeeId }
        ],
        status: REQUEST_STATUS.IT_PENDING,
        isDeleted: false
      }),

      // Recent 5 approved requests
      SimplifiedITRequest.find({
        $or: [
          { employeeId: user.employeeId },
          { requesterEmpId: user.employeeId }
        ],
        status: {
          $in: [
            REQUEST_STATUS.HOD_APPROVED,
            REQUEST_STATUS.IT_PENDING,
            REQUEST_STATUS.IT_COMPLETED,
            REQUEST_STATUS.COMPLETED,
            REQUEST_STATUS.APPROVED
          ]
        },
        isDeleted: false
      })
        .sort({ hodActionAt: -1 })
        .limit(5)
        .select('requestNumber assetRequestType status hodActionAt submittedAt selectedAssets')
    ]);

    // Format recent approvals
    const recent = recentApprovals.map(req => ({
      requestNumber: req.requestNumber,
      type: req.assetRequestType,
      status: req.status,
      statusDisplay: req.getDisplayStatus ? req.getDisplayStatus() : req.status,
      approvedAt: req.hodActionAt,
      submittedAt: req.submittedAt,
      assetCount: req.selectedAssets?.length || 0
    }));

    res.json({
      success: true,
      data: {
        totalApproved,
        completed: completedCount,
        inProgress: inProgressCount,
        pendingCompletion: totalApproved - completedCount,
        recentApprovals: recent
      }
    });

  } catch (err) {
    console.error("Error fetching approved requests summary:", err);
    res.status(500).json({ error: err.message });
  }
});






// ==========================================
// NEWS API ROUTES (Existing - Keep as is)
// ==========================================
app.get('/api/news', (req, res) => {
  try {
    const news = readDB('news.json');
    // Sort by createdAt in descending order (newest first)
    const sortedNews = news.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(sortedNews);
  } catch (error) {
    console.error('Error fetching news:', error);
    res.status(500).json({ error: 'Failed to fetch news' });
  }
});

app.get('/api/news/:id', (req, res) => {
  try {
    const news = readDB('news.json');
    const item = news.find(n => n._id === req.params.id);

    if (!item) {
      return res.status(404).json({ error: 'News not found' });
    }

    res.json(item);
  } catch (error) {
    console.error('Error fetching news:', error);
    res.status(500).json({ error: 'Failed to fetch news' });
  }
});

app.post('/api/news', upload.array('files', 10), (req, res) => {
  try {
    const news = readDB('news.json');

    const files = req.files ? req.files.map(file => ({
      originalName: file.originalname,
      path: `/uploads/news/${file.filename}`,
      fileType: file.mimetype.startsWith('image/') ? 'image' :
        file.mimetype === 'application/pdf' ? 'pdf' : 'document',
      size: file.size
    })) : [];

    const newNews = {
      _id: generateId(),
      title: req.body.title,
      content: req.body.content,
      category: req.body.category || 'general',
      imageUrls: [],
      files: files,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      author: req.body.author || 'Admin'
    };

    news.push(newNews);
    writeDB('news.json', news);

    res.status(201).json(newNews);
  } catch (error) {
    console.error('Error creating news:', error);
    res.status(500).json({ error: 'Failed to create news' });
  }
});

app.put('/api/news/:id', upload.array('files', 10), (req, res) => {
  try {
    const news = readDB('news.json');
    const index = news.findIndex(n => n._id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'News not found' });
    }

    const newFiles = req.files ? req.files.map(file => ({
      originalName: file.originalname,
      path: `/uploads/news/${file.filename}`,
      fileType: file.mimetype.startsWith('image/') ? 'image' :
        file.mimetype === 'application/pdf' ? 'pdf' : 'document',
      size: file.size
    })) : [];

    const updatedNews = {
      ...news[index],
      title: req.body.title || news[index].title,
      content: req.body.content || news[index].content,
      category: req.body.category || news[index].category,
      updatedAt: new Date().toISOString(),
      files: [...news[index].files, ...newFiles]
    };

    news[index] = updatedNews;
    writeDB('news.json', news);

    res.json(updatedNews);
  } catch (error) {
    console.error('Error updating news:', error);
    res.status(500).json({ error: 'Failed to update news' });
  }
});

app.delete('/api/news/:id', (req, res) => {
  try {
    let news = readDB('news.json');
    const item = news.find(n => n._id === req.params.id);

    if (!item) {
      return res.status(404).json({ error: 'News not found' });
    }

    // Delete associated files
    if (item.files) {
      item.files.forEach(file => {
        const filePath = path.join(__dirname, file.path);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      });
    }

    news = news.filter(n => n._id !== req.params.id);
    writeDB('news.json', news);

    res.json({ message: 'News deleted successfully' });
  } catch (error) {
    console.error('Error deleting news:', error);
    res.status(500).json({ error: 'Failed to delete news' });
  }
});

// ==========================================
// BIRTHDAYS API ROUTES (Existing)
// ==========================================
app.get('/api/birthdays', (req, res) => {
  try {
    const birthdays = readDB('birthdays.json');
    res.json(birthdays);
  } catch (error) {
    console.error('Error fetching birthdays:', error);
    res.status(500).json({ error: 'Failed to fetch birthdays' });
  }
});

app.post('/api/birthdays', (req, res) => {
  try {
    const birthdays = readDB('birthdays.json');

    const newBirthday = {
      _id: generateId(),
      name: req.body.name,
      employeeId: req.body.employeeId,
      department: req.body.department,
      birthday: req.body.birthday,
      createdAt: new Date().toISOString()
    };

    birthdays.push(newBirthday);
    writeDB('birthdays.json', birthdays);

    res.status(201).json(newBirthday);
  } catch (error) {
    console.error('Error creating birthday:', error);
    res.status(500).json({ error: 'Failed to create birthday' });
  }
});


// ==========================================
// ANNOUNCEMENTS API ROUTES
// ==========================================
app.get('/api/announcements', (req, res) => {
  try {
    const announcements = readDB('announcements.json');
    // Filter active announcements and sort by date
    const active = announcements
      .filter(a => a.status === 'active')
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(active);
  } catch (error) {
    console.error('Error fetching announcements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
});

app.get('/api/announcements/all', (req, res) => {
  try {
    const announcements = readDB('announcements.json');
    const sorted = announcements.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    res.json(sorted);
  } catch (error) {
    console.error('Error fetching all announcements:', error);
    res.status(500).json({ error: 'Failed to fetch announcements' });
  }
});

app.get('/api/announcements/:id', (req, res) => {
  try {
    const announcements = readDB('announcements.json');
    const announcement = announcements.find(a => a._id === req.params.id);

    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    res.json(announcement);
  } catch (error) {
    console.error('Error fetching announcement:', error);
    res.status(500).json({ error: 'Failed to fetch announcement' });
  }
});

app.post('/api/announcements', upload.single('image'), (req, res) => {
  try {
    const announcements = readDB('announcements.json');

    const newAnnouncement = {
      _id: generateId(),
      title: req.body.title,
      content: req.body.content,
      priority: req.body.priority || 'normal',
      status: req.body.status || 'active',
      image: req.file ? `/uploads/announcements/${req.file.filename}` : null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      expiresAt: req.body.expiresAt || null,
      createdBy: req.body.createdBy || 'Admin'
    };

    announcements.push(newAnnouncement);
    writeDB('announcements.json', announcements);

    res.status(201).json(newAnnouncement);
  } catch (error) {
    console.error('Error creating announcement:', error);
    res.status(500).json({ error: 'Failed to create announcement' });
  }
});

app.put('/api/announcements/:id', upload.single('image'), (req, res) => {
  try {
    const announcements = readDB('announcements.json');
    const index = announcements.findIndex(a => a._id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    const updatedAnnouncement = {
      ...announcements[index],
      title: req.body.title || announcements[index].title,
      content: req.body.content || announcements[index].content,
      priority: req.body.priority || announcements[index].priority,
      status: req.body.status || announcements[index].status,
      expiresAt: req.body.expiresAt || announcements[index].expiresAt,
      updatedAt: new Date().toISOString()
    };

    // Handle image update
    if (req.file) {
      // Delete old image if exists
      if (announcements[index].image) {
        const oldImagePath = path.join(__dirname, announcements[index].image);
        if (fs.existsSync(oldImagePath)) {
          fs.unlinkSync(oldImagePath);
        }
      }
      updatedAnnouncement.image = `/uploads/announcements/${req.file.filename}`;
    }

    announcements[index] = updatedAnnouncement;
    writeDB('announcements.json', announcements);

    res.json(updatedAnnouncement);
  } catch (error) {
    console.error('Error updating announcement:', error);
    res.status(500).json({ error: 'Failed to update announcement' });
  }
});

app.delete('/api/announcements/:id', (req, res) => {
  try {
    let announcements = readDB('announcements.json');
    const announcement = announcements.find(a => a._id === req.params.id);

    if (!announcement) {
      return res.status(404).json({ error: 'Announcement not found' });
    }

    // Delete associated image
    if (announcement.image) {
      const imagePath = path.join(__dirname, announcement.image);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }

    announcements = announcements.filter(a => a._id !== req.params.id);
    writeDB('announcements.json', announcements);

    res.json({ message: 'Announcement deleted successfully' });
  } catch (error) {
    console.error('Error deleting announcement:', error);
    res.status(500).json({ error: 'Failed to delete announcement' });
  }
});

// ==========================================
// NEW JOINERS API ROUTES
// ==========================================
app.get('/api/new-joiners', (req, res) => {
  try {
    const joiners = readDB('newJoiners.json');
    // Only return active joiners, sorted by joining date (most recent first)
    const active = joiners
      .filter(j => j.status === 'active')
      .sort((a, b) => new Date(b.joiningDate) - new Date(a.joiningDate));
    res.json(active);
  } catch (error) {
    console.error('Error fetching new joiners:', error);
    res.status(500).json({ error: 'Failed to fetch new joiners' });
  }
});

app.get('/api/new-joiners/all', (req, res) => {
  try {
    const joiners = readDB('newJoiners.json');
    const sorted = joiners.sort((a, b) => new Date(b.joiningDate) - new Date(a.joiningDate));
    res.json(sorted);
  } catch (error) {
    console.error('Error fetching all joiners:', error);
    res.status(500).json({ error: 'Failed to fetch new joiners' });
  }
});

app.get('/api/new-joiners/:id', (req, res) => {
  try {
    const joiners = readDB('newJoiners.json');
    const joiner = joiners.find(j => j._id === req.params.id);

    if (!joiner) {
      return res.status(404).json({ error: 'Joiner not found' });
    }

    res.json(joiner);
  } catch (error) {
    console.error('Error fetching joiner:', error);
    res.status(500).json({ error: 'Failed to fetch joiner' });
  }
});

app.post('/api/new-joiners', upload.single('photo'), (req, res) => {
  try {
    const joiners = readDB('newJoiners.json');

    const newJoiner = {
      _id: generateId(),
      name: req.body.name,
      employeeId: req.body.employeeId,
      department: req.body.department,
      designation: req.body.designation,
      email: req.body.email || '',
      phone: req.body.phone || '',
      joiningDate: req.body.joiningDate,
      photo: req.file ? `/uploads/joiners/${req.file.filename}` : null,
      bio: req.body.bio || '',
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    joiners.push(newJoiner);
    writeDB('newJoiners.json', joiners);

    res.status(201).json(newJoiner);
  } catch (error) {
    console.error('Error creating joiner:', error);
    res.status(500).json({ error: 'Failed to add new joiner' });
  }
});

app.put('/api/new-joiners/:id', upload.single('photo'), (req, res) => {
  try {
    const joiners = readDB('newJoiners.json');
    const index = joiners.findIndex(j => j._id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Joiner not found' });
    }

    const updatedJoiner = {
      ...joiners[index],
      name: req.body.name || joiners[index].name,
      employeeId: req.body.employeeId || joiners[index].employeeId,
      department: req.body.department || joiners[index].department,
      designation: req.body.designation || joiners[index].designation,
      email: req.body.email || joiners[index].email,
      phone: req.body.phone || joiners[index].phone,
      joiningDate: req.body.joiningDate || joiners[index].joiningDate,
      bio: req.body.bio || joiners[index].bio,
      status: req.body.status || joiners[index].status,
      updatedAt: new Date().toISOString()
    };

    // Handle photo update
    if (req.file) {
      // Delete old photo if exists
      if (joiners[index].photo) {
        const oldPhotoPath = path.join(__dirname, joiners[index].photo);
        if (fs.existsSync(oldPhotoPath)) {
          fs.unlinkSync(oldPhotoPath);
        }
      }
      updatedJoiner.photo = `/uploads/joiners/${req.file.filename}`;
    }

    joiners[index] = updatedJoiner;
    writeDB('newJoiners.json', joiners);

    res.json(updatedJoiner);
  } catch (error) {
    console.error('Error updating joiner:', error);
    res.status(500).json({ error: 'Failed to update joiner' });
  }
});

app.delete('/api/new-joiners/:id', (req, res) => {
  try {
    let joiners = readDB('newJoiners.json');
    const joiner = joiners.find(j => j._id === req.params.id);

    if (!joiner) {
      return res.status(404).json({ error: 'Joiner not found' });
    }

    // Delete associated photo
    if (joiner.photo) {
      const photoPath = path.join(__dirname, joiner.photo);
      if (fs.existsSync(photoPath)) {
        fs.unlinkSync(photoPath);
      }
    }

    joiners = joiners.filter(j => j._id !== req.params.id);
    writeDB('newJoiners.json', joiners);

    res.json({ message: 'Joiner deleted successfully' });
  } catch (error) {
    console.error('Error deleting joiner:', error);
    res.status(500).json({ error: 'Failed to delete joiner' });
  }
});

// ==========================================
// EVENTS API ROUTES
// ==========================================
app.get('/api/events', (req, res) => {
  try {
    const events = readDB('events.json');
    const now = new Date();

    // Return upcoming and ongoing events, sorted by date
    const upcoming = events
      .filter(e => new Date(e.date) >= now.setHours(0, 0, 0, 0) || e.status === 'ongoing')
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    res.json(upcoming);
  } catch (error) {
    console.error('Error fetching events:', error);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

app.get('/api/events/all', (req, res) => {
  try {
    const events = readDB('events.json');
    const sorted = events.sort((a, b) => new Date(b.date) - new Date(a.date));
    res.json(sorted);
  } catch (error) {
    console.error('Error fetching all events:', error);
    res.status(500).json({ error: 'Failed to fetch events' });
  }
});

app.get('/api/events/:id', (req, res) => {
  try {
    const events = readDB('events.json');
    const event = events.find(e => e._id === req.params.id);

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    res.json(event);
  } catch (error) {
    console.error('Error fetching event:', error);
    res.status(500).json({ error: 'Failed to fetch event' });
  }
});

app.post('/api/events', upload.single('image'), (req, res) => {
  try {
    const events = readDB('events.json');

    const newEvent = {
      _id: generateId(),
      title: req.body.title,
      description: req.body.description || '',
      date: req.body.date,
      time: req.body.time,
      location: req.body.location,
      organizer: req.body.organizer || '',
      type: req.body.type || 'general',
      image: req.file ? `/uploads/events/${req.file.filename}` : null,
      status: 'upcoming',
      attendees: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    events.push(newEvent);
    writeDB('events.json', events);

    res.status(201).json(newEvent);
  } catch (error) {
    console.error('Error creating event:', error);
    res.status(500).json({ error: 'Failed to create event' });
  }
});

app.put('/api/events/:id', upload.single('image'), (req, res) => {
  try {
    const events = readDB('events.json');
    const index = events.findIndex(e => e._id === req.params.id);

    if (index === -1) {
      return res.status(404).json({ error: 'Event not found' });
    }

    const updatedEvent = {
      ...events[index],
      title: req.body.title || events[index].title,
      description: req.body.description || events[index].description,
      date: req.body.date || events[index].date,
      time: req.body.time || events[index].time,
      location: req.body.location || events[index].location,
      organizer: req.body.organizer || events[index].organizer,
      type: req.body.type || events[index].type,
      status: req.body.status || events[index].status,
      updatedAt: new Date().toISOString()
    };

    // Handle image update
    if (req.file) {
      // Delete old image if exists
      if (events[index].image) {
        const oldImagePath = path.join(__dirname, events[index].image);
        if (fs.existsSync(oldImagePath)) {
          fs.unlinkSync(oldImagePath);
        }
      }
      updatedEvent.image = `/uploads/events/${req.file.filename}`;
    }

    events[index] = updatedEvent;
    writeDB('events.json', events);

    res.json(updatedEvent);
  } catch (error) {
    console.error('Error updating event:', error);
    res.status(500).json({ error: 'Failed to update event' });
  }
});

app.delete('/api/events/:id', (req, res) => {
  try {
    let events = readDB('events.json');
    const event = events.find(e => e._id === req.params.id);

    if (!event) {
      return res.status(404).json({ error: 'Event not found' });
    }

    // Delete associated image
    if (event.image) {
      const imagePath = path.join(__dirname, event.image);
      if (fs.existsSync(imagePath)) {
        fs.unlinkSync(imagePath);
      }
    }

    events = events.filter(e => e._id !== req.params.id);
    writeDB('events.json', events);

    res.json({ message: 'Event deleted successfully' });
  } catch (error) {
    console.error('Error deleting event:', error);
    res.status(500).json({ error: 'Failed to delete event' });
  }
});


// Helper function to display request type
function getRequestTypeDisplay(type) {
  const typeMap = {
    'new': 'New Asset Request',
    'replacement': 'Asset Replacement',
    'assetDeactivation': 'Asset Deactivation',
    'emailDeactivation': 'Email Deactivation',
    'transfer': 'Asset Transfer'
  };
  return typeMap[type] || type;
}

// ✅ Correct path to frontend/build
app.use(express.static(path.join(__dirname, "../frontend/build")));

// ✅ Catch-all route to serve index.html for React Router
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "../frontend/build/index.html"));
});

// ====== Start server ======
httpsServer.listen(process.env.PORT || 5050, "0.0.0.0", () => {
  const port = process.env.PORT || 5050;
  console.log(`✅ Server running at https://01-30225:${port}`);
});
