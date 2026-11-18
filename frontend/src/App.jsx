import React from "react";
import { LoadingProvider} from "./context/LoadingContext";
import { Routes, Route } from "react-router-dom";
import Home from "./pages/Home";
import Contact from "./pages/Contact";
import Dashboard from "./dashboard/Dashboard";
import Dashboard2 from "../src/IT-FORMS-SOFTWARE/DASHBOARD/Dashboard2";
import CreateUser from "./admin/CreateUser";
import ForgotPassword from "./admin/ForgotPassword";
import UserList from "./admin/UserList";
import BookingForm from "./user/BookingForm";
import SuccessfulBooking from "./user/SuccessfullBooking";
import FullList from "./admin/Booked/FullList";
import Approval from "./admin/Booked/Approval";
import NewPassword from "./components/NewPassword";
import NotFound from "./pages/NotFound";
import Forbidden from "./pages/Forbidden";
import ProtectedRoute from "./ProtectedRoute";
import "./App.css";
import LandingPage from "./Homepages/LandingPage";
import SecondPage from "./LandingPage/SecondPage";
import FormDashboard from "./IT-Forms-Page/FormDashboardPage";
import Annexure1 from "./IT-Forms-Page/Annexure1";
import Annexure2 from "./IT-Forms-Page/Annexure2";
import Login2 from "./IT-FORMS-SOFTWARE/LOGIN/Login2";
import ItAssetsForm from "./IT-FORMS-SOFTWARE/USER/ItAssetsForm";
import NewPassword2 from "./IT-FORMS-SOFTWARE/DASHBOARD/NewPassword2";
import GuidanceButton from "./IT-FORMS-SOFTWARE/DASHBOARD/GuidanceButton";
import PageTracker from "./Tracking/PageTracker";
import AdminAnalyticsDashboard from "./Tracking/AdminAnalyticsDashboard";
import ITRequestsList from "./IT-FORMS-SOFTWARE/ADMIN/ITRequestsList";
import ITRequestDetails from "./IT-FORMS-SOFTWARE/ADMIN/ITRequestDetails";
import ITRequestEdit from "./IT-FORMS-SOFTWARE/ADMIN/ITRequestEdit";
import RequestDetailsPage from "./IT-Forms-Page/RequestDetailsPage";
import AdminPage from "./IT-FORMS-SOFTWARE/ADMIN/AdminPage"
import GlobalLoadingOverlay from "./GlobalLoadingOverlay"


function App() {
  return (
    <LoadingProvider>
      <GlobalLoadingOverlay />
      <PageTracker>
        <div className="App">
          <Routes>
            {/* Public Routes */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<Home />} />
            <Route path="/main-dashboard" element={<SecondPage />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="*" element={<NotFound />} />
            <Route path="/forbidden" element={<Forbidden />} />
            {/* Public Booking Routes */}
            <Route
              path="/booking"
              element={
                <ProtectedRoute requiredRole={["Admin", "Hr", "User"]}>
                  <BookingForm />
                </ProtectedRoute>
              }
            />
            <Route
              path="/checking"
              element={
                <ProtectedRoute requiredRole={["Admin", "Hr", "User"]}>
                  <SuccessfulBooking />
                </ProtectedRoute>
              }
            />
            {/* Protected Routes */}
            <Route
              path="/newpassword"
              element={
                <ProtectedRoute requiredRole={["Admin", "Hr", "User"]}>
                  <NewPassword />
                </ProtectedRoute>
              }
            />
            <Route path="/newpassword2" element={<NewPassword2 />} />
            <Route
              path="/forgot"
              element={
                <ProtectedRoute requiredRole={["Admin", "IT Admin"]}>
                  <ForgotPassword />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <Dashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/it-annexure-approval-dasboard"
              element={
                <ProtectedRoute>
                  <Dashboard2 />
                </ProtectedRoute>
              }
            />
            <Route
              path="/create"
              element={
                <ProtectedRoute requiredRole={["Admin", "IT Admin"]}>
                  <CreateUser />
                </ProtectedRoute>
              }
            />
            <Route
              path="/userlist"
              element={
                <ProtectedRoute requiredRole={["Admin", "IT Admin"]}>
                  <UserList />
                </ProtectedRoute>
              }
            />
            <Route
              path="/approval"
              element={
                <ProtectedRoute requiredRole={["Admin", "Hr"]}>
                  <Approval />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fulllist"
              element={
                <ProtectedRoute requiredRole={["Admin", "Hr"]}>
                  <FullList />
                </ProtectedRoute>
              }
            />
            <Route path="/it-forms-dashboard" element={<FormDashboard />} />
            <Route path="/annexure1" element={<Annexure1 />} />
            <Route path="/annexure2" element={<Annexure2 />} />
            <Route path="/itassetsform" element={<ItAssetsForm />} />
            <Route path="/login2" element={<Login2 />} />
            <Route
              path="/admin-analytics"
              element={<AdminAnalyticsDashboard />}
            />
             <Route path="/request/:requestNumber" element={<RequestDetailsPage />} />
             <Route path="/it-requests" element={<ITRequestsList />} />
            <Route path="/it-requests/:id/edit" element={<ITRequestEdit />} />
            <Route path="/it-requests/:id" element={<ITRequestDetails />} />
            <Route path="/admin-news-page" element={<AdminPage/>}/>
          
          </Routes>
          <GuidanceButton />
        </div>
      </PageTracker>
    </LoadingProvider>
  );
}
export default App;
