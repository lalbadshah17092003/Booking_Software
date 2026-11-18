import React, { useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import AOS from "aos";
import Modal from "react-modal";
import "aos/dist/aos.css";

// ─── Inline styles (no external CSS file needed) ───────────────────────────
const injectStyles = () => {
  const styleId = "second-page-styles";
  if (document.getElementById(styleId)) return;

  const css = `
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap');

    :root {
      --primary: #0A7E72;
      --primary-light: #E0F5F0;
      --secondary: #1A3A5C;
      --secondary-light: #E8EEF5;
      --accent: #D4A84B;
      --bg: #F4F7FA;
      --ink: #122436;
      --muted: #6C7B8A;
      --card-bg: rgba(255, 255, 255, 0.75);
      --card-border: rgba(255, 255, 255, 0.3);
      --shadow: rgba(10, 126, 114, 0.12);
      --radius-lg: 18px;
      --radius-md: 12px;
      --radius-sm: 10px;
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      font-family: 'Inter', sans-serif;
      background-color: transparent;
      color: var(--ink);
    }

    /* ===== PAGE SHELL ===== */
    .sp-second-page {
      margin: 0;
      min-height: 100vh;
      height: 100vh;
      overflow-y: auto;
      overflow-x: hidden;
      background-color: transparent;
      font-family: 'Inter', sans-serif;
      color: var(--ink);
      padding: 10px 20px 20px;
      display: flex;
      align-items: center;
      justify-content: center;
      position: relative;
      -webkit-overflow-scrolling: touch;
    }

    /* ===== PARTICLE CANVAS ===== */
    .sp-particle-canvas {
      position: fixed;
      top: 0;
      left: 0;
      width: 100vw;
      height: 100vh;
      z-index: 0;
      pointer-events: none;
    }

    /* ===== WRAP ===== */
    .sp-wrap {
      max-width: 1120px;
      width: 100%;
      margin: 0 auto;
      position: relative;
      z-index: 1;
    }

    /* ===== HERO ===== */
    .sp-hero {
      position: relative;
      border-radius: var(--radius-lg);
      background: rgba(255, 255, 255, 0.6);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      padding: 20px 10px;
      display: flex;
      align-items: center;
      gap: 20px;
      overflow: hidden;
      margin-bottom: 20px;
      box-shadow: 0 4px 16px var(--shadow);
      border: 1px solid rgba(255, 255, 255, 0.3);
    }

    .sp-hero-icon {
      width: 52px;
      height: 52px;
      border-radius: 50%;
      background: rgba(255, 255, 255, 0.8);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      flex-shrink: 0;
      box-shadow: 0 4px 12px var(--shadow);
      animation: float 3s ease-in-out infinite;
      overflow: hidden;
    }

    @keyframes float {
      0%, 100% { transform: translateY(0); }
      50% { transform: translateY(-6px); }
    }

    .sp-hero-logo {
      width: 100%;
      height: 100%;
      object-fit: contain;
      border-radius: 50%;
    }

    .sp-hero-text p.sp-hero-eyebrow {
      margin: 0;
      font-size: 13px;
      color: #165283;
      font-weight: 600;
    }

    .sp-hero-text h1 {
      margin: 2px 0 4px;
      font-size: 24px;
      font-weight: 800;
      color: #165283;
      letter-spacing: -0.01em;
      line-height: 1.2;
    }

    .sp-hero-text p.sp-hero-sub {
      margin: 0;
      font-size: 13px;
      color: #165283;
    }

    .sp-hero-deco {
      position: absolute;
      right: 0;
      top: 0;
      bottom: 0;
      width: 30%;
      background:
        radial-gradient(circle at 70% 30%, rgba(255, 255, 255, 0.5), transparent 60%),
        linear-gradient(135deg, rgba(10, 126, 114, 0.14), rgba(26, 58, 92, 0.10));
      -webkit-mask-image: linear-gradient(to left, black 40%, transparent 100%);
      mask-image: linear-gradient(to left, black 40%, transparent 100%);
    }

    .sp-hero-deco::after {
      content: "💊";
      position: absolute;
      right: 30px;
      top: 50%;
      transform: translateY(-50%) rotate(-12deg);
      font-size: 52px;
      opacity: 0.55;
      filter: drop-shadow(0 8px 14px rgba(0, 0, 0, 0.08));
    }

    .sp-hero-deco::before {
      content: "🧬";
      position: absolute;
      right: 130px;
      top: 28%;
      transform: rotate(8deg);
      font-size: 28px;
      opacity: 0.4;
    }

    /* ===== LAYOUT ===== */
    .sp-layout {
      display: grid;
      grid-template-columns: 1fr 300px;
      gap: 20px;
      align-items: stretch;
    }

    .sp-leftcol {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }

    .sp-rightcol {
      display: flex;
      flex-direction: column;
      gap: 12px;
      min-width: 0;
    }

    .sp-rightcol .sp-card {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .sp-rightcol .sp-card > * { flex: 1; }
    .sp-rightcol .sp-card .sp-card-head { flex: 0 0 auto; }

    /* ===== CARDS ===== */
    .sp-card {
      background: rgba(224, 245, 240, 0.88);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(10, 126, 114, 0.28);
      border-radius: var(--radius-lg);
      padding: 20px;
      box-shadow: 0 4px 16px rgba(10, 126, 114, 0.1);
      transition: transform 0.2s, box-shadow 0.2s;
      min-width: 0;
    }

    .sp-card:hover {
      box-shadow: 0 8px 24px rgba(10, 126, 114, 0.16);
    }

    .sp-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 12px;
    }

    .sp-card-head h2 {
      margin: 0;
      font-size: 16px;
      font-weight: 700;
      color: var(--primary);
    }

    .sp-card-head .sp-ico { margin-right: 4px; }

    /* ===== ANNOUNCEMENTS ===== */
    .sp-announcements-card {
      display: flex;
      flex-direction: column;
      min-height: 0;
    }

    .sp-announcements-scroll {
      max-height: 260px;
      overflow-y: auto;
      overflow-x: hidden;
      padding-right: 4px;
      scrollbar-width: thin;
      scrollbar-color: var(--primary) transparent;
      -webkit-overflow-scrolling: touch;
    }

    .sp-announcements-scroll::-webkit-scrollbar { width: 4px; }
    .sp-announcements-scroll::-webkit-scrollbar-track { background: transparent; }
    .sp-announcements-scroll::-webkit-scrollbar-thumb {
      background: var(--primary);
      border-radius: 8px;
    }

    .sp-announcement {
      display: grid;
      grid-template-columns: 36px 1fr auto;
      gap: 12px;
      align-items: flex-start;
      padding: 12px;
      border-radius: var(--radius-md);
      margin-bottom: 8px;
      background: #FFFFFF;
      border: 1px solid rgba(10, 126, 114, 0.18);
      backdrop-filter: blur(4px);
      box-shadow: 0 2px 6px rgba(10, 126, 114, 0.06);
      transition: transform 0.2s ease, box-shadow 0.2s ease;
      cursor: pointer;
      overflow: hidden;
    }

    .sp-announcement:last-child { margin-bottom: 0; }

    .sp-announcement:hover {
      transform: translateY(-2px);
      background: #F0FBF8;
      border-color: rgba(10, 126, 114, 0.35);
      box-shadow: 0 4px 14px rgba(10, 126, 114, 0.16);
    }

    .sp-ann-badge {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 16px;
      flex-shrink: 0;
    }

    .sp-announcement h3 {
      margin: 0 0 2px;
      font-size: 13px;
      font-weight: 700;
      color: var(--secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }

    .sp-announcement p {
      margin: 0 0 6px;
      font-size: 12px;
      color: var(--ink);
      line-height: 1.4;
      overflow: hidden;
      text-overflow: ellipsis;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }

    .sp-ann-excerpt { margin: 0 0 6px !important; }

    .sp-date-pill {
      background: rgba(255, 255, 255, 0.6);
      color: var(--secondary);
      font-size: 10px;
      font-weight: 600;
      padding: 4px 8px;
      border-radius: 20px;
      white-space: nowrap;
      display: flex;
      align-items: center;
      gap: 4px;
      height: fit-content;
    }

    .sp-ann-1 { background: rgba(240, 244, 253, 0.7); }
    .sp-ann-1 .sp-ann-badge { background: #DDE8F5; }
    .sp-ann-2 { background: rgba(253, 241, 240, 0.7); }
    .sp-ann-2 .sp-ann-badge { background: #FCDCD9; }
    .sp-ann-3 { background: rgba(232, 245, 240, 0.7); }
    .sp-ann-3 .sp-ann-badge { background: #CDE8DF; }
    .sp-ann-4 { background: rgba(242, 240, 249, 0.7); }
    .sp-ann-4 .sp-ann-badge { background: #E3DEF5; }

    /* ===== QUICK ACCESS ===== */
    .sp-quick-access {
      background: rgba(224, 245, 240, 0.88);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1px solid rgba(10, 126, 114, 0.28);
      color: var(--secondary);
      box-shadow: 0 4px 16px rgba(10, 126, 114, 0.1);
    }

    .sp-qa-grid {
      display: flex;
      justify-content: space-around;
      gap: 12px;
      padding: 8px 12px;
      flex-wrap: nowrap;
    }

    .sp-qa-btn {
      flex: 1;
      min-width: 0;
      text-align: center;
      padding: 14px 8px;
      border-radius: var(--radius-sm);
      background: #FFFFFF;
      border: 1px solid rgba(10, 126, 114, 0.18);
      cursor: pointer;
      transition: transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1),
        background 0.2s, box-shadow 0.2s;
      transform-origin: center;
      will-change: transform;
      box-shadow: 0 2px 6px rgba(10, 126, 114, 0.06);
    }

    .sp-qa-grid.qa-hover .sp-qa-btn { transform: scale(1); }

    .sp-qa-grid .sp-qa-btn:hover {
      transform: scale(1.25) !important;
      background: #F0FBF8;
      border-color: rgba(10, 126, 114, 0.35);
      box-shadow: 0 4px 14px rgba(10, 126, 114, 0.16);
      z-index: 2;
    }

    .sp-qa-icon {
      font-size: 30px;
      margin-bottom: 4px;
      display: block;
    }

    .sp-qa-label {
      font-size: 13px;
      font-weight: 600;
      color: var(--ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* ===== BIRTHDAY ===== */
    .sp-bday-empty {
      text-align: center;
      padding: 12px 10px;
      color: var(--muted);
      font-size: 12px;
      font-style: italic;
      background: #FFFFFF;
      border: 1px solid rgba(10, 126, 114, 0.18);
      border-radius: var(--radius-sm);
    }

    .sp-bday-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 8px 10px;
      border-radius: var(--radius-sm);
      margin-bottom: 6px;
      background: #FFFFFF;
      border: 1px solid rgba(10, 126, 114, 0.18);
      box-shadow: 0 2px 6px rgba(10, 126, 114, 0.06);
      backdrop-filter: blur(4px);
      overflow: hidden;
    }

    .sp-bday-row:last-child { margin-bottom: 0; }

    .sp-bday-avatar {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #fff;
      font-weight: 700;
      font-size: 12px;
      background: linear-gradient(135deg, var(--accent), #C9953A);
    }

    .sp-bday-row h4 {
      margin: 0 0 1px;
      font-size: 12px;
      font-weight: 700;
      color: var(--secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sp-bday-row span {
      font-size: 11px;
      color: var(--ink);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      display: block;
    }

    .sp-bday-cake { margin-left: auto; font-size: 14px; flex-shrink: 0; }

    .sp-birthday-scroll,
    .sp-events-scroll {
      flex: 1;
      overflow-y: auto;
      overflow-x: hidden;
      padding-right: 4px;
      scrollbar-width: thin;
      scrollbar-color: var(--primary) transparent;
      -webkit-overflow-scrolling: touch;
      min-height: 0;
    }

    .sp-birthday-scroll::-webkit-scrollbar,
    .sp-events-scroll::-webkit-scrollbar { width: 4px; }
    .sp-birthday-scroll::-webkit-scrollbar-track,
    .sp-events-scroll::-webkit-scrollbar-track { background: transparent; }
    .sp-birthday-scroll::-webkit-scrollbar-thumb,
    .sp-events-scroll::-webkit-scrollbar-thumb {
      background: var(--primary);
      border-radius: 8px;
    }

    /* ===== EVENTS ===== */
    .sp-events-card {
      background: rgba(224, 245, 240, 0.88);
      backdrop-filter: blur(8px);
      border: 1px solid rgba(10, 126, 114, 0.28);
      box-shadow: 0 4px 16px rgba(10, 126, 114, 0.1);
    }

    .sp-events-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .sp-event-item {
      background: #FFFFFF;
      border: 1px solid rgba(10, 126, 114, 0.18);
      border-radius: var(--radius-sm);
      padding: 10px 12px;
      display: flex;
      align-items: center;
      gap: 12px;
      box-shadow: 0 2px 6px rgba(10, 126, 114, 0.06);
      transition: background 0.2s, box-shadow 0.2s;
      overflow: hidden;
    }

    .sp-event-item:hover {
      background: #F0FBF8;
      border-color: rgba(10, 126, 114, 0.35);
      box-shadow: 0 4px 14px rgba(10, 126, 114, 0.16);
    }

    .sp-event-date {
      font-size: 11px;
      font-weight: 600;
      color: var(--primary);
      background: rgba(10, 126, 114, 0.15);
      padding: 3px 10px;
      border-radius: 20px;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .sp-event-info {
      min-width: 0;
      flex: 1;
    }

    .sp-event-info h4 {
      margin: 0 0 2px;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--secondary);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .sp-event-info p {
      margin: 0;
      font-size: 11px;
      color: var(--ink);
      overflow: hidden;
      text-overflow: ellipsis;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
    }

    .sp-event-empty {
      text-align: center;
      padding: 12px 10px;
      color: var(--muted);
      font-size: 12px;
      font-style: italic;
      background: #FFFFFF;
      border: 1px solid rgba(10, 126, 114, 0.18);
      border-radius: var(--radius-sm);
    }

    /* ===== LOADING / ERROR ===== */
    .sp-loading,
    .sp-error-message,
    .sp-empty-state {
      padding: 12px;
      text-align: center;
      color: var(--muted);
      font-size: 13px;
    }

    .sp-error-message { color: #d32f2f; }

    /* ===== MODAL ===== */
    .sp-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.6);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1000;
      padding: 20px;
    }

    .sp-modal {
      background: rgba(255, 255, 255, 0.95);
      backdrop-filter: blur(12px);
      border-radius: var(--radius-lg);
      max-width: 650px;
      width: 100%;
      max-height: 85vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
      animation: sp-modal-fadein 0.25s ease;
    }

    @keyframes sp-modal-fadein {
      from { opacity: 0; transform: scale(0.96) translateY(20px); }
      to { opacity: 1; transform: scale(1) translateY(0); }
    }

    .sp-modal-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      padding: 20px 24px 12px;
      border-bottom: 1px solid rgba(0, 0, 0, 0.1);
      flex-shrink: 0;
      gap: 12px;
    }

    .sp-modal-header h2 {
      margin: 0;
      font-size: 20px;
      font-weight: 700;
      line-height: 1.3;
      color: var(--secondary);
      overflow-wrap: break-word;
      word-break: break-word;
    }

    .sp-modal-close-button {
      background: none;
      border: none;
      font-size: 22px;
      cursor: pointer;
      color: var(--muted);
      transition: color 0.2s;
      flex-shrink: 0;
      padding: 0;
      line-height: 1;
    }

    .sp-modal-close-button:hover { color: var(--secondary); }

    .sp-modal-body {
      padding: 20px 24px 24px;
      overflow-y: auto;
      overflow-x: hidden;
      flex: 1;
      -webkit-overflow-scrolling: touch;
    }

    .sp-news-content {
      white-space: pre-wrap;
      word-wrap: break-word;
      overflow-wrap: break-word;
      margin: 0.5rem 0;
      line-height: 1.6;
      font-size: 14px;
      color: var(--ink);
    }

    .sp-modal-files-section { margin: 16px 0; }

    .sp-files-title {
      font-size: 14px;
      font-weight: 600;
      margin: 0 0 10px;
      display: flex;
      align-items: center;
      gap: 6px;
      color: var(--secondary);
    }

    .sp-files-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
      gap: 10px;
    }

    .sp-file-item {
      border: 1px solid var(--card-border);
      border-radius: var(--radius-sm);
      padding: 10px;
      cursor: pointer;
      transition: 0.15s;
      background: rgba(255, 255, 255, 0.6);
      overflow: hidden;
    }

    .sp-file-item:hover {
      background: rgba(240, 242, 245, 0.8);
      border-color: var(--primary);
    }

    .sp-image-file img.sp-file-image {
      width: 100%;
      height: 60px;
      object-fit: cover;
      border-radius: 4px;
      margin-bottom: 6px;
    }

    .sp-file-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .sp-file-name {
      font-size: 11px;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sp-file-size { font-size: 10px; color: var(--muted); }
    .sp-file-action { font-size: 10px; color: var(--primary); font-weight: 600; }

    .sp-pdf-file .sp-file-icon,
    .sp-document-file .sp-file-icon {
      font-size: 24px;
      text-align: center;
      margin-bottom: 4px;
    }

    .sp-modal-images {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin: 12px 0;
    }

    .sp-modal-image {
      max-width: 100%;
      max-height: 150px;
      border-radius: var(--radius-sm);
      cursor: pointer;
      border: 1px solid var(--card-border);
      transition: 0.15s;
      object-fit: cover;
    }

    .sp-modal-image:hover { opacity: 0.85; }

    .sp-modal-date {
      margin-top: 12px;
      font-size: 12px;
      color: var(--muted);
      border-top: 1px solid rgba(0, 0, 0, 0.1);
      padding-top: 12px;
    }

    /* ===== PDF PREVIEW ===== */
    .sp-pdf-preview-overlay {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.7);
      backdrop-filter: blur(6px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1100;
      padding: 20px;
    }

    .sp-pdf-preview-container {
      background: rgba(255, 255, 255, 0.95);
      backdrop-filter: blur(12px);
      border-radius: var(--radius-lg);
      max-width: 850px;
      width: 100%;
      max-height: 85vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 20px 60px rgba(0, 0, 0, 0.4);
    }

    .sp-pdf-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 12px 20px;
      border-bottom: 1px solid rgba(0, 0, 0, 0.1);
      flex-shrink: 0;
      gap: 12px;
    }

    .sp-pdf-header h3 {
      margin: 0;
      font-size: 16px;
      font-weight: 600;
      color: var(--secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sp-pdf-close {
      background: none;
      border: none;
      font-size: 22px;
      cursor: pointer;
      color: var(--muted);
      transition: color 0.2s;
      flex-shrink: 0;
    }

    .sp-pdf-close:hover { color: var(--secondary); }

    .sp-pdf-viewer {
      flex: 1;
      min-height: 300px;
      background: rgba(0, 0, 0, 0.05);
      overflow: hidden;
    }

    .sp-pdf-iframe {
      width: 100%;
      height: 100%;
      min-height: 400px;
      border: none;
    }

    .sp-pdf-actions {
      padding: 12px 20px;
      border-top: 1px solid rgba(0, 0, 0, 0.1);
      display: flex;
      gap: 10px;
      flex-shrink: 0;
      flex-wrap: wrap;
    }

    .sp-download-btn,
    .sp-open-btn {
      padding: 6px 16px;
      border: none;
      border-radius: 20px;
      font-weight: 600;
      font-size: 12px;
      cursor: pointer;
      transition: 0.15s;
    }

    .sp-download-btn { background: var(--primary); color: #fff; }
    .sp-download-btn:hover { background: #08685e; }
    .sp-open-btn { background: var(--secondary-light); color: var(--secondary); }
    .sp-open-btn:hover { background: #d5dee8; }

    /* ===== FULLSCREEN IMAGE ===== */
    .sp-fullscreen-image-modal {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      bottom: 0;
      background: rgba(0, 0, 0, 0.85);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1200;
      padding: 20px;
      cursor: pointer;
    }

    .sp-fullscreen-image {
      max-width: 100%;
      max-height: 100%;
      object-fit: contain;
      border-radius: 8px;
    }

    .sp-close-fullscreen {
      position: absolute;
      top: 24px;
      right: 32px;
      background: rgba(255, 255, 255, 0.2);
      border: none;
      color: #fff;
      font-size: 28px;
      cursor: pointer;
      padding: 2px 12px;
      border-radius: 40px;
      transition: 0.15s;
      z-index: 1201;
    }

    .sp-close-fullscreen:hover { background: rgba(255, 255, 255, 0.4); }

    /* ===== RESPONSIVE: 1024px ===== */
    @media (max-width: 1024px) {
      .sp-layout { grid-template-columns: 1fr 260px; gap: 16px; }
      .sp-card { padding: 16px; }
      .sp-announcements-scroll { max-height: 220px; }
    }

    /* ===== RESPONSIVE: 820px ===== */
    @media (max-width: 820px) {
      .sp-second-page {
        padding: 12px;
        align-items: flex-start;
        height: auto;
        min-height: 100vh;
        overflow-y: auto;
      }

      .sp-hero { padding: 12px; flex-wrap: wrap; gap: 8px; }
      .sp-hero-text h1 { font-size: 20px; }
      .sp-hero-deco::after { font-size: 40px; right: 16px; }
      .sp-hero-deco::before { display: none; }

      .sp-layout {
        gap: 12px;
        grid-template-columns: 1fr;
      }

      .sp-card { padding: 12px; }

      .sp-announcement {
        grid-template-columns: 30px 1fr;
        gap: 8px;
        padding: 10px;
      }

      .sp-ann-badge { width: 30px; height: 30px; font-size: 14px; }

      .sp-date-pill {
        grid-column: 1 / -1;
        justify-self: start;
        margin-top: 4px;
      }

      .sp-qa-grid { flex-wrap: wrap; justify-content: center; }

      .sp-qa-btn {
        flex: 0 0 calc(50% - 6px);
        max-width: calc(50% - 6px);
      }

      .sp-qa-grid.qa-hover .sp-qa-btn { transform: scale(1); }
      .sp-qa-grid .sp-qa-btn:hover { transform: scale(1.08) !important; }

      .sp-modal { max-width: 100%; margin: 10px; max-height: 95vh; }
      .sp-modal-header { padding: 12px 16px; }
      .sp-modal-body { padding: 12px 16px; }
      .sp-files-grid { grid-template-columns: 1fr 1fr; }

      .sp-pdf-preview-container { max-width: 100%; margin: 10px; }
      .sp-pdf-iframe { min-height: 250px; }
      .sp-pdf-actions { flex-wrap: wrap; }

      .sp-announcements-scroll { max-height: none; }

      .sp-rightcol .sp-card { flex: none; }
      .sp-birthday-scroll,
      .sp-events-scroll { max-height: 220px; }
    }

    /* ===== RESPONSIVE: 480px ===== */
    @media (max-width: 480px) {
      .sp-second-page { padding: 8px; }
      .sp-hero-text h1 { font-size: 18px; }
      .sp-hero-icon { width: 40px; height: 40px; font-size: 18px; }

      .sp-qa-btn {
        flex: 0 0 calc(50% - 4px);
        max-width: calc(50% - 4px);
        padding: 10px 4px;
      }

      .sp-qa-icon { font-size: 24px; }
      .sp-qa-label { font-size: 12px; }

      .sp-announcement {
        grid-template-columns: 28px 1fr;
        gap: 6px;
        padding: 8px;
      }

      .sp-ann-badge { width: 28px; height: 28px; font-size: 12px; }
      .sp-announcement h3 { font-size: 12px; }
      .sp-announcement p { font-size: 11px; }

      .sp-modal { margin: 5px; max-height: 98vh; }
      .sp-modal-header h2 { font-size: 16px; }
      .sp-files-grid { grid-template-columns: 1fr; }

      .sp-close-fullscreen { top: 12px; right: 12px; font-size: 22px; }

      .sp-event-date { font-size: 10px; padding: 2px 8px; }
      .sp-event-info h4 { font-size: 12px; }
      .sp-event-info p { font-size: 10px; }
    }

    /* ===== RESPONSIVE: 360px ===== */
    @media (max-width: 360px) {
      .sp-hero-text h1 { font-size: 16px; }
      .sp-hero-text p { font-size: 11px; }
      .sp-card-head h2 { font-size: 14px; }
      .sp-qa-btn { flex: 0 0 100%; max-width: 100%; }
      .sp-announcement { grid-template-columns: 1fr; }
      .sp-ann-badge { display: none; }
    }

    /* ===== SCROLLBAR GLOBAL ===== */
    .sp-second-page::-webkit-scrollbar { width: 6px; }
    .sp-second-page::-webkit-scrollbar-track { background: transparent; }
    .sp-second-page::-webkit-scrollbar-thumb {
      background: var(--primary);
      border-radius: 8px;
    }
  `;

  const styleEl = document.createElement("style");
  styleEl.id = styleId;
  styleEl.textContent = css;
  document.head.appendChild(styleEl);
};

// ─── Constants ──────────────────────────────────────────────────────────────
const API_BASE_URL = process.env.REACT_APP_API_URL || "/api";
const SERVER_URL = API_BASE_URL.replace(/\/api\/?$/, "");

const quickLinks = [
  {
    icon: "📅",
    label: "Book Meeting",
    onClick: () => window.open("https://192.168.0.150:5000/login/", "_blank"),
  },
  {
    icon: "📄",
    label: "IT Forms",
    onClick: (navigate) => navigate("/it-forms-dashboard"),
  },
  {
    icon: "🧠",
    label: "HRAI",
    onClick: () => window.open("http://hrms/hrai/", "_blank"),
  },
  {
    icon: "🌐",
    label: "Website",
    onClick: () => window.open("https://apotheconpharma.com", "_blank"),
  },
];

// ─── ScrambleText inline component (replaces external dependency) ──────────
const ScrambleText = ({
  text,
  scrambleSpeed = 50,
  scrambleDuration = 1000,
  hover = false,
}) => {
  const [display, setDisplay] = useState(text);
  const [isHovered, setIsHovered] = useState(false);
  const animRef = useRef(null);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*";

  const scramble = () => {
    if (animRef.current) clearInterval(animRef.current);
    const startTime = Date.now();
    const originalText = text;
    animRef.current = setInterval(() => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(elapsed / scrambleDuration, 1);
      const revealed = Math.floor(progress * originalText.length);
      let result = "";
      for (let i = 0; i < originalText.length; i++) {
        if (i < revealed || originalText[i] === " ") {
          result += originalText[i];
        } else {
          result += chars[Math.floor(Math.random() * chars.length)];
        }
      }
      setDisplay(result);
      if (progress >= 1) {
        clearInterval(animRef.current);
        setDisplay(originalText);
      }
    }, scrambleSpeed);
  };

  useEffect(() => {
    scramble();
    return () => {
      if (animRef.current) clearInterval(animRef.current);
    };
  }, [text]);

  const handleEnter = () => {
    if (hover) {
      setIsHovered(true);
      scramble();
    }
  };

  const handleLeave = () => {
    if (hover) setIsHovered(false);
  };

  return (
    <span
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      style={{ display: "inline-block", cursor: hover ? "default" : "inherit" }}
    >
      {display}
    </span>
  );
};

// ─── Main Component ─────────────────────────────────────────────────────────
const SecondPage = () => {
  const navigate = useNavigate();
  const canvasRef = useRef(null);
  const qaGridRef = useRef(null);
  const stylesInjected = useRef(false);

  const [news, setNews] = useState([]);
  const [birthdays, setBirthdays] = useState([]);
  const [events, setEvents] = useState([]);
  const [selectedNews, setSelectedNews] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isImagePreviewOpen, setIsImagePreviewOpen] = useState(false);
  const [previewImageUrl, setPreviewImageUrl] = useState(null);
  const [selectedPdf, setSelectedPdf] = useState(null);

  // Inject styles once
  useEffect(() => {
    if (!stylesInjected.current) {
      injectStyles();
      stylesInjected.current = true;
    }
  }, []);

  // ── Particle + DNA animation ─────────────────────────────────────────────
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    let width, height;
    let particles = [];
    let animationId;
    let dna = { x: 0, y: 0, angle: 0, scale: 1 };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      dna.x = width / 2;
      dna.y = height / 2;
      dna.scale = Math.min(width, height) / 300;
    };
    window.addEventListener("resize", resize);
    resize();

    const SHAPES = { PILL: "pill", HEXAGON: "hexagon" };

    class Particle {
      constructor() {
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        this.size = Math.random() * 8 + 4;
        this.speedX = (Math.random() - 0.5) * 0.2;
        this.speedY = (Math.random() - 0.5) * 0.2;
        this.opacity = Math.random() * 0.3 + 0.15;
        const colors = [
          { main: "rgba(10, 126, 114, ", end: "rgba(6, 90, 82, " },
          { main: "rgba(212, 168, 75, ", end: "rgba(180, 140, 50, " },
          { main: "rgba(26, 58, 92, ", end: "rgba(16, 40, 65, " },
          { main: "rgba(255, 255, 255, ", end: "rgba(230, 230, 230, " },
        ];
        const c = colors[Math.floor(Math.random() * colors.length)];
        this.colorMain = c.main;
        this.colorEnd = c.end;
        this.shape = Math.random() > 0.5 ? SHAPES.PILL : SHAPES.HEXAGON;
        this.twinkleSpeed = Math.random() * 0.01 + 0.003;
        this.twinklePhase = Math.random() * Math.PI * 2;
      }
      update() {
        this.x += this.speedX;
        this.y += this.speedY;
        if (this.x < 0 || this.x > width) this.speedX *= -1;
        if (this.y < 0 || this.y > height) this.speedY *= -1;
        this.twinklePhase += this.twinkleSpeed;
        this.currentOpacity =
          this.opacity * (0.7 + 0.3 * Math.sin(this.twinklePhase));
      }
      drawPill() {
        const w = this.size * 1.4;
        const h = this.size * 0.7;
        const radius = h / 2;
        ctx.save();
        ctx.globalAlpha = this.currentOpacity;
        ctx.beginPath();
        ctx.moveTo(this.x - w / 2 + radius, this.y - h / 2);
        ctx.lineTo(this.x + w / 2 - radius, this.y - h / 2);
        ctx.quadraticCurveTo(this.x + w / 2, this.y - h / 2, this.x + w / 2, this.y);
        ctx.quadraticCurveTo(this.x + w / 2, this.y + h / 2, this.x + w / 2 - radius, this.y + h / 2);
        ctx.lineTo(this.x - w / 2 + radius, this.y + h / 2);
        ctx.quadraticCurveTo(this.x - w / 2, this.y + h / 2, this.x - w / 2, this.y);
        ctx.quadraticCurveTo(this.x - w / 2, this.y - h / 2, this.x - w / 2 + radius, this.y - h / 2);
        ctx.closePath();
        const grad = ctx.createLinearGradient(this.x - w / 2, this.y, this.x + w / 2, this.y);
        grad.addColorStop(0, this.colorMain + this.currentOpacity * 0.8 + ")");
        grad.addColorStop(0.5, this.colorEnd + this.currentOpacity * 0.9 + ")");
        grad.addColorStop(1, this.colorMain + this.currentOpacity * 0.8 + ")");
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(this.x, this.y - h / 2 + 2);
        ctx.lineTo(this.x, this.y + h / 2 - 2);
        ctx.strokeStyle = this.colorEnd + this.currentOpacity * 0.5 + ")";
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      }
      drawHexagon() {
        const r = this.size * 0.7;
        ctx.save();
        ctx.globalAlpha = this.currentOpacity;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = ((i * 60 - 30) * Math.PI) / 180;
          const x = this.x + r * Math.cos(angle);
          const y = this.y + r * Math.sin(angle);
          i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = this.colorMain + this.currentOpacity * 0.9 + ")";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(this.x, this.y, r * 0.3, 0, Math.PI * 2);
        ctx.fillStyle = this.colorMain + this.currentOpacity * 0.3 + ")";
        ctx.fill();
        ctx.restore();
      }
      draw() {
        this.shape === SHAPES.PILL ? this.drawPill() : this.drawHexagon();
      }
    }

    function drawDNA() {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.translate(dna.x, dna.y);
      ctx.rotate(dna.angle * 0.3);
      ctx.scale(dna.scale, dna.scale);

      const helixRadius = 60;
      const helixHeight = 200;
      const segments = 30;
      const basePairs = 24;

      for (let strand = 0; strand < 2; strand++) {
        ctx.beginPath();
        const offset = strand === 0 ? 0 : Math.PI;
        for (let i = 0; i <= segments; i++) {
          const t = i / segments;
          const y = -helixHeight / 2 + t * helixHeight;
          const angle = t * 4 * Math.PI + offset;
          const x = helixRadius * Math.cos(angle);
          const px = x + Math.sin(t * 10) * 3;
          const py = y + Math.cos(t * 8) * 2;
          i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
        }
        ctx.strokeStyle = strand === 0 ? "#0A7E72" : "#D4A84B";
        ctx.lineWidth = 3;
        ctx.shadowColor = strand === 0 ? "rgba(10,126,114,0.8)" : "rgba(212,168,75,0.8)";
        ctx.shadowBlur = 20;
        ctx.stroke();
      }

      for (let i = 0; i < basePairs; i++) {
        const t = i / basePairs;
        const y = -helixHeight / 2 + t * helixHeight;
        const angle = t * 4 * Math.PI;
        const x1 = helixRadius * Math.cos(angle);
        const y1 = y + Math.sin(t * 10) * 3;
        const x2 = helixRadius * Math.cos(angle + Math.PI);
        const y2 = y + Math.sin(t * 10 + Math.PI) * 3;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(26, 58, 92, 0.3)`;
        ctx.lineWidth = 1.5;
        ctx.shadowBlur = 0;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(x1, y1, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#0A7E72";
        ctx.shadowColor = "rgba(10,126,114,0.6)";
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x2, y2, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#D4A84B";
        ctx.shadowColor = "rgba(212,168,75,0.6)";
        ctx.shadowBlur = 10;
        ctx.fill();
      }

      for (let i = 0; i < 20; i++) {
        const t = i / 20;
        const y = -helixHeight / 2 + t * helixHeight;
        const angle = t * 4 * Math.PI + Math.PI / 2;
        const radius = helixRadius * 0.7;
        const x = radius * Math.cos(angle + Math.sin(t * 12) * 0.5);
        const yOff = y + Math.cos(t * 9) * 3;
        ctx.beginPath();
        ctx.arc(x, yOff, 2, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255,0.4)";
        ctx.shadowColor = "rgba(255,255,255,0.8)";
        ctx.shadowBlur = 15;
        ctx.fill();
      }
      ctx.restore();
    }

    const particleCount = 160;
    for (let i = 0; i < particleCount; i++) {
      particles.push(new Particle());
    }

    const animate = () => {
      ctx.clearRect(0, 0, width, height);
      dna.angle += 0.005;
      dna.x += (width / 2 - dna.x) * 0.002;
      dna.y += (height / 2 - dna.y) * 0.002;
      particles.forEach((p) => {
        p.update();
        p.draw();
      });
      drawDNA();
      animationId = requestAnimationFrame(animate);
    };
    animate();

    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(animationId);
    };
  }, []);

  // ── AOS init ───────────────────────────────────────────────────────────
  useEffect(() => {
    AOS.init({ duration: 1000 });
  }, []);

  // ── Data fetch ─────────────────────────────────────────────────────────
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [newsRes, bdayRes, eventsRes] = await Promise.all([
          axios.get(`${API_BASE_URL}/news`),
          axios.get(`${API_BASE_URL}/birthdays`),
          axios.get(`${API_BASE_URL}/events/all`),
        ]);
        setNews(newsRes.data);
        setBirthdays(bdayRes.data);
        setEvents(eventsRes.data);
      } catch (err) {
        console.error(err);
        setError("Failed to load content.");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  // ── Helpers ────────────────────────────────────────────────────────────
  const todayStr = `${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(
    new Date().getDate()
  ).padStart(2, "0")}`;

  const todaysBirthdays = birthdays.filter((b) => {
    const date = new Date(b.birthday);
    const dateStr = `${String(date.getMonth() + 1).padStart(2, "0")}-${String(
      date.getDate()
    ).padStart(2, "0")}`;
    return dateStr === todayStr;
  });

  const handleQAHover = (enter) => {
    if (qaGridRef.current) {
      if (enter) {
        qaGridRef.current.classList.add("qa-hover");
      } else {
        qaGridRef.current.classList.remove("qa-hover");
      }
    }
  };

  const handleModalFileAction = (file) => {
    if (file.fileType === "image") {
      setPreviewImageUrl(`${SERVER_URL}${file.path}`);
      setIsImagePreviewOpen(true);
    } else if (file.fileType === "pdf") {
      setSelectedPdf(file);
    } else {
      handleFileDownload(file.path, file.originalName);
    }
  };

  const handleFileDownload = (filePath, originalName) => {
    const link = document.createElement("a");
    link.href = `${SERVER_URL}${filePath}`;
    link.download = originalName;
    link.target = "_blank";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const formatDate = (dateStr) => {
    const d = new Date(dateStr);
    return `${d.getDate().toString().padStart(2, "0")} ${d.toLocaleString(
      "default",
      { month: "short" }
    )} ${d.getFullYear()}`;
  };

  const getAnnClass = (index) => {
    const classes = ["ann-1", "ann-2", "ann-3", "ann-4"];
    return `sp-${classes[index % classes.length]}`;
  };

  const getAnnIcon = (index) => {
    const icons = ["📣", "🦠", "📋", "🤝"];
    return icons[index % icons.length];
  };

  const truncateContent = (content, maxLength = 80) => {
    if (content.length <= maxLength) return content;
    return content.slice(0, maxLength) + "...";
  };

  const sortedEvents = [...events].sort(
    (a, b) => new Date(a.date) - new Date(b.date)
  );

  // ── Render ─────────────────────────────────────────────────────────────
  return (
    <div className="sp-second-page">
      <canvas ref={canvasRef} className="sp-particle-canvas" />

      <div className="sp-wrap">
        {/* HERO */}
        <div className="sp-hero" data-aos="fade-up">
          <div className="sp-hero-icon">
            <img
              src="/only_logo.png"
              alt="Apothecon"
              className="sp-hero-logo"
              onError={(e) => {
                e.target.style.display = "none";
                e.target.parentNode.textContent = "💊";
              }}
            />
          </div>
          <div className="sp-hero-text">
            <p className="sp-hero-eyebrow">
              <ScrambleText
                text="Welcome to"
                scrambleSpeed={60}
                scrambleDuration={1000}
                hover={true}
              />
            </p>
            <h1>
              <ScrambleText
                text="Apothecon Pharmaceuticals"
                scrambleSpeed={40}
                scrambleDuration={1200}
                hover={true}
              />
            </h1>
            <p className="sp-hero-sub">
              <ScrambleText
                text="Caring for Humanity"
                scrambleSpeed={50}
                scrambleDuration={900}
                hover={true}
              />
            </p>
          </div>
          <div className="sp-hero-deco"></div>
        </div>

        {/* MAIN LAYOUT */}
        <div className="sp-layout">
          {/* LEFT COLUMN */}
          <div className="sp-leftcol">
            {/* Announcements */}
            <div
              className="sp-card sp-announcements-card"
              data-aos="fade-up"
              data-aos-delay="100"
            >
              <div className="sp-card-head">
                <h2>Latest Announcements</h2>
              </div>
              <div className="sp-announcements-scroll">
                {loading && (
                  <p className="sp-loading">Loading announcements...</p>
                )}
                {error && <p className="sp-error-message">{error}</p>}
                {!loading && !error && news.length === 0 && (
                  <p className="sp-empty-state">No announcements available.</p>
                )}
                {!loading &&
                  !error &&
                  news.map((n, idx) => {
                    const contentPreview = truncateContent(n.content, 80);
                    const hasMore = n.content.length > 80;
                    return (
                      <div
                        key={n._id}
                        className={`sp-announcement ${getAnnClass(idx)}`}
                        onClick={() => setSelectedNews(n)}
                        style={{ cursor: "pointer" }}
                      >
                        <div className="sp-ann-badge">{getAnnIcon(idx)}</div>
                        <div className="sp-ann-body" style={{ minWidth: 0 }}>
                          <h3>{n.title}</h3>
                          <p className="sp-ann-excerpt">
                            {contentPreview}
                            {hasMore && " ..."}
                          </p>
                        </div>
                        <div className="sp-date-pill">
                          📅 {formatDate(n.createdAt)}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>

            {/* Quick Access */}
            <div
              className="sp-card sp-quick-access"
              data-aos="fade-up"
              data-aos-delay="200"
            >
              <div className="sp-card-head">
                <h2>
                  <span className="sp-ico">⚡</span>Quick Access
                </h2>
              </div>
              <div
                className="sp-qa-grid"
                ref={qaGridRef}
                onMouseEnter={() => handleQAHover(true)}
                onMouseLeave={() => handleQAHover(false)}
              >
                {quickLinks.map((link, i) => (
                  <div
                    key={i}
                    className="sp-qa-btn"
                    onClick={() => link.onClick(navigate)}
                  >
                    <div className="sp-qa-icon">{link.icon}</div>
                    <div className="sp-qa-label">{link.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN */}
          <div className="sp-rightcol">
            {/* Birthday Corner */}
            <div
              className="sp-card"
              data-aos="fade-up"
              data-aos-delay="300"
            >
              <div className="sp-card-head">
                <h2>🎂 Birthday Corner</h2>
              </div>
              <div className="sp-birthday-scroll">
                {loading ? (
                  <div className="sp-bday-empty">Loading birthdays...</div>
                ) : todaysBirthdays.length === 0 ? (
                  <div className="sp-bday-empty">No birthdays today 🎈</div>
                ) : (
                  todaysBirthdays.map((b) => (
                    <div key={b._id} className="sp-bday-row">
                      <div className="sp-bday-avatar">{b.name.charAt(0)}</div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <h4>{b.name}</h4>
                        <span>{b.department}</span>
                      </div>
                      <span className="sp-bday-cake">🎂</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Upcoming Events */}
            <div
              className="sp-card sp-events-card"
              data-aos="fade-up"
              data-aos-delay="400"
            >
              <div className="sp-card-head">
                <h2>📅 Upcoming Events</h2>
              </div>
              <div className="sp-events-scroll">
                {loading ? (
                  <div className="sp-event-empty">Loading events...</div>
                ) : sortedEvents.length === 0 ? (
                  <div className="sp-event-empty">No upcoming events</div>
                ) : (
                  sortedEvents.slice(0, 3).map((ev) => (
                    <div key={ev._id} className="sp-event-item">
                      <div className="sp-event-date">
                        {new Date(ev.date).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </div>
                      <div className="sp-event-info">
                        <h4>{ev.title}</h4>
                        <p>{ev.description || ""}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════
          MODALS
          ═══════════════════════════════════════════════════════════════ */}

      {/* News Detail Modal */}
      <Modal
        isOpen={!!selectedNews}
        onRequestClose={() => setSelectedNews(null)}
        className="sp-modal"
        overlayClassName="sp-overlay"
      >
        <div className="sp-modal-header">
          <h2>{selectedNews?.title}</h2>
          <button
            className="sp-modal-close-button"
            onClick={() => setSelectedNews(null)}
          >
            ✕
          </button>
        </div>
        <div className="sp-modal-body">
          {selectedNews?.image && (
            <img
              src={`${SERVER_URL}${selectedNews.image}`}
              alt={selectedNews.title}
              className="sp-modal-image"
              onClick={() => {
                setPreviewImageUrl(`${SERVER_URL}${selectedNews.image}`);
                setIsImagePreviewOpen(true);
              }}
            />
          )}
          <div
            className="sp-news-content"
            style={{ whiteSpace: "pre-wrap", wordWrap: "break-word" }}
          >
            {selectedNews?.content}
          </div>

          {selectedNews?.files?.length > 0 && (
            <div className="sp-modal-files-section">
              <h3 className="sp-files-title">
                <span className="file-icon-header">📎</span> Attachments
              </h3>
              <div className="sp-files-grid">
                {selectedNews.files.map((file, idx) => (
                  <div
                    key={idx}
                    className={`sp-file-item sp-${file.fileType}`}
                    onClick={() => handleModalFileAction(file)}
                  >
                    {file.fileType === "image" ? (
                      <div className="sp-image-file">
                        <img
                          src={`${SERVER_URL}${file.path}`}
                          alt={file.originalName}
                          className="sp-file-image"
                        />
                        <div className="sp-file-info">
                          <span className="sp-file-name">
                            {file.originalName}
                          </span>
                          <span className="sp-file-size">
                            {(file.size / 1024).toFixed(2)} KB
                          </span>
                        </div>
                      </div>
                    ) : file.fileType === "pdf" ? (
                      <div className="sp-pdf-file">
                        <div className="sp-file-icon">📄</div>
                        <div className="sp-file-info">
                          <span className="sp-file-name">
                            {file.originalName}
                          </span>
                          <span className="sp-file-size">
                            {(file.size / 1024).toFixed(2)} KB
                          </span>
                          <span className="sp-file-action">
                            Click to view PDF
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="sp-document-file">
                        <div className="sp-file-icon">
                          {file.fileType === "doc" ? "📝" : "📊"}
                        </div>
                        <div className="sp-file-info">
                          <span className="sp-file-name">
                            {file.originalName}
                          </span>
                          <span className="sp-file-size">
                            {(file.size / 1024).toFixed(2)} KB
                          </span>
                          <span className="sp-file-action">
                            Click to download
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {selectedNews?.imageUrls?.length > 0 && (
            <div className="sp-modal-images">
              {selectedNews.imageUrls.map((url, i) => (
                <img
                  key={i}
                  src={`${SERVER_URL}${url}`}
                  alt={`news-img-${i}`}
                  className="sp-modal-image"
                  onClick={() => {
                    setPreviewImageUrl(`${SERVER_URL}${url}`);
                    setIsImagePreviewOpen(true);
                  }}
                />
              ))}
            </div>
          )}

          <div className="sp-modal-date">
            Published on: {new Date(selectedNews?.createdAt).toLocaleString()}
          </div>
        </div>
      </Modal>

      {/* PDF Preview Modal */}
      {selectedPdf && (
        <div
          className="sp-pdf-preview-overlay"
          onClick={() => setSelectedPdf(null)}
        >
          <div
            className="sp-pdf-preview-container"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sp-pdf-header">
              <h3>{selectedPdf.originalName}</h3>
              <button
                className="sp-pdf-close"
                onClick={() => setSelectedPdf(null)}
              >
                ✕
              </button>
            </div>
            <div className="sp-pdf-viewer">
              <iframe
                src={`${SERVER_URL}${selectedPdf.path}#toolbar=0&navpanes=0&scrollbar=0`}
                title={selectedPdf.originalName}
                className="sp-pdf-iframe"
              />
            </div>
            <div className="sp-pdf-actions">
              <button
                className="sp-download-btn"
                onClick={() =>
                  handleFileDownload(selectedPdf.path, selectedPdf.originalName)
                }
              >
                ⬇️ Download PDF
              </button>
              <button
                className="sp-open-btn"
                onClick={() =>
                  window.open(`${SERVER_URL}${selectedPdf.path}`, "_blank")
                }
              >
                ↗️ Open in New Tab
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Preview */}
      {isImagePreviewOpen && previewImageUrl && (
        <div
          className="sp-fullscreen-image-modal"
          onClick={() => setIsImagePreviewOpen(false)}
        >
          <img
            src={previewImageUrl}
            alt="Full Preview"
            className="sp-fullscreen-image"
          />
          <button
            className="sp-close-fullscreen"
            onClick={(e) => {
              e.stopPropagation();
              setIsImagePreviewOpen(false);
            }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
};

export default SecondPage;