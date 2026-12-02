import React from "react";
import { useNavigate } from "react-router-dom";
import PartnerPortal from "../components/PartnerPortal";

export default function PartnerWorkspacePage() {
  const navigate = useNavigate();

  return (
    <PartnerPortal
      isOpen={true}
      embedded={true}
      backLabel="Switch Role"
      onClose={() => navigate("/")}
      onOpenAuth={() => navigate("/auth?tab=signup&role=partner")}
    />
  );
}
