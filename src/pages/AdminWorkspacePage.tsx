import React from "react";
import { useNavigate } from "react-router-dom";
import AdminPortal from "../components/AdminPortal";

export default function AdminWorkspacePage() {
  const navigate = useNavigate();

  return (
    <AdminPortal
      isOpen={true}
      embedded={true}
      onClose={() => navigate("/")}
      onOpenAuth={() => navigate("/auth")}
    />
  );
}
