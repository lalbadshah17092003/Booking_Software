const { createProxyMiddleware } = require("http-proxy-middleware");

const backendTarget = process.env.REACT_APP_BACKEND_URL || "https://localhost:5050";

module.exports = function configureProxy(app) {
  const proxyOptions = {
    target: backendTarget,
    changeOrigin: true,
    secure: false,
  };

  app.use("/api", createProxyMiddleware(proxyOptions));
  app.use("/uploads", createProxyMiddleware(proxyOptions));
};
