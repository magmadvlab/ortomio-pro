'use client'

import './workspace.css'
import React from 'react'
import { TierProvider } from '@/packages/core/context/TierContext'
import { StorageProvider } from '@/packages/core/context/StorageContext'
import { AppTier } from '@/packages/core/config/tiers'
import GlobalAIChat from '@/components/ai/GlobalAIChat'
import { IrrigationReminders } from '@/components/irrigation/IrrigationReminders'
import TopBar from '@/components/shared/TopBar'
import AuthGuard from '@/components/auth/AuthGuard'
import { CapabilityProvider } from '@/components/capabilities/CapabilityProvider'
import { CapabilityPageBadge } from '@/components/capabilities/CapabilityVisuals'

export default function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <AuthGuard>
      <CapabilityProvider>
        <StorageProvider>
          <TierProvider defaultTier={AppTier.PRO}>
          <div className="flex min-h-screen bg-[#f6f7f2]">
            <div className="min-w-0 flex-1 flex flex-col">
              <TopBar />
              <main className="min-w-0 flex-1">
                <CapabilityPageBadge />
                <IrrigationReminders />
                {children}
              </main>
              {/* Footer con credits */}
              <footer className="hidden lg:block bg-white border-t border-gray-200 py-2 px-4 text-center">
                <p className="text-xs text-gray-500">
                  OrtoMio © 2024-2026 | Sviluppato da <span className="font-medium">Roberto Lalinga</span> |
                  <a href="mailto:roberto.lalinga@gmail.com" className="text-blue-600 hover:underline ml-1">
                    roberto.lalinga@gmail.com
                  </a>
                </p>
              </footer>
            </div>
            {/* Chat AI Globale */}
            <GlobalAIChat />
          </div>
          </TierProvider>
        </StorageProvider>
      </CapabilityProvider>
    </AuthGuard>
  )
}
