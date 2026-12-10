import React, { useEffect, useMemo, useRef, useState } from "react";
import { io } from "socket.io-client";
import axios from "axios";
import { Send, User } from "lucide-react";
import "./Chat.css";
import { toast, ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

export default function ChatPrivate({
  apiBase = "https://apodashboard:5050",
  socketUrl = "https://apodashboard:5050",
}) {
  const [token] = useState(() => sessionStorage.getItem("token") || "");
  const [myId] = useState(() => sessionStorage.getItem("employeeId") || "");
  const [role] = useState(() => sessionStorage.getItem("role") || "");

  const [contacts, setContacts] = useState([]);
  const [search, setSearch] = useState("");
  const [activeContact, setActiveContact] = useState(null);
  const [messages, setMessages] = useState([]);
  const [pendingMsg, setPendingMsg] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, setSending] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState("");
  const [onlineUsers, setOnlineUsers] = useState({});
  const [typingUsers, setTypingUsers] = useState({}); // store who is typing

  const socketRef = useRef(null);
  const endRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const isLoggedIn = !!token && !!myId;

  const filteredContacts = useMemo(
    () =>
      contacts.filter((c) =>
        c.employeeId?.toLowerCase().includes(search.toLowerCase())
      ),
    [contacts, search]
  );

  const api = useMemo(() => {
    const instance = axios.create({ baseURL: apiBase });
    instance.interceptors.request.use((config) => {
      if (token) config.headers.Authorization = `Bearer ${token}`;
      return config;
    });
    return instance;
  }, [apiBase, token]);

  // request permission for browser notifications
  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => { });
    }
  }, []);

  // Fetch employees
  useEffect(() => {
    if (!isLoggedIn) return;
    (async () => {
      try {
        const res = await api.get("/api/employees");
        const others = (res.data || []).filter((e) => e.employeeId !== myId);
        setContacts(others);
      } catch (e) {
        console.error("Failed to fetch employees", e);
      }
    })();
  }, [isLoggedIn, api, myId]);

  // Socket connection + handlers
  useEffect(() => {
    if (!isLoggedIn) return;
    setConnecting(true);
    const socket = io(socketUrl, { secure: true, rejectUnauthorized: false });

    socket.on("connect", () => {
      setConnecting(false);
      socket.emit("join", myId);
    });
    socket.on("disconnect", () => setConnecting(false));

    // presence
    socket.on("userStatus", ({ employeeId, status }) => {
      setOnlineUsers((prev) => ({
        ...prev,
        [employeeId]: status === "online",
      }));
    });

    // typing events
    socket.on("typing", ({ senderId }) => {
      setTypingUsers((prev) => ({ ...prev, [senderId]: true }));
    });
    socket.on("stopTyping", ({ senderId }) => {
      setTypingUsers((prev) => ({ ...prev, [senderId]: false }));
    });

    // new message - dedupe before appending
    socket.on("newMessage", (msg) => {
      const { senderId, receiverId } = msg;
      const isForMe = receiverId === myId || senderId === myId;
      const involvesActive =
        activeContact &&
        (senderId === activeContact.employeeId ||
          receiverId === activeContact.employeeId);

      if (!isForMe) return;

      const existsById = messages.some((m) => m._id && msg._id && m._id === msg._id);
      if (existsById) return;

      const incomingTime = msg.createdAt
        ? new Date(msg.createdAt).getTime()
        : msg.timestamp
          ? new Date(msg.timestamp).getTime()
          : Date.now();

      const DUP_WINDOW_MS = 5050;
      const dup = messages.find((m) => {
        if (!m.message || !msg.message) return false;
        if (m.senderId !== msg.senderId || m.receiverId !== msg.receiverId) return false;
        if (m.message !== msg.message) return false;
        const mTime = m.createdAt
          ? new Date(m.createdAt).getTime()
          : m.timestamp
            ? new Date(m.timestamp).getTime()
            : null;
        if (!mTime) return false;
        return Math.abs(mTime - incomingTime) <= DUP_WINDOW_MS;
      });
      if (dup) return;

      // safe to append
      setMessages((prev) => [...prev, msg]);

      // 🔹 Hybrid notifications
      if (!involvesActive) {
        // In-app toast
        toast.info(`💬 New message from ${senderId}: ${msg.message}`, {
          position: "top-right",
          autoClose: 3000,
          theme: "dark",
        });

        // Browser notification if tab is hidden
        if (document.hidden && Notification.permission === "granted") {
          try {
            const notification = new Notification(`New message from ${senderId}`, {
              body: msg.message,
              icon: "/chat-icon.png",
            });

            // 🔹 Make notification clickable
            notification.onclick = () => {
              window.focus();
              // redirect to that chat if route available
              window.location.href = `/chat/${senderId}`;
            };
          } catch (e) {
            console.error("Notification error:", e);
          }
        }
      }
    });


    // new message - dedupe before appending
    socket.on("newMessage", (msg) => {
      const { senderId, receiverId } = msg;
      const isForMe = receiverId === myId || senderId === myId;
      const involvesActive =
        activeContact &&
        (senderId === activeContact.employeeId ||
          receiverId === activeContact.employeeId);

      if (!isForMe) return;

      // 1) if message _id already exists -> skip
      const existsById = messages.some((m) => m._id && msg._id && m._id === msg._id);
      if (existsById) return;

      // 2) try to detect duplicate with optimistic entry:
      // look for any existing message with same senderId, receiverId, same text,
      // and a createdAt/timestamp within 5 seconds
      const incomingTime = msg.createdAt ? new Date(msg.createdAt).getTime() : (msg.timestamp ? new Date(msg.timestamp).getTime() : Date.now());
      const DUP_WINDOW_MS = 5050;
      const dup = messages.find((m) => {
        if (!m.message || !msg.message) return false;
        if (m.senderId !== msg.senderId || m.receiverId !== msg.receiverId) return false;
        if (m.message !== msg.message) return false;
        const mTime = m.createdAt ? new Date(m.createdAt).getTime() : (m.timestamp ? new Date(m.timestamp).getTime() : null);
        if (!mTime) return false;
        return Math.abs(mTime - incomingTime) <= DUP_WINDOW_MS;
      });
      if (dup) {
        // duplicate of optimistic — ignore incoming; optimistic will be replaced when HTTP response arrives
        return;
      }

      // 3) safe to append
      setMessages((prev) => [...prev, msg]);

      // browser notification if tab hidden
      if (document.hidden && Notification.permission === "granted") {
        try {
          new Notification(`New message from ${senderId}`, { body: msg.message });
        } catch { }
      }
    });

    socketRef.current = socket;
    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [socketUrl, isLoggedIn, myId, activeContact, messages]);

  // Load chat history when selecting a contact
  useEffect(() => {
    if (!activeContact) return;
    (async () => {
      try {
        setLoadingHistory(true);
        const res = await api.get(`/api/chat/${activeContact.employeeId}`);
        setMessages(res.data || []);
      } catch (e) {
        setError(e?.response?.data?.error || e.message);
      } finally {
        setLoadingHistory(false);
      }
    })();
  }, [activeContact, api]);

  // Auto scroll on messages
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // mark as seen when viewing conversation
  useEffect(() => {
    if (!activeContact || !messages.length || !socketRef.current) return;
    socketRef.current.emit("messageSeen", {
      messageIds: messages.filter(m => m.receiverId === myId && !m.seen).map(m => m._id),
      from: myId,
      to: activeContact.employeeId,
    });
  }, [messages, activeContact, myId]);

  // typing handler: emit typing and debounce stopTyping
  const handleTyping = (e) => {
    const text = e.target.value;
    setPendingMsg(text);
    if (!socketRef.current || !activeContact) return;
    socketRef.current.emit("typing", {
      from: myId,
      to: activeContact.employeeId,
      senderId: myId,
      receiverId: activeContact.employeeId,
    });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current?.emit("stopTyping", {
        from: myId,
        to: activeContact.employeeId,
        senderId: myId,
        receiverId: activeContact.employeeId,
      });
    }, 1800);
  };

  // send message (optimistic UI, but server emission handled separately)
  const sendMessage = async () => {
    if (!pendingMsg.trim() || !activeContact || !socketRef.current) return;

    const body = {
      receiverId: activeContact.employeeId,
      message: pendingMsg.trim(),
    };

    // optimistic message
    const optimistic = {
      _id: `tmp:${Date.now()}`,
      senderId: myId,
      receiverId: activeContact.employeeId,
      message: body.message,
      createdAt: new Date().toISOString(),
      seen: false,
    };

    setMessages((prev) => [...prev, optimistic]);
    setPendingMsg("");
    setSending(true);

    try {
      const res = await api.post("/api/chat/send", body);
      // Replace optimistic with server-saved message if optimistic still exists
      setMessages((prev) =>
        prev.map((m) => (m._id === optimistic._id ? { ...res.data, seen: false } : m))
      );
      // NOTE: server will also emit 'newMessage' — dedupe logic prevents duplicate append
    } catch (err) {
      console.error("sendMessage error:", err);
      setError(err?.response?.data?.error || err.message || "Send failed");
      // Optionally remove optimistic on failure:
      setMessages((prev) => prev.filter((m) => m._id !== optimistic._id));
    } finally {
      setSending(false);
      // ensure we stop typing
      socketRef.current?.emit("stopTyping", {
        senderId: myId,
        receiverId: activeContact.employeeId,
      });
    }
  };

  if (!isLoggedIn) return <div className="chat-center">Please login first.</div>;

  return (
    <div className="chat-page">


      {/* Sidebar */}
      <div className="chat-sidebar">
        <div className="chat-sidebar-header">
          <div className="user-meta">
            <div className="meta-label">Logged in as</div>
            <div className="meta-value">
              {myId} <span className="role">({role})</span>
            </div>
          </div>
        </div>

        <div className="search-bar">
          <input
            placeholder="Search employee..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="employee-list">
          {filteredContacts.map((emp) => (
            <button
              key={emp.employeeId}
              onClick={() => setActiveContact(emp)}
              className={`employee-item ${activeContact?.employeeId === emp.employeeId ? "active" : ""}`}
            >
              <div className="avatar">
                <User size={20} />
              </div>
              <div className="employee-info">
                <div className="name">
                  {emp.name}
                  {onlineUsers[emp.employeeId] ? <span className="online-dot" /> : <span className="offline-dot" />}
                </div>
                <div className="id">{emp.employeeId}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Chat area */}
      <div className="chat-window">
        {activeContact ? (
          <>
            <div className="chat-header">
              <div>
                <div className="name">
                  {activeContact.name}
                  {onlineUsers[activeContact.employeeId] ? <span className="online-label">Online</span> : <span className="offline-label">Offline</span>}
                </div>
                <div className="id">{activeContact.employeeId}</div>
              </div>
              {connecting && <div className="header-right">Connecting…</div>}
            </div>

            <div className="chat-messages">
              {loadingHistory && <div className="loading">Loading…</div>}

              {typingUsers[activeContact.employeeId] && (
                <div className="typing-indicator">💬 {activeContact.name} is typing…</div>
              )}

              {messages.map((m, i) => {
                const mine = m.senderId === myId;
                return (
                  <div key={m._id || i} className={`message ${mine ? "sent" : "received"}`}>
                    <div className="bubble">{m.message}</div>
                    <div className="timestamp">
                      {new Date(m.createdAt || m.timestamp).toLocaleTimeString()}
                      {mine && (m.seen ? <span className="seen-check"> ✅</span> : <span className="seen-check dim"> ✓</span>)}
                    </div>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            <div className="chat-input">
              <input
                placeholder="Type a message…"
                value={pendingMsg}
                onChange={handleTyping}
                onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              />
              <button onClick={sendMessage} disabled={sending || !pendingMsg.trim()}>
                Send <Send size={18} />
              </button>
            </div>
          </>
        ) : (
          <div className="chat-center">Select a contact to start chatting</div>
        )}
      </div>
      <ToastContainer />
    </div>

  );
}
