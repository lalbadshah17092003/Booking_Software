/**
 * Bridge so axios interceptors (including axios.create instances)
 * can drive the React LoadingProvider without circular imports.
 */
let showLoading = () => {};
let hideLoading = () => {};

export const registerLoadingHandlers = (show, hide) => {
  showLoading = typeof show === "function" ? show : () => {};
  hideLoading = typeof hide === "function" ? hide : () => {};
};

export const bridgeShowLoading = () => showLoading();
export const bridgeHideLoading = () => hideLoading();

/**
 * Attach global loading interceptors to any axios instance.
 * Pass { skipGlobalLoading: true } on a request config to opt out.
 */
export const attachGlobalLoading = (client) => {
  if (!client?.interceptors || client.__globalLoadingAttached) return client;

  client.interceptors.request.use(
    (config) => {
      if (!config?.skipGlobalLoading) {
        bridgeShowLoading();
      }
      return config;
    },
    (error) => {
      bridgeHideLoading();
      return Promise.reject(error);
    }
  );

  client.interceptors.response.use(
    (response) => {
      if (!response?.config?.skipGlobalLoading) {
        bridgeHideLoading();
      }
      return response;
    },
    (error) => {
      if (!error?.config?.skipGlobalLoading) {
        bridgeHideLoading();
      }
      return Promise.reject(error);
    }
  );

  client.__globalLoadingAttached = true;
  return client;
};
