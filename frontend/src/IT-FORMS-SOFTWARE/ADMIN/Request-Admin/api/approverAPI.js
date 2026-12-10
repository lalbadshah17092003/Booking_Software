import axios from "axios";
import { attachGlobalLoading } from "../../../../context/loadingBridge";

const api = axios.create({
  baseURL: "https://apodashboard:5050",
});

attachGlobalLoading(api);

export const fetchApproverHistory = async (employeeId, token) => {
  const res = await api.get(`/api/requests/analytics/approver/${employeeId}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  return res.data;
};
