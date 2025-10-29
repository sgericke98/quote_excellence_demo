"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import {
  FileText,
  PlusCircle,
  Sparkles,
  ChevronLeft,
  ChevronRight,
  Shield
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState } from "react";

const navigation = [
  {
    name: "Salesforce Quotes",
    href: "/quotes",
    icon: FileText,
  },
  {
    name: "AI Quote Generation Agent",
    href: "/new-quote",
    icon: PlusCircle,
  },
  {
    name: "Rule Authoring Agent",
    href: "/rule-authoring",
    icon: Sparkles,
  },
];

// Logo component with fallback
function LogoIcon({ className }: { className?: string }) {
  const [imageError, setImageError] = useState(false);

  if (imageError) {
    return (
      <Shield className={cn("h-6 w-6 text-primary", className)} />
    );
  }

  return (
    <Image 
      src="/proofpoint-logo.png" 
      alt="Proofpoint" 
      className={cn("h-6 w-auto max-w-full object-contain", className)} 
      width={24} 
      height={24}
      priority
      onError={() => setImageError(true)}
    />
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const [isCollapsed, setIsCollapsed] = useState(false);

  return (
    <div className={cn(
      "flex flex-col h-screen bg-card border-r transition-all duration-300",
      isCollapsed ? "w-16" : "w-64"
    )}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b">
        {!isCollapsed && (
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 bg-gradient-to-br from-primary/20 to-primary/10 rounded-lg border border-primary/20">
              <LogoIcon />
            </div>
            <div>
              <h1 className="text-lg font-semibold">Quote Manager</h1>
              <p className="text-xs text-muted-foreground">Quote Excellence</p>
            </div>
          </div>
        )}
        {isCollapsed && (
          <div className="flex justify-center w-full">
            <div className="flex items-center justify-center w-10 h-10 bg-gradient-to-br from-primary/20 to-primary/10 rounded-lg border border-primary/20">
              <LogoIcon />
            </div>
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setIsCollapsed(!isCollapsed)}
          className="h-8 w-8 p-0"
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4" />
          ) : (
            <ChevronLeft className="h-4 w-4" />
          )}
        </Button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 p-4">
        <ul className="space-y-2">
          {navigation.map((item) => {
            const isActive = pathname === item.href;
            return (
              <li key={item.name}>
                <Link
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )}
                >
                  <item.icon className="h-5 w-5 shrink-0" />
                  {!isCollapsed && <span>{item.name}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Footer */}
      {!isCollapsed && (
        <div className="p-4 border-t">
          <div className="text-xs text-muted-foreground">
            <p>Salesforce Quote Validation</p>
            <p>Powered by Proofpoint</p>
          </div>
        </div>
      )}
    </div>
  );
}
