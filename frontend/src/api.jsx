import axios from "axios";
import { attachGlobalLoading } from "./context/loadingBridge";

const api = axios.create({
  baseURL: `https://apodashboard:5050/api`,
  withCredentials: true,
});

attachGlobalLoading(api);

export default api;
