import logo from "./logo.svg";
import LandingPage from "./pages/landing";
import Authentication from "./pages/authentication";
import "./App.css";
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import VideoMeetComponent from "./pages/videomeet";
import HomeComponent from "./pages/home";

function App() {
  return (
    <>
      <Router>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/auth" element={<Authentication />} />
            <Route path="/:url" element={<VideoMeetComponent />} />
            <Route path="/home" element={<HomeComponent />} />
            <Route path="/history" element={<history />} />
          </Routes>
        </AuthProvider>
      </Router>
    </>
  );
}

export default App;
