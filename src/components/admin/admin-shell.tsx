
"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import type { AdminRole } from "@/generated/prisma/client";
import AdminHeader from "./admin-header";
import AdminSidebar from "./admin-sidebar";

type Props = {
  children: ReactNode;
  admin: {
    id: string;
    email: string;
    role: AdminRole;
  };
};

export default function AdminShell({ children, admin }: Props) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <AdminSidebar
        role={admin.role}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      <div className="min-h-screen lg:pl-[270px]">
        <AdminHeader
          email={admin.email}
          role={admin.role}
          onMenuClick={() => setMobileOpen(true)}
        />

        <main className="min-h-[calc(100vh-76px)] px-4 py-6 md:px-7 md:py-8">
          <div className="mx-auto w-full max-w-[1600px]">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
