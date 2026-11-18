// src/api/assetRequestApi.js
import axios from "axios";

const authHeader = () => ({
  headers: { Authorization: `Bearer ${sessionStorage.getItem("token")}` },
});

export const getMyAssetRequests = () =>
  axios.get("/api/asset-request/my", authHeader());

export const resubmitAssetRequest = (id, updates, remarks) =>
  axios.put(
    `/api/asset-request/${id}/resubmit`,
    { updates, remarks },
    authHeader()
  );
