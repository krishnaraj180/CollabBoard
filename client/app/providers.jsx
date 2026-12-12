"use client";

import { AuthProvider } from "../src/context/AuthContext";
import { OrganizationProvider } from "../src/context/OrganizationContext";
import { NavProvider } from "../src/context/NavContext";
import { RealtimeProvider } from "../src/context/RealtimeContext";

export default function Providers({ children }) {
  return (
    <AuthProvider>
      <OrganizationProvider>
        <RealtimeProvider>
          <NavProvider>{children}</NavProvider>
        </RealtimeProvider>
      </OrganizationProvider>
    </AuthProvider>
  );
}
