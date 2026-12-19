import { useState } from "react";
import { Routes, Route, Link } from "react-router-dom";
import { FaIdCard, FaStar, FaCamera, FaLock, FaBell, FaTruckFast, FaScaleBalanced } from "react-icons/fa6";
import { useApp } from "./lib.jsx";
import Header, { AuthModal } from "./components/Header.jsx";
import { Toast, Empty } from "./components/ui.jsx";
import Home from "./pages/Home.jsx";
import Item from "./pages/Item.jsx";
import Borrow from "./pages/Borrow.jsx";
import Borrows from "./pages/Borrows.jsx";
import Messages from "./pages/Messages.jsx";
import ListItem from "./pages/ListItem.jsx";
import Profile, { UserProfile } from "./pages/Profile.jsx";

function Private({ children }) {
  const { user, ready, setAuthOpen } = useApp();
  if (!ready) return <div className="page"><div className="card skeleton tall" /></div>;
  if (!user) return (
    <div className="page"><Empty icon={FaLock} title="Please log in">
      <p className="muted">You need an account for this page.</p>
      <button className="btn primary" onClick={() => setAuthOpen("login")}>Log in or sign up</button>
    </Empty></div>
  );
  return children;
}

function HowItWorks() {
  const rows = [
    [FaIdCard, "Verified identities", "Users verify with a university email and show a Verified ID badge."],
    [FaStar, "Ratings and history", "Every completed borrow adds ratings, borrow counts and on-time return rates."],
    [FaCamera, "Condition photos", "Owners upload photos; borrowers confirm them before paying."],
    [FaLock, "Held payments", "Fees and refundable deposits are held by BorrowBox until both sides confirm the return."],
    [FaScaleBalanced, "48-hour disputes", "Owners can open a dispute within 48 hours of the return; otherwise the deposit is released automatically."],
    [FaTruckFast, "Flexible exchange", "Meet the owner, use a public spot or pickup station, or get rider delivery."],
    [FaBell, "Reminders and alerts", "Return reminders, plus alerts when an item you want becomes available."],
  ];
  return (
    <div className="page narrow">
      <h1>How BorrowBox keeps you safe</h1>
      <p className="muted">Every feature answers a need from our survey of 51 students: identity verification, ratings, condition photos, deposits and flexible exchange.</p>
      <div className="stack">{rows.map(([I, h, t]) => <div key={h} className="card pad row gap"><span className="icon-circle"><I /></span><div><b>{h}</b><div className="muted">{t}</div></div></div>)}</div>
      <p className="tiny muted">BorrowBox is a student research prototype (AIUB Research Methodology, Group 10). Payments are simulated.</p>
    </div>
  );
}

export default function App() {
  const [radius, setRadius] = useState(3);
  return (
    <>
      <Header radius={radius} setRadius={setRadius} />
      <Routes>
        <Route path="/" element={<Home radius={radius} setRadius={setRadius} />} />
        <Route path="/item/:id" element={<Item />} />
        <Route path="/user/:id" element={<UserProfile />} />
        <Route path="/how-it-works" element={<HowItWorks />} />
        <Route path="/borrow/:id" element={<Borrow />} />
        <Route path="/borrows" element={<Private><Borrows /></Private>} />
        <Route path="/messages" element={<Private><Messages /></Private>} />
        <Route path="/messages/:id" element={<Private><Messages /></Private>} />
        <Route path="/list" element={<Private><ListItem /></Private>} />
        <Route path="/edit/:id" element={<Private><ListItem /></Private>} />
        <Route path="/profile" element={<Private><Profile /></Private>} />
        <Route path="*" element={<div className="page"><Empty title="Page not found"><Link to="/" className="btn primary">Go home</Link></Empty></div>} />
      </Routes>
      <AuthModal />
      <Toast />
    </>
  );
}
