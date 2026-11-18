import axios from "axios";
import { attachGlobalLoading } from "./context/loadingBridge";

const api = axios.create({
  baseURL: `https://01-30225:1010/api`,
  withCredentials: true,
});

attachGlobalLoading(api);

export default api;
