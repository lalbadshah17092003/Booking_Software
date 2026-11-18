import usePageTracker from "./usePageTracker.js";

const PageTracker = ({ children }) => {
  usePageTracker();
  return children;
};

export default PageTracker;
